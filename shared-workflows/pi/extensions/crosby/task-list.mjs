import { reviewContract, parseDependencies, orderDependencyGraph, contractSection } from "./browser-contract.mjs";

export class TaskListError extends Error {
  constructor(message) {
    super(`${message} Recovery: fix the build tasks.md input and rerun Crosby.`);
    this.name = "TaskListError";
  }
}

function fail(message) {
  throw new TaskListError(message);
}

function required(value, field) {
  const result = String(value ?? "").trim();
  if (!result) fail(`${field} must be provided.`);
  return result;
}

function unquote(value) {
  return String(value ?? "").trim().replace(/^`|`$/g, "");
}

function section(taskText, name) {
  const heading = new RegExp(`^### ${name}\\s*$`, "im").exec(taskText);
  if (!heading) return "";
  const start = heading.index + heading[0].length;
  const remainder = taskText.slice(start);
  const nextHeading = /^### /im.exec(remainder);
  return remainder.slice(0, nextHeading?.index ?? remainder.length).trim();
}

function metadata(taskText, name) {
  const match = taskText.match(new RegExp(`^\\s*(?:-\\s*)?(?:\\*\\*)?${name}(?:\\*\\*)?:\\s*(.+)$`, "im"));
  return match?.[1]?.trim() ?? "";
}

function listItems(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*-\s+(.+?)\s*$/)?.[1])
    .filter(Boolean)
    .map(unquote);
}

export function isRegression(guardrails) {
  return /^- Use the `regression` skill to verify [^\r\n]+Verification only: do not modify the implementation, committed tests or acceptance criteria\.\s*$/m.test(guardrails);
}

function fileScope(taskText, taskId, verificationOnly) {
  const execution = section(taskText, "Crosby execution");
  const scopeStart = execution.match(/^\s*-\s*File scope:\s*$/im);
  if (!scopeStart) fail(`${taskId} is missing File scope.`);
  const after = execution.slice(scopeStart.index + scopeStart[0].length);
  const untilNext = after.split(/^\s*-\s*(?:Verification|Parallel):/im)[0];
  const paths = listItems(untilNext);
  if (verificationOnly && paths.length) fail(`${taskId} regression cannot have writable paths.`);
  if (verificationOnly) return [];
  if (!paths.length) fail(`${taskId} must declare at least one file-scope path.`);
  for (const pathname of paths) {
    if (/^(?:[A-Za-z]:[\\/]|[\\/]{1,2})|(?:^|[\\/])\.\.(?:[\\/]|$)|^(?:\.|\*)$/.test(pathname)) {
      fail(`${taskId} has an unsafe file-scope path '${pathname}'.`);
    }
    if (/\0|[\r\n]/.test(pathname)) fail(`${taskId} has an invalid file-scope path.`);
  }
  return paths;
}

function verification(taskText, taskId) {
  const execution = section(taskText, "Crosby execution");
  const verificationStart = execution.match(/^\s*-\s*Verification:\s*$/im);
  if (!verificationStart) fail(`${taskId} is missing Verification.`);
  const commands = listItems(execution.slice(verificationStart.index + verificationStart[0].length));
  if (!commands.length) fail(`${taskId} must declare a verification command or none.`);
  if (commands.some((command) => /[\r\n\0]/.test(command))) fail(`${taskId} has invalid verification text.`);
  if (commands.length > 1 && commands.some((command) => /^none$/i.test(command))) fail(`${taskId} cannot mix none with verification commands.`);
  return commands;
}

function parseTask(block, index) {
  const heading = block.match(/^##\s+(task-\d+)\s+—\s+(.+)\s*$/im);
  if (!heading) fail(`Task ${index + 1} has an invalid heading; expected '## task-NNN — title'.`);
  const id = heading[1];
  const title = required(heading[2], `${id} title`);
  const header = block.split(/^### /m)[0];
  const outcome = required(metadata(header, "Outcome"), `${id} Outcome`);
  const executionMode = (metadata(header, "Execution mode") || "AFK").toUpperCase();
  if (executionMode !== "AFK" && executionMode !== "HITL") fail(`${id} Execution mode must be AFK or HITL.`);
  const acceptanceCriteria = listItems(section(block, "Acceptance criteria"));
  if (!acceptanceCriteria.length) fail(`${id} must declare acceptance criteria.`);
  const execution = section(block, "Crosby execution");
  if (!execution) fail(`${id} is missing Crosby execution.`);
  const parallel = metadata(execution, "Parallel").toLowerCase();
  if (parallel !== "sequential" && parallel !== "allowed") fail(`${id} Parallel must be sequential or allowed.`);
  const instructions = section(block, "Instructions") || outcome;
  const guardrails = section(block, "Guardrails");
  if (!guardrails) fail(`${id} must declare Guardrails.`);
  const contract = reviewContract(block, acceptanceCriteria, 3);
  const deps = parseDependencies(metadata(header, "Dependencies"));
  return {
    ...contract,
    contractError: [...new Set([contract.contractError, deps.contractError, metadata(header, "Contract error")].filter(Boolean))].join(" "),
    tabLabel: metadata(header, "Tab label") || null,
    id,
    title,
    dependencies: deps.dependencies,
    outcome,
    executionMode,
    acceptanceCriteria,
    parallel,
    locks: listItems(section(block, 'Crosby Locks')).filter(item => !/^none$/i.test(item)),
    verificationOnly: executionMode === 'AFK' && isRegression(guardrails),
    fileScope: executionMode === "HITL" ? [] : fileScope(block, id, isRegression(guardrails)),
    verification: executionMode === "HITL" ? [] : verification(block, id),
    instructions,
    guardrails,
    modelHint: metadata(header, "Model") || metadata(header, "Model hint") || null,
    thinkingHint: metadata(header, "Thinking") || metadata(header, "Thinking hint") || null,
    sourceState: metadata(header, "Source state") || null,
    sourceIssue: metadata(header, "Source issue") || null,
    standaloneParentTask: /^yes$/i.test(metadata(header, "Standalone parent task")),
    order: index,
  };
}

export function parseBuildTaskList(markdown) {
  const source = required(markdown, "tasks.md");
  const build = source.match(/^#\s+Build:\s*(\S+)\s*$/im);
  if (!build) fail("tasks.md must declare '# Build: <build-id>'.");
  const parentBranchMatch = source.match(/^\*\*Parent branch\*\*:\s*(.+)$/im);
  const parentBranch = unquote(required(parentBranchMatch?.[1], "Parent branch"));
  const blocks = source.split(/^##\s+/m).slice(1).map((block) => `## ${block.trim()}`).filter((block) => /^##\s+task-\d+\s+—/i.test(block));
  if (!blocks.length) fail("tasks.md must contain at least one task.");
  const tasks = blocks.map(parseTask);
  const ids = new Set();
  for (const task of tasks) {
    if (ids.has(task.id)) fail(`Duplicate task ID '${task.id}'.`);
    ids.add(task.id);
  }
  const regression = tasks.find(task => task.verificationOnly);
  if (regression && tasks.some(task => task !== regression && (task.verificationOnly || !regression.dependencies.includes(task.id) || task.dependencies.includes(regression.id)))) {
    fail('Exactly one final regression must depend on all other children.');
  }
  const parentText = source.split(/^##\s+task-\d+\s+—/m)[0].replace(/^## Parent /gm, "## ");
  const parentContract = reviewContract(parentText, [contractSection(parentText, "Acceptance Criteria")]);
  return {
    buildId: build[1], parentBranch, tasks: orderDependencyGraph(tasks),
    parentAcceptanceCriteria: listItems(contractSection(parentText, "Acceptance Criteria")),
    parentReviewContext: parentContract.reviewContext,
    parentBrowserAcceptance: parentContract.browserAcceptance,
    contractError: parentContract.contractError,
  };
}
