import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { isRegression } from './task-list.mjs';
import { reviewContract, parseDependencies, orderDependencyGraph } from "./browser-contract.mjs";

function section(body, heading) {
  const match = String(body ?? "").match(new RegExp(`^##\\s+${heading}\\s*\\r?\\n([\\s\\S]*?)(?=^##\\s+|(?![\\s\\S]))`, "im"));
  return match?.[1]?.trim() ?? "";
}

function subsection(body, heading) {
  const match = String(body ?? "").match(new RegExp(`^###\\s+${heading}\\s*\\r?\\n([\\s\\S]*?)(?=^###\\s+|(?![\\s\\S]))`, "im"));
  return match?.[1]?.trim() ?? "";
}

function bullet(line) {
  return line.match(/^\s*-\s+\[?\s?[x ]?\]?\s*(.+)$/i)?.[1]?.trim();
}

function bullets(value) {
  return String(value ?? "").split(/\r?\n/).map(bullet).filter(Boolean);
}

function scopeItems(value) {
  return bullets(value).map((item) => item.match(/^`([^`]+)`/)?.[1]?.trim() ?? item);
}

function parseVerification(value) {
  const commands = [];
  const notes = [];
  let paragraph = [];
  let fence = null;
  const flushParagraph = () => {
    if (paragraph.length) notes.push(paragraph.join(" ").trim());
    paragraph = [];
  };

  for (const line of String(value ?? "").split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      flushParagraph();
      if (fence === null) fence = [];
      else {
        const command = fence.join("\n").trim();
        if (command) commands.push(command);
        fence = null;
      }
      continue;
    }
    if (fence !== null) {
      fence.push(line);
      continue;
    }
    if (/^###\s+/.test(line)) {
      flushParagraph();
      continue;
    }
    const item = bullet(line);
    if (item) {
      flushParagraph();
      commands.push(item);
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      continue;
    }
    paragraph.push(line.trim());
  }
  flushParagraph();
  return { commands: commands.filter(Boolean), notes: notes.filter(Boolean) };
}

function required(value, name) {
  const result = String(value ?? "").trim();
  if (!result) throw new Error(`GitHub child issue is missing ${name}.`);
  return result;
}

export function taskIdForIssue(issue) {
  const number = String(issue?.number ?? issue?.identifier ?? "").match(/\d+/)?.[0];
  if (!number) throw new Error("GitHub child issue has no numeric issue number.");
  return `task-${number.padStart(3, "0")}`;
}

export function workerSettings(issue) {
  const labels = issue.labels?.nodes?.map(label => label.name) ?? [];
  const mode = labels.includes('mode:hitl') ? 'HITL' : 'AFK';
  const models = labels.filter(label => label.startsWith('model:'));
  const levels = labels.filter(label => label.startsWith('thinking:'));
  const modelHint = models[0]?.slice(6) || null;
  const thinkingHint = levels[0]?.slice(9) || null;
  const settingsErrors = [];
  if (labels.includes('mode:afk') && labels.includes('mode:hitl')) settingsErrors.push('Conflicting execution modes.');
  if (mode === 'HITL' && (models.length || levels.length)) settingsErrors.push('HITL decisions cannot have worker settings.');
  if (mode === 'AFK' && (labels.includes('type:child') || models.length || levels.length)) {
    if (models.length !== 1 || !/^[^/\s]+\/\S+$/.test(modelHint ?? '')) settingsErrors.push('Expected one model:provider/model-id label.');
    if (levels.length !== 1 || !/^(minimal|low|medium|high|xhigh|max)$/.test(thinkingHint ?? '')) settingsErrors.push('Expected one valid thinking label.');
  }
  return { mode, modelHint, thinkingHint, settingsErrors };
}

export function issueToBuildTask(issue, order) {
  const outcome = required(section(issue?.body, "Outcome"), `${issue.identifier} Outcome`);
  const criteria = bullets(section(issue?.body, "Acceptance Criteria"));
  const fileScope = section(issue?.body, "File Scope");
  const expectedFiles = subsection(fileScope, "Expected Files");
  const scope = /^###\s+/m.test(fileScope) ? scopeItems(expectedFiles) : scopeItems(fileScope);
  const doNotTouch = bullets(subsection(fileScope, "Do Not Touch"));
  const { commands: verification, notes: verificationNotes } = parseVerification(section(issue?.body, "Verification"));
  let guardrails = section(issue?.body, "Guardrails") || "Preserve Crosby safety and report a blocked outcome when the contract cannot be satisfied.";
  if (doNotTouch.length) guardrails += `\n\nDo not touch:\n${doNotTouch.map((item) => `- ${item}`).join("\n")}`;
  if (verificationNotes.length) guardrails += `\n\nVerification notes:\n${verificationNotes.map((item) => `- ${item}`).join("\n")}`;
  const { mode, modelHint, thinkingHint, settingsErrors } = workerSettings(issue);
  if (!criteria.length) throw new Error(`${issue.identifier} is missing Acceptance Criteria.`);
  const verificationOnly = mode === 'AFK' && isRegression(guardrails);
  if (verificationOnly && scope.length) throw new Error(`${issue.identifier} regression cannot have writable paths.`);
  if (mode === "AFK" && !verificationOnly && !scope.length) throw new Error(`${issue.identifier} is missing File Scope.`);
  if (mode === "AFK" && !verification.length) throw new Error(`${issue.identifier} is missing Verification.`);
  const contract = reviewContract(issue.body, criteria);
  const deps = parseDependencies(section(issue.body, "Dependencies"), true);
  return {
    ...contract,
    verificationOnly,
    dependencies: deps.dependencies,
    locks: bullets(section(issue.body, 'Crosby Locks')).filter(item => !/^none$/i.test(item)),
    contractError: [contract.contractError, deps.contractError, ...settingsErrors].filter(Boolean).join(" "),
    id: taskIdForIssue(issue),
    title: issue.title,
    outcome,
    criteria,
    scope,
    verification,
    guardrails,
    mode,
    modelHint,
    thinkingHint,
    sourceState: issue.state?.name ?? null,
    tabLabel: `Crosby #${issue.number}`,
    standaloneParentTask: issue.standaloneParentTask === true,
    sourceIssue: issue.parentIdentifier ?? issue.identifier,
    order,
  };
}

export function renderGitHubBuild(queue) {
  const parentBranch = queue?.parent?.branchName;
  if (!parentBranch) throw new Error(`GitHub parent ${queue?.parent?.identifier ?? "unknown"} has no branch name.`);
  const tasks = orderDependencyGraph(queue.children.map(issueToBuildTask));
  const lines = [`# Build: github-${queue.parent.number}`, ``, `**Parent branch**: \`${parentBranch}\``, `**Execution**: sequential, dependency order`, ``];
  const regression = tasks.find(task => task.verificationOnly);
  const parent = queue.parent.body;
  const context = section(parent, 'Review Context') || (regression ? String(parent ?? '').replace(/^## /gm, '### ') : '');
  lines.push('## Parent Review Context', '', context, '', '## Parent Acceptance Criteria', '', section(parent, 'Acceptance Criteria'), '',
    '## Parent Browser Acceptance', '', section(parent, 'Browser Acceptance') || regression?.browserAcceptance.text || '', '');
  for (const task of tasks) {
    lines.push(`## ${task.id} — ${task.title}`, ``, `**Dependencies**: ${task.dependencies.join(", ") || "none"}`, ``, `**Tab label**: ${task.tabLabel}`, ...(task.contractError ? [`**Contract error**: ${task.contractError}`] : []), `**Outcome**: ${task.outcome}`, `**Execution mode**: ${task.mode}`, ...(task.sourceState ? [`**Source state**: ${task.sourceState}`] : []), ...(task.sourceIssue ? [`**Source issue**: ${task.sourceIssue}`] : []), ...(task.standaloneParentTask ? [`**Standalone parent task**: yes`] : []), ...(task.modelHint ? [`**Model**: ${task.modelHint}`] : []), ...(task.thinkingHint ? [`**Thinking**: ${task.thinkingHint}`] : []), ``, `### Acceptance criteria`, ...task.criteria.map((item) => `- ${item}`), ``, `### Crosby execution`, ``, `- Parallel: sequential`, `- File scope:`, ...task.scope.map((item) => `  - \`${item}\``), `- Verification:`, ...(task.verification.length ? task.verification.map((item) => `  - \`${item}\``) : ["  - none"]), ``, `### Review Context`, ``, task.reviewContext.replace(/^###/gm, "####"), ``, `### Browser Acceptance`, ``, task.browserAcceptance.text.replace(/^###/gm, "####"), ``, `### Crosby Locks`, ``, ...task.locks.map(lock => `- ${lock}`), ``, `### Guardrails`, ``, task.guardrails, ``, `### Instructions`, ``, task.outcome, ``);
  }
  return lines.join("\n");
}

export async function writeGitHubBuild(queue, root) {
  const folder = path.join(root, `.crosby-github-${queue.parent.number}`);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "tasks.md"), renderGitHubBuild(queue), "utf8");
  return folder;
}
