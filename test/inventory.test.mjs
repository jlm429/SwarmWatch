import test from 'node:test'
import assert from 'node:assert/strict'
import { link, lstat, mkdir, mkdtemp, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inventory } from '../src/inventory.mjs'

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'sw-inventory-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test('logical and allocated sizes count a hard link once across ordered roots', async t => {
  const dir = await fixture(t)
  const path = join(dir, 'work')
  const cache = join(dir, 'cache')
  await mkdir(path)
  await mkdir(cache)
  const file = join(path, 'artifact')
  await writeFile(file, Buffer.alloc(7000))
  await link(file, join(cache, 'duplicate'))
  const before = await lstat(file)
  const scan = await inventory([{ kind: 'workspace', path, task: 'A-12' }, { kind: 'cache', path: cache }])
  assert.equal(scan.partial, false)
  assert.equal(scan.rows[0].bytes, 7000)
  assert.equal(scan.rows[0].allocated, before.blocks * 512)
  assert.equal(scan.rows[0].task, 'A-12')
  assert.equal(scan.rows[1].bytes, 0)
  assert.equal(scan.rows[1].task, null)
  assert.equal(scan.rows[1].worktrees, null)
  assert.equal((await lstat(file)).ctimeMs, before.ctimeMs)
  assert.ok(Number.isFinite(Date.parse(scan.observedAt)))
  assert.ok(!JSON.stringify(scan).includes(dir))
})

test('Git counts only registrations with gitdir markers and never follows referenced worktrees', async t => {
  const path = await fixture(t)
  const registrations = join(path, '.git/worktrees')
  for (const id of ['one', 'two', 'incomplete']) {
    const entry = join(registrations, id)
    await mkdir(entry, { recursive: true })
    if (id !== 'incomplete') await writeFile(join(entry, 'gitdir'), 'sentinel')
    if (id === 'one') await writeFile(join(entry, 'locked'), 'sentinel')
  }
  const before = await readdir(path, { recursive: true })
  const { rows } = await inventory([{ kind: 'project', path }])
  assert.equal(rows[0].worktrees, 2)
  assert.equal(rows[0].locked, 1)
  assert.equal(rows[0].bytes, 24)
  assert.ok(!JSON.stringify(rows).includes('sentinel'))
  assert.deepEqual(await readdir(path, { recursive: true }), before)
})

test('skips symlinks, private directories, missing roots and root replacements', async t => {
  const dir = await fixture(t)
  const path = join(dir, 'project')
  const outside = join(dir, 'outside')
  await mkdir(join(path, '.codex'), { recursive: true })
  await mkdir(outside)
  await writeFile(join(outside, 'artifact'), 'sentinel')
  await writeFile(join(path, '.codex', 'artifact'), 'sentinel')
  await symlink(outside, join(path, '.git'))
  const { partial, rows } = await inventory([
    { kind: 'project', path },
    { kind: 'cache', path: join(path, '.git') },
    { kind: 'experiment', path: join(dir, 'missing') },
  ])
  assert.equal(partial, true)
  for (const row of rows) {
    assert.equal(row.bytes, 0)
    assert.equal(row.partial, true)
    assert.equal(row.worktrees, null)
  }
})

test('limits mark truncated results and leave unknown Git counts unavailable', async t => {
  const path = await fixture(t)
  await writeFile(join(path, 'one'), '1')
  await writeFile(join(path, 'two'), '2')
  for (const limits of [{ maxEntries: 1 }, { maxMs: 0 }]) {
    const scan = await inventory([{ kind: 'project', path }], limits)
    assert.ok(scan.partial && scan.rows[0].partial)
    assert.ok(scan.rows[0].bytes < 2)
    assert.equal(scan.rows[0].worktrees, null)
  }
})

test('an empty Git registration set differs from an inaccessible one', async t => {
  const path = await fixture(t)
  const git = join(path, '.git')
  await mkdir(git)
  const roots = [{ kind: 'project', path }]
  const empty = await inventory(roots)
  assert.equal(empty.rows[0].worktrees, 0)
  assert.equal(empty.rows[0].locked, 0)
  await symlink(path, join(git, 'worktrees'))
  const hidden = await inventory(roots)
  assert.equal(hidden.rows[0].worktrees, null)
  assert.equal(hidden.rows[0].locked, null)
  assert.ok(hidden.partial)
})
