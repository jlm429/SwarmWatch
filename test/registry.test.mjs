import test from 'node:test'
import assert from 'node:assert/strict'
import { rm, mkdtemp, mkdir, writeFile, symlink, realpath, link, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registry } from '../src/registry.mjs'

async function fixture(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'watch-'))
  t.after(() => rm(base, {recursive:true, force:true}))
  const dir = join(base, 'inputs')
  const root = join(base, 'project')
  await mkdir(dir)
  await mkdir(root)
  const save = (name, data) => writeFile(join(dir, name + '.json'), JSON.stringify(data))
  const profile = {id:'pilot', roots:[{kind:'project', path:root}], agents:true}
  await save('swarmwatch', [profile])
  return {dir, root, save, profile}
}

test('independent opt-ins, reads only fixed files and hides paths', async t => {
  const {dir,root,save,profile} = await fixture(t)
  const group = await registry(dir)
  assert.deepEqual(group.ids, ['pilot'])
  assert.equal(await group.read('other'), null)
  assert.equal((await group.read('pilot')).project.unavailable, true)
  await save('pilot.agents', {projectId:'pilot',source:'Codex',observedAt:new Date().toISOString(),
    complete:true,agents:[{id:'agent-1',status:'running',role:'coder'}]})
  await save('pilot.workflow', {id:'pilot',epic:'A-12',milestone:'Design',ownerPending:false,
    eventAt:'2026-01-12T15:30:00.000Z',tasks:[]})
  const data = await group.read('pilot')
  assert.equal(data.agents.state, 'live')
  assert.equal(data.project.epic, 'A-12')
  assert.equal(data.canScan, true)
  assert.ok(!JSON.stringify(data).includes(root))
  assert.deepEqual(await readdir(root), [])
  await save('swarmwatch', [{...profile,agents:false}])
  assert.equal((await (await registry(dir)).read('pilot')).agents.state,'unavailable')
})

test('registry rejects duplicate identities, overlapping directories and symlinks', async t => {
  const {dir,root,save,profile} = await fixture(t)
  await mkdir(root + '/nested')
  await symlink(root,root+'-alias')
  for(const config of [[profile,profile], [{id:'alpha'}], [{id:'../other'}],
    [profile,{id:'two',roots:[{kind:'build',path:root+'/nested'}]}],
    [{id:'two',roots:[{kind:'cache',path:root+'-alias'}]}],
    [{id:'bad',roots:[{kind:'build',path:dir}]}]]) {
    await save('swarmwatch',config)
    await assert.rejects(registry(dir))
  }
})

test('refuses linked inputs, oversized records and malformed data without blocking scans', async t => {
  const {dir,root} = await fixture(t)
  const group = await registry(dir)
  await writeFile(root+'/marker','SENTINEL')
  await symlink(root+'/marker',dir+'/pilot.workflow.json')
  await link(root+'/marker',dir+'/pilot.agents.json')
  const snapshot = await group.read('pilot')
  assert.equal(snapshot.project.unavailable,true)
  assert.equal(snapshot.agents.state,'invalid')
  assert.doesNotMatch(JSON.stringify(snapshot),/SENTINEL/)
  const [a,b] = await Promise.all([group.scan('pilot'),group.scan('pilot')])
  assert.equal(a,b)
  assert.equal(a.rows[0].bytes,8)
  assert.equal(await group.scan('pilot'),a)
  assert.equal(await group.scan('other'),null)
  await writeFile(dir+'/swarmwatch.json',' '.repeat(300000)+'[]')
  await assert.rejects(registry(dir))
})

test('absent and invalid feeds are distinct and failures do not persist after recovery', async t => {
  const {dir, save} = await fixture(t)
  const group = await registry(dir)
  assert.equal((await group.read('pilot')).agents.state, 'unavailable')
  await save('pilot.agents', {projectId:'unrelated'})
  assert.equal((await group.read('pilot')).agents.state, 'invalid')
  await save('pilot.agents',{projectId:'pilot',source:'Metaswarm',complete:true,
    observedAt:new Date().toISOString(),agents:[]})
  assert.equal((await group.read('pilot')).agents.state,'live')
})

test('broad system roots are refused before traversal', async t => {
  const {dir,save} = await fixture(t)
  for (const path of ['/', '/Users', '/private/tmp', '/usr']) {
    await save('swarmwatch',[{id:'pilot',roots:[{kind:'project',path}]}])
    await assert.rejects(registry(dir))
  }
})

test('Codex observation requires a single explicit project root and excludes heartbeat mode', async t => {
  const {dir,root,save,profile} = await fixture(t)
  const enabled = {...profile,codex:true,agents:false}
  for (const invalid of [{...profile,codex:true},{...enabled,roots:[]},{...enabled,codex:1}]) {
    await save('swarmwatch',[invalid])
    await assert.rejects(registry(dir))
  }
  await save('swarmwatch',[enabled,{id:'pilot2'}])
  assert.deepEqual((await registry(dir)).scopes,[{id:'pilot',cwd:root}])
})
