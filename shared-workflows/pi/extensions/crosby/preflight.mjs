import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { taskIdForIssue, workerSettings } from './github-build.mjs';
import { hasIssueLabel, normalizeRepositoryUrl } from './github-source.mjs';
import { parseProjectConfig, PROJECT_CONFIG_PATH } from './project-config.mjs';

const sharedRoot = fileURLToPath(new URL('../../../', import.meta.url));

async function requiredText(file) {
  const text = await readFile(file, 'utf8');
  if (!text.trim()) throw new Error(`Empty ${file}`);
  return text;
}

async function resolveGuidanceFile(source) {
  try {
    await requiredText(path.join(source, 'AGENTS.md'));
    return 'AGENTS.md';
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const alternate = '.codex/AGENTS.md';
  await requiredText(path.join(source, alternate));
  return alternate;
}

async function checkGitHub(exec, source, identity, build) {
  const read = async args => {
    const result = await exec('gh', args, { cwd: source });
    if (result.code !== 0) throw new Error('Cannot inspect GitHub repository. Check gh authentication and access.');
    return JSON.parse(result.stdout);
  };
  const repo = await read(['repo', 'view', '--json', 'nameWithOwner,viewerPermission,hasIssuesEnabled,isArchived']);
  if (!repo?.nameWithOwner || normalizeRepositoryUrl(`https://github.com/${repo.nameWithOwner}`) !== normalizeRepositoryUrl(identity)) {
    throw new Error('GitHub repository identity does not match origin.');
  }
  if (!repo.hasIssuesEnabled || repo.isArchived || !['TRIAGE', 'WRITE', 'MAINTAIN', 'ADMIN'].includes(repo.viewerPermission)) {
    throw new Error('GitHub Issues unavailable or insufficient repository permission.');
  }
  const pages = await read(['api', `repos/${repo.nameWithOwner}/labels?per_page=100`, '--paginate', '--slurp']);
  const labels = new Set(pages.flat().map(label => label.name));
  const required = ['status:building', 'status:review'];
  if (build.tasks.some(task => task.verificationOnly)) required.push('status:test');
  const missing = required.filter(label => !labels.has(label));
  if (missing.length) throw new Error(`Missing GitHub labels: ${missing.join(', ')}.`);
}

export function createPreflight({ exec, github = false, queue, loadIssue }) {
  return async ({ source, build, registry, identity }) => {
    if (queue?.parent.state?.name === 'TEST') throw new Error('Parent is already in TEST for human acceptance.');
    if (queue?.parent.state?.name === 'Done') throw new Error('Closed parents cannot be started automatically.');
    const guidanceFile = await resolveGuidanceFile(source);
    build.governingInstructions = guidanceFile;
    const retained = registry.nativeAction;
    if (retained && (!retained.threadId || !retained.taskId || !retained.requestId ||
        !(build.tasks.some(task => task.id === retained.assignment) || retained.assignment === `parent-${build.buildId}`))) {
      throw new Error('Reconcile the retained T3 assignment before starting new work.');
    }
    const branch = await exec('git', ['check-ref-format', '--branch', build.parentBranch], { cwd: source });
    if (branch.code !== 0 || build.parentBranch.startsWith('-') || build.parentBranch.includes('@{')) throw new Error('Invalid parent branch.');
    const guidance = await exec('git', ['show', `HEAD:${guidanceFile}`], { cwd: source });
    if (guidance.code !== 0 || !guidance.stdout?.trim()) throw new Error(`Missing committed ${guidanceFile} at the source revision.`);
    if (github) await checkGitHub(exec, source, identity, build);
    const manifest = JSON.parse(await requiredText(path.join(sharedRoot, 'manifest.json')));
    async function checkTask(task, { parent, worker } = {}) {
      if (task.contractError) return task.contractError;
      if (task.executionMode === 'HITL') return null;
      if (queue && !queue.standaloneParentTask) {
        const initial = queue.children.find(child => taskIdForIssue(child) === task.id);
        if (!initial) return 'Assignment missing from the approved queue.';
        let current = initial;
        if (parent) {
          try { current = await loadIssue(initial.number, { includeChildren: false }); }
          catch { return 'Cannot recheck GitHub assignment.'; }
        }
        if (current.body !== initial.body || current.title !== initial.title || taskIdForIssue(current) !== task.id) return 'GitHub assignment changed; reload the approved queue.';
        if (!hasIssueLabel(current, 'mode:afk') || (hasIssueLabel(initial, 'type:child') && !hasIssueLabel(current, 'type:child'))) return 'Assignment no longer authorised for automated execution.';
        const state = current.state?.name;
        if (state === 'Building' && !worker?.taskWorktree && !worker?.gates) return 'Assignment already claimed; reconcile ownership.';
        if (!['Ready to Build', 'Execute'].includes(state) && !worker) return `Assignment not ready: ${state}.`;
        const settings = workerSettings(current);
        if (settings.settingsErrors.length) return settings.settingsErrors.join(' ');
        if (parent) {
          task.modelHint = settings.modelHint;
          task.thinkingHint = settings.thinkingHint;
        }
      }
      const cwd = parent?.path ?? source;
      const browser = task.browserAcceptance?.required || (task.verificationOnly && build.parentBrowserAcceptance?.required);
      const skills = task.verificationOnly ? ['regression'] : ['tdd', 'code-reviewer'];
      if (browser) skills.push('tester');
      const problems = [];
      if (parent) {
        try { await requiredText(path.join(cwd, guidanceFile)); }
        catch { problems.push(`Missing parent worktree ${guidanceFile}.`); }
        const actual = await exec('git', ['branch', '--show-current'], { cwd });
        if (actual.code !== 0 || actual.stdout.trim() !== build.parentBranch) problems.push('Unexpected parent worktree branch.');
        const status = await exec('git', ['status', '--porcelain'], { cwd });
        if (status.code !== 0 || status.stdout.trim()) problems.push('Parent worktree is dirty or unreadable.');
      }
      for (const name of skills) {
        try { await requiredText(path.resolve(sharedRoot, '..', manifest.portable.skills[name])); }
        catch { problems.push(`Missing or unreadable ${name} skill.`); }
      }
      if (browser) {
        const lookup = process.platform === 'win32' ? 'where.exe' : 'which';
        const tool = await exec(lookup, ['playwright-cli'], { cwd }).catch(() => null);
        if (tool?.code !== 0 || !tool.stdout?.trim()) problems.push('Cannot locate playwright-cli.');
      }
      if (task.verificationOnly) {
        try {
          const config = parseProjectConfig(await requiredText(path.join(cwd, PROJECT_CONFIG_PATH)));
          if (config.finalIntegrationCommands.some(command => /^none$/i.test(command))) throw new Error('Empty suite');
        } catch { problems.push(`Missing or invalid ordered regression suite in ${PROJECT_CONFIG_PATH}.`); }
      }
      return problems.join(' ') || null;
    }
    const blockers = {};
    for (const task of build.tasks) {
      if (!task.verificationOnly && registry.workers[task.id]?.lifecycle === 'integrated') continue;
      const problem = await checkTask(task, { worker: registry.workers[task.id] });
      if (problem) blockers[task.id] = problem;
    }
    return { blockers, checkTask };
  };
}
