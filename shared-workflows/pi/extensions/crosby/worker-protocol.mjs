export class WorkerReportError extends Error {
  constructor(message) {
    super(`${message} Recovery: submit an explicit complete or blocked Crosby worker report with the required task evidence, then retry the supervisor action.`);
    this.name = "WorkerReportError";
  }
}

function fail(message) {
  throw new WorkerReportError(`Worker report ${message}`);
}

function object(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("must be an object.");
  return value;
}

function text(value, field) {
  if (typeof value !== "string" || !value.trim()) fail(`${field} must be a non-empty string.`);
  return value.trim();
}

function stringList(value, field, { required = false } = {}) {
  if (!Array.isArray(value) || (required && value.length === 0) || value.some((item) => typeof item !== "string" || !item.trim())) {
    fail(`${field} must be ${required ? "a non-empty " : "an "}array of non-empty strings.`);
  }
  return value.map((item) => item.trim());
}

function pathList(value) {
  const paths = stringList(value, "changes.paths", { required: true });
  if (paths.some((pathname) => /^(?:[A-Za-z]:[\\/]|[\\/]{2}|\/)|(?:^|\/)\.\.(?:\/|$)|[\\\0]/.test(pathname))) {
    fail("changes.paths must contain repository-relative paths without traversal.");
  }
  return paths;
}

function verificationList(value) {
  if (!Array.isArray(value) || value.length === 0) fail("verification must be a non-empty array.");
  return value.map((item, index) => {
    const entry = object(item);
    const command = text(entry.command, `verification[${index}].command`);
    const result = text(entry.result, `verification[${index}].result`);
    if (result !== "passed" && result !== "skipped") {
      fail(`verification[${index}].result must be 'passed' or 'skipped'.`);
    }
    return { command, result };
  });
}

function evidenceRows(rows, fields, name) {
  if (!Array.isArray(rows)) fail(`${name} must be an array.`);
  return rows.map(row => Object.fromEntries(fields.map(field => [field, text(row?.[field], `${name}.${field}`)])));
}

function completionReport(report) {
  const evidence = {};
  if (report.tdd !== undefined) {
    evidence.tdd = evidenceRows(report.tdd, ['criterion', 'test', 'command', 'red', 'green', 'revision'], 'tdd');
    if (evidence.tdd.some(row => row.revision !== report.changes?.commit)) fail('TDD revision does not match the reported commit.');
  }
  if (report.nonExecutableReason !== undefined) {
    if (evidence.tdd?.length) fail('Executable evidence conflicts with nonExecutableReason.');
    evidence.nonExecutableReason = text(report.nonExecutableReason, 'nonExecutableReason');
  }
  if (report.responses !== undefined) {
    evidence.responses = evidenceRows(report.responses, ['id', 'correction', 'verification'], 'responses');
    const ids = evidence.responses.map(row => row.id);
    if (ids.some(id => !/^[RTG]-\d{2,}$/.test(id)) || new Set(ids).size !== ids.length) fail('Invalid or duplicate finding IDs.');
  }
  return {
    outcome: "complete",
    taskOutcome: text(report.taskOutcome, "taskOutcome"),
    summary: text(report.summary, "summary"),
    changes: {
      paths: pathList(object(report.changes).paths),
      commit: text(report.changes?.commit, "changes.commit"),
    },
    verification: verificationList(report.verification),
    risks: stringList(report.risks, "risks"),
    ...evidence,
  };
}

function blockedReport(report) {
  if (report.requestHerdrBlocked !== true) fail("blocked reports must set requestHerdrBlocked to true.");
  return {
    outcome: "blocked",
    summary: text(report.summary, "summary"),
    requiredHumanAction: text(report.requiredHumanAction, "requiredHumanAction"),
    recoveryNotes: stringList(report.recoveryNotes, "recoveryNotes", { required: true }),
    requestHerdrBlocked: true,
  };
}

function stoppedReport(report, outcome) {
  return {
    outcome,
    summary: text(report.summary, "summary"),
    recoveryNotes: stringList(report.recoveryNotes, "recoveryNotes", { required: true }),
  };
}

export function validateWorkerReport(value) {
  const report = object(value);
  if (report.outcome === "complete") return completionReport(report);
  if (report.outcome === "blocked") return blockedReport(report);
  if (report.outcome === "failed" || report.outcome === "cancelled") return stoppedReport(report, report.outcome);
  fail("outcome must be 'complete', 'blocked', 'failed', or 'cancelled'.");
}

export function isWorkerCompletionReport(value) {
  try {
    return validateWorkerReport(value).outcome === "complete";
  } catch {
    return false;
  }
}
