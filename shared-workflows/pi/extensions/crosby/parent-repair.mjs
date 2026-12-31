import { assertStableRevision } from './gate-stage.mjs';

export function createParentRepairPreparation(exec) {
  async function checkBranch({ path, branch }) {
    const result = await exec('git', ['branch', '--show-current'], { cwd: path });
    if (!branch || result.code !== 0 || result.stdout.trim() !== branch) throw new Error('Retained worktree branch changed.');
  }
  return async ({ worker, parentWorktree, revision, recover = false }) => {
    const retained = worker?.taskWorktree;
    if (!retained?.path || !parentWorktree?.path || retained.path === parentWorktree.path || ![1, 2, 3].includes(worker.repairAttempts)) {
      throw new Error('Parent repair requires an isolated retained child and a reserved repair attempt.');
    }
    if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(revision)) throw new Error('Missing verified parent revision.');
    await checkBranch(parentWorktree);
    await assertStableRevision(exec, parentWorktree.path, revision);
    const branch = `${retained.branch}-repair-${worker.repairAttempts}-${revision.slice(0, 12)}`;
    const repair = { ...retained, branch, baseSha: revision };
    const options = { cwd: retained.path };
    let previous;
    if (recover) {
      if (!worker.parentRepairPreparationRequired || !worker.parentRepairPending) throw new Error('No reserved parent repair.');
      // A restart may have missed the registry write after git switch. Never switch or reset on recovery.
      await checkBranch(repair);
      await assertStableRevision(exec, repair.path, revision);
      const original = await exec('git', ['rev-parse','--verify',`refs/heads/${retained.branch}`],options);
      if (original.code !== 0 || !original.stdout.trim()) throw new Error('Original repair branch missing.');
      previous = original.stdout.trim();
    } else {
      await checkBranch(retained);
      previous = await assertStableRevision(exec, retained.path);
    }
    const ancestry = await exec('git', ['merge-base', '--is-ancestor', previous, revision], options);
    if (ancestry.code !== 0) throw new Error('Child HEAD is not a confirmed ancestor of the integrated parent.');
    if (!recover) {
      const created = await exec('git', ['switch', '--no-overwrite-ignore', '-c', branch, revision], options);
      if (created.code !== 0) throw new Error('Cannot create a fresh repair branch. Inspect retained branches and local files.');
    }
    await checkBranch(repair);
    await assertStableRevision(exec, repair.path, revision);
    await checkBranch(parentWorktree);
    await assertStableRevision(exec, parentWorktree.path, revision);
    return repair;
  };
}
