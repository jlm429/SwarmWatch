import {test} from 'node:test'
import assert from 'node:assert/strict'
import {monitoring} from '../src/supervise.mjs'
import {createServer} from '../server.mjs'
import {once} from 'node:events'
import {panelMessage, statusLabel} from '../public/app.js'

test('management distinguishes discovery failures and empty results',()=>{
  assert.match(panelMessage(null),/Loading/)
  assert.match(panelMessage(false),/unavailable/)
  assert.match(panelMessage([]),/No registered/)
  assert.equal(panelMessage([{}]),'')
})
test('status summaries isolate enabled, active, waiting, off and unconfigured without path disclosure',async t=>{
  const registry={ids:['a','b','c','d','e'],scopes:['a','b','c','d'].map(id=>({id,cwd:'/fixture'}))}
  const manager=monitoring('mock',registry.scopes,()=>({read:id=>id==='a'?
    {state:'live',rows:['active','idle','approval','unknown'].map(status=>({status}))}:
    {state:'disconnected',rows:[]},stop(){}}))
  const server=createServer({registry,observer:manager})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port
  const enable=id=>fetch(url+'/api/'+id+'/observer/enable',{method:'POST',headers:{Origin:url,'X-SwarmWatch':'observer'}})
  for(const id of ['a','b','c']) assert.equal((await enable(id)).status,200)
  assert.equal((await enable('d')).status,429)
  const rows=await (await fetch(url+'/api/projects/status')).json()
  assert.doesNotMatch(JSON.stringify(rows),/fixture/)
  assert.deepEqual(rows.map(r=>r.state),['live','disconnected','disconnected','off','unconfigured'])
  assert.match(statusLabel(rows[0]),/1 active.*1 waiting.*1 idle.*1 unknown/)
  assert.match(statusLabel(rows[1]),/Enabled.*disconnected/)
  assert.equal(rows[1].active,undefined)
  manager.set('b',false)
  assert.equal((await enable('d')).status,200)
  assert.equal(manager.read('a').state,'live')
})

test('heartbeat health changes from unchecked to observed to stale without polling the project',async t=>{
  const {mkdtemp,realpath,rm,writeFile}=await import('node:fs/promises')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {profilesRegistry}=await import('../src/registry.mjs')
  const {statuses}=await import('../src/status.mjs')
  const dir=await realpath(await mkdtemp(join(tmpdir(),'sw-')))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const registry=await profilesRegistry(dir,[{id:'pilot',agents:true}])
  const status=()=>statuses(registry)[0]
  assert.equal(status().state,'unchecked')
  const now=Date.now()
  await writeFile(join(dir,'pilot.agents.json'),JSON.stringify({
    projectId:'pilot',complete:true,source:'Codex',observedAt:new Date(now).toISOString(),agents:[]
  }))
  await registry.read('pilot')
  assert.equal(status().active,0)
  t.mock.method(Date,'now',()=>now+16000)
  assert.equal(status().state,'stale')
  assert.equal(status().active,undefined)
})
