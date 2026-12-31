import {
  editLabelArguments,
  normalizeIssueRef,
  normalizeRepositoryUrl,
  parseChildIssueRefs,
  repositoryFromIssueUrl,
  isStandaloneParentCandidate,
  hasIssueLabel,
  syntheticStandaloneChildForParent,
  toCrosbyIssue,
} from "./github-source.mjs";

function details(result) {
  return [result?.stderr, result?.stdout].filter(Boolean).join("\n").trim();
}

function fail(message) {
  throw new Error(`GitHub Crosby: ${message}`);
}

export function createGitHubClient({ exec, repository } = {}) {
  if (typeof exec !== "function") fail("client requires an exec(command, args, options) function.");
  const expectedRepository = normalizeRepositoryUrl(repository);
  const run = async (args, options) => {
    const transient = /\b(eof|timeout|timed out|connection reset|connection refused|temporary failure|service unavailable|502|503|504)\b/i;
    let result;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      result = await exec("gh", args, options);
      if (result.code === 0) return result;
      if (!transient.test(details(result)) || attempt === 2) break;
      await new Promise((resolve) => setTimeout(resolve, [250, 750, 1500][attempt]));
    }
    fail(details(result) || `gh ${args.join(" ")} failed with exit code ${result.code}.`);
  };
  const json = async (args, options) => {
    const result = await run(args, options);
    try { return JSON.parse(result.stdout || "null"); } catch (error) { fail(`gh ${args.join(" ")} returned invalid JSON: ${error.message}`); }
  };

  async function loadIssue(issueRef, { includeChildren = true, ancestors = [] } = {}) {
    const normalizedRef = normalizeIssueRef(issueRef);
    if (ancestors.includes(normalizedRef)) fail(`issue ${issueRef} contains a circular child reference.`);
    const issue = await json(["issue", "view", normalizedRef, "--json", "number,title,body,state,labels,milestone,url,comments" ]);
    if (expectedRepository && repositoryFromIssueUrl(issue?.url) && repositoryFromIssueUrl(issue.url) !== expectedRepository) {
      fail(`issue ${issueRef} belongs to ${repositoryFromIssueUrl(issue.url)}, not the current checkout ${expectedRepository}.`);
    }
    if (!includeChildren) return toCrosbyIssue(issue, []);
    let refs = parseChildIssueRefs(issue?.body);
    const native = hasIssueLabel(issue, 'type:parent') && !hasIssueLabel(issue, 'mode:afk') && !refs.length;
    if (native) {
      const repo = repositoryFromIssueUrl(issue.url);
      if (!repo || !Number.isSafeInteger(issue.number)) fail('Invalid GitHub parent repository or number.');
      const pages = await json(['api', `repos/${repo.slice('https://github.com/'.length)}/issues/${issue.number}/sub_issues`, '--paginate', '--slurp']);
      if (!Array.isArray(pages) || !pages.every(Array.isArray)) fail('Invalid native sub-issue response.');
      refs = pages.flat().map(child => {
        if (repositoryFromIssueUrl(child?.html_url) !== repo || !Number.isSafeInteger(child.number) || child.number < 1) fail('Invalid native sub-issue repository or identity.');
        return String(child.number);
      });
    }
    const children = await Promise.all(refs.map(child => loadIssue(child, { includeChildren: !native, ancestors: [...ancestors, normalizedRef] })));
    return toCrosbyIssue(issue, children);
  }

  function executableChildren(children) {
    return children.flatMap((child) => child.children?.length ? executableChildren(child.children) : [child]);
  }

  async function loadParentQueue(issueRef) {
    const parent = await loadIssue(issueRef);
    if (parent.parent) fail(`${parent.identifier} is a child issue; run Crosby with its parent issue.`);
    const children = executableChildren(parent.children ?? []);
    if (!children.length) {
      if (!isStandaloneParentCandidate(parent)) fail(`${parent.identifier} has no executable child issues.`);
      const syntheticChild = syntheticStandaloneChildForParent(parent);
      return { parent: { ...parent, children: [syntheticChild], standaloneParentTask: true }, children: [syntheticChild], standaloneParentTask: true };
    }
    return { parent: { ...parent, children }, children };
  }

  async function loadExecuteParentQueues() {
    const issues = await json(["issue", "list", "--state", "open", "--limit", "100", "--label", "type:parent", "--label", "status:execute", "--json", "number"]);
    return Promise.all((Array.isArray(issues) ? issues : []).map((issue) => loadParentQueue(issue.number)));
  }

  async function moveIssue(issueRef, state) {
    const args = editLabelArguments(issueRef, state);
    if (args) await run(args);
  }

  async function addComment(issueRef, body) {
    await run(["issue", "comment", normalizeIssueRef(issueRef), "--body", String(body)]);
  }

  async function publishEvidence(issueRef, body) {
    const issue = normalizeIssueRef(issueRef);
    const repo = expectedRepository.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)$/)?.[1];
    if (!repo || !/^[1-9]\d*$/.test(issue) || !body?.trim()) fail('Invalid evidence target.');
    const account = await json(['api', 'user']);
    if (!account?.login) fail('Cannot confirm evidence publisher.');
    const pages = await json(['api', `repos/${repo}/issues/${issue}/comments?per_page=100`, '--paginate', '--slurp']);
    const previous = pages.flat().find(comment => comment.user?.login === account.login && comment.body?.replaceAll('\r\n', '\n') === body);
    let url = previous?.html_url;
    if (!previous) {
      // Never retry a write blindly: a timeout can occur after GitHub accepted it.
      const result = await exec('gh', ['issue', 'comment', issue, '--repo', repo, '--body', body]);
      if (result.code === 0) url = result.stdout.trim();
    }
    if (typeof url !== 'string' || url.replace(/#issuecomment-[1-9]\d*$/, '').toLowerCase() !== `${expectedRepository}/issues/${issue}` || !url.includes('#')) {
      fail('Evidence publication unconfirmed. Reconcile comments before retrying.');
    }
    return url;
  }

  const repo = expectedRepository?.replace(/^https:\/\/github\.com\//, '');
  const readEvidence = endpoint => json(['api', endpoint]);
  const listTriage = async () => (await json(['api', `repos/${repo}/issues?state=all&per_page=100`, '--paginate', '--slurp'])).flat();
  async function createTriage({ title, body, labels }) {
    const result = await exec('gh', ['issue', 'create', '--repo', repo, '--title', title, '--body', body, '--label', labels.join(',')]);
    if (result.code !== 0) fail('Triage creation unconfirmed.');
    return result.stdout.trim();
  }

  async function reopenIssue(issueRef) {
    await run(['issue', 'reopen', normalizeIssueRef(issueRef)]);
  }

  return { readEvidence, listTriage, createTriage, loadIssue, loadParentQueue, loadExecuteParentQueues, moveIssue, reopenIssue, addComment, publishEvidence, repository: expectedRepository };
}
