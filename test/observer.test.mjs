import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { createRequire } from 'node:module'
import { supervise } from '../src/supervise.mjs'

const {WebSocketServer} = createRequire(new URL('../src/observer/package.json',import.meta.url))('ws')
const sentinel = 'PRIVATE_SAMPLE'
const root = {id:'one', cwd:'/fixture/a',source:'cli',status:{type:'idle'},preview:sentinel}
const child = {id:'two',cwd:root.cwd,parentThreadId:'one',source:{subAgent:{thread_spawn:{parent_thread_id:'one'}}},
  status:{type:'active',activeFlags:[]},agentRole:'coder',model:'gpt-5.4',reasoningEffort:'high'}
const unrelated = {...root,id:'three',cwd:'/fixture/b'}
const escaped = {...child,id:'four',cwd:unrelated.cwd}
const threads = [root,child,unrelated,escaped]
const scopes = [{id:'first',cwd:root.cwd},{id:'second',cwd:unrelated.cwd}]

async function until(check) {
  for (let i=0;i<100;i++) {
    if (check()) return
    await delay(50)
  }
  assert.fail('Timed out waiting for observer')
}

async function fixture(t, listing = () => ({data:threads,nextCursor:null})) {
  const dir = await mkdtemp(join(await realpath(tmpdir()),'observer-'))
  const path = join(dir,'test.sock')
  const server = createServer()
  const wss = new WebSocketServer({server})
  server.listen(path)
  await once(server,'listening')
  const requests = []
  let socket, connections = 0
  wss.on('connection',ws => {
    socket = ws
    connections++
    ws.on('message',msg => {
      const req = JSON.parse(msg)
      requests.push(req)
      const {method,id,params} = req
      const send = data => ws.send(JSON.stringify(data))
      if (method==='initialized') {
        send({method:'item/completed',params:{text:sentinel}})
        send({id:444,method:'item/commandExecution/requestApproval',params:{text:sentinel}})
        return
      }
      const results = {
        initialize:{userAgent:'fixture'},
        'thread/loaded/list':{data:threads.map(t=>t.id),nextCursor:null},
        'thread/list':method==='thread/list' ? listing(params) : null,
        'thread/turns/list':{data:[{items:[],status:'completed',durationMs:1250,error:{message:sentinel}}]}
      }
      if (method in results) send({id,result:results[method]})
    })
  })
  const observer = supervise(path,scopes)
  t.after(async()=>{
    observer.stop()
    for(const ws of wss.clients) ws.terminate()
    wss.close()
    server.close()
    await rm(dir,{recursive:true,force:true})
  })
  return {path,observer,requests,get socket(){return socket},get connections(){return connections}}
}

test('isolated observer enforces read operations, ancestry, metadata projection and disconnect',async t=>{
  const f = await fixture(t)
  const read = () => f.observer.read('first')
  await until(()=>read()?.state==='live' && f.observer.read('second')?.state==='live')
  const a = read()
  assert.equal(a.rows.length,2)
  assert.equal(f.observer.read('second').rows.length,1)
  assert.equal(f.observer.read('other'),undefined)
  assert.equal(a.rows[1].parentId,a.rows[0].id)
  assert.equal(a.rows[1].status,'active')
  assert.equal(a.rows[0].status,'idle')
  assert.equal(a.rows[0].durationMs,1250)
  assert.doesNotMatch(JSON.stringify(a),/PRIVATE_SAMPLE|fixture|one|two/)
  const send = data => f.socket.send(JSON.stringify(data))
  for (const tokens of [17,17,24]) send({method:'thread/tokenUsage/updated',params:{threadId:'two',tokenUsage:{total:{totalTokens:tokens}}}})
  await until(()=>read()?.rows[1]?.tokens===24)
  assert.equal(f.observer.read('second').rows[0].tokens,null)
  const allowed = ['initialize','initialized','thread/loaded/list','thread/list','thread/turns/list']
  assert.ok(f.requests.every(r=>allowed.includes(r.method)))
  assert.ok(f.requests[0].params.capabilities.optOutNotificationMethods.includes('item/completed'))
  for(const {method,params} of f.requests) {
    if(method==='thread/list') {
      assert.ok(scopes.some(s=>s.cwd===params.cwd))
      assert.equal(params.useStateDbOnly,true)
      assert.ok(params.includedThreadIds.length)
    }
    if(method==='thread/turns/list') {
      assert.notEqual(params.threadId,'four')
      assert.equal(params.itemsView,'notLoaded')
    }
  }
  f.socket.terminate()
  await until(()=>read().state==='disconnected')
  assert.deepEqual(read().rows,[])
  await until(()=>f.connections>1 && read().state==='live')
  assert.equal(read().rows[1].tokens,null)
})

test('a stream of unrelated notifications cannot indefinitely defer refresh', async t => {
  const f = await fixture(t)
  const read = () => f.observer.read('first')
  await until(()=>read().state==='live')
  const before = read().observedAt
  const timer = setInterval(()=>f.socket.send(JSON.stringify({
    method:'thread/status/changed',params:{threadId:'other',status:{type:'idle'}}
  })),75)
  t.after(()=>clearInterval(timer))
  await delay(2500)
  assert.notEqual(read().observedAt,before)
  assert.ok(f.requests.filter(r=>r.method==='thread/loaded/list').length<=3)
})

test('observer reports only bounded process self measurements alongside safe rows',async t=>{
  const f=await fixture(t)
  await until(()=>f.observer.read('first').state==='live')
  const metrics=f.observer.read('first').resources
  assert.ok(metrics.rss>0 && metrics.cpuMicros>=0 && metrics.uptimeMs>0)
  assert.deepEqual(Object.keys(metrics).sort(),['cpuMicros','rss','uptimeMs'])
})

test('discard content before even the transport promise resolves',async t=>{
  const {openReader} = await import('../src/observer/transport.mjs')
  const f = await fixture(t)
  await until(()=>f.observer.read('first').state==='live')
  const reader = await openReader(f.path,()=>{},()=>{})
  t.after(()=>reader.close())
  const list = await reader.list('/fixture/a',['one','two'],null)
  assert.doesNotMatch(JSON.stringify(list),/PRIVATE_SAMPLE|fixture\/b/)
  assert.deepEqual(list.data.map(r=>r.id),['one','two'])
  const turns = await reader.latest('one')
  assert.doesNotMatch(JSON.stringify(turns),/PRIVATE_SAMPLE|error|items/)
})

test('conflicting same ID in transport is not attributed to either root',async t=>{
  const {openReader}=await import('../src/observer/transport.mjs')
  const f=await fixture(t)
  await until(()=>f.observer.read('first').state==='live')
  const reader=await openReader(f.path,()=>{},()=>{})
  t.after(()=>reader.close())
  threads.push({...root,cwd:'/fixture/b'})
  t.after(()=>threads.pop())
  const reply=await reader.list(root.cwd,['one','two'],null)
  assert.equal(reply.data.some(t=>t.id==='one'),false)
})

test('a daemon requiring explicit ancestor searches reveals loaded children',async t=>{
  const f=await fixture(t,p=>({data:p.ancestorThreadId==='one'?[child]:[root]}))
  await until(()=>f.observer.read('first').state==='live')
  const rows=f.observer.read('first').rows
  assert.equal(rows.length,2)
  assert.equal(rows[1].parentId,rows[0].id)
  assert.ok(f.requests.some(r=>r.params?.ancestorThreadId==='one' && r.params.cwd===root.cwd))
})

test('a conflicting second page excludes the root and descendants from enrichment',async t=>{
  const f=await fixture(t,p=>p.cursor?{data:[{...root,cwd:'/outside'}]}:{data:[root,child],nextCursor:'more'})
  await until(()=>f.observer.read('first').state==='live')
  assert.deepEqual(f.observer.read('first').rows,[])
  assert.ok(!f.requests.some(r=>r.method==='thread/turns/list'))
})

test('only PR 141 reviewer labels and rounds survive the transport and worker',async t=>{
  const sub=(path)=>({...child,source:{subAgent:{thread_spawn:{parent_thread_id:'one',agent_path:path}}}})
  const f=await fixture(t,()=>({data:[root,sub('/root/'+sentinel+'/design_review_security_r1')]}))
  await until(()=>f.observer.read('first').state==='live')
  const rows=f.observer.read('first').rows
  assert.deepEqual(rows[1].review,{specialty:'security',round:1})
  assert.equal(rows[1].role,'coder')
  assert.doesNotMatch(JSON.stringify(rows),/design_review|agent_path|PRIVATE_SAMPLE/)
})

test('unsupported task paths and matching nicknames cannot label a child',async t=>{
  const {openReader}=await import('../src/observer/transport.mjs')
  const spawn={parent_thread_id:'one',agent_path:'/root/'+sentinel+'/design_review_db_r1'}
  const row={...child,agentNickname:'design_review_security_r1',source:{subAgent:{thread_spawn:spawn}}}
  const f=await fixture(t,()=>({data:[root,row]}))
  await until(()=>f.observer.read('first').state==='live')
  const reader=await openReader(f.path,()=>{},()=>{})
  t.after(()=>reader.close())
  const list=await reader.list(root.cwd,['one','two'],null)
  assert.equal(list.data[1].review,null)
  assert.doesNotMatch(JSON.stringify(list),/PRIVATE_SAMPLE|design_review|agent_path|agentNickname/)
  assert.equal(f.observer.read('first').rows[1].review,null)
})
