import test from 'node:test'
import assert from 'node:assert/strict'
import { controller, attention, agentState, observerTree, turnLabel } from '../public/app.js'
import { project } from '../src/projects.mjs'

test('switch clears old records immediately and ignores late responses', async () => {
  const states = []
  const pending = {}
  const load = controller(id => new Promise(resolve => { pending[id] = resolve }), s => states.push(s))
  const first = load('alpha')
  const second = load('beta')
  assert.deepEqual(states.at(-1), { state: 'loading', id: 'beta' })
  pending.beta({ project: project('beta') })
  await second
  pending.alpha({ project: project('alpha') })
  await first
  assert.equal(states.at(-1).data.project.id, 'beta')
})

test('failed reads preserve the same project only and never relabel it', async () => {
  const states = []
  const data = { project: project('alpha') }
  let calls = 0
  const load = controller(async () => {
    if (++calls === 2) throw new Error('sentinel')
    return data
  }, s => states.push(s))
  await load('alpha')
  await load('alpha')
  assert.equal(states.at(-1).state, 'stale')
  assert.equal(states.at(-1).data, data)
  await load('beta')
  assert.deepEqual(states.at(-1), { state: 'error', id: 'beta' })
})

test('attention distinguishes owner, prerequisite and clear states', () => {
  assert.match(attention(project('alpha')).title, /approval/i)
  assert.match(attention(project('beta')).detail, /B-23/)
  assert.match(attention({ tasks: [] }).title, /no open/i)
})

test('host failure retains only same-project samples and recovers independently', async () => {
  const states = []
  const host = { cpu: 7, observedAt: '2026-01-12T12:00:00Z' }
  const samples = [host, null, null, { cpu: 15 }, null]
  const load = controller(async id => ({ project: project(id), host: samples.shift() }), s => states.push(s))
  await load('alpha')
  await load('alpha')
  await load('alpha')
  assert.equal(states.at(-1).state, 'ok')
  assert.equal(states.at(-1).hostStale, true)
  assert.equal(states.at(-1).data.host, host)
  await load('alpha')
  assert.equal(states.at(-1).hostStale, false)
  assert.equal(states.at(-1).data.host.cpu, 15)
  await load('beta')
  assert.equal(states.at(-1).data.host, null)
})

test('unavailable and uncertain records do not imply all clear', () => {
  assert.match(attention({unavailable:true}).title,/unavailable/i)
  assert.match(attention({tasks:[],ownerPending:null}).title,/unknown/i)
  assert.match(attention({tasks:[],review:{outcome:'clarification'}}).title,/clarification/i)
  assert.match(attention({tasks:[{status:'unknown'}]}).title,/unknown/i)
})

test('active gate blockers count and simultaneous owner decisions are visible', () => {
  const review = {outcome:'pending',rounds:[{blockers:1}]}
  const record = {tasks:[],epic:'A-12',ownerPending:false,review}
  assert.match(attention(record).title,/blocker/i)
  review.rounds.push({blockers:0})
  assert.doesNotMatch(attention(record).title,/blocker/i)
  record.ownerPending = true
  review.outcome = 'clarification'
  const summary = attention(record)
  assert.match(summary.title,/clarification/i)
  assert.match(summary.title,/owner approval/i)
})

test('a lost connection or expiring heartbeat hides current activity', () => {
  const feed = {state:'live',observedAt:'2026-01-01T00:00:00.000Z'}
  const start = Date.parse(feed.observedAt)
  assert.equal(agentState(feed,false,start+5000),'live')
  assert.equal(agentState(feed,true,start+5000),'stale')
  assert.equal(agentState(feed,false,start+15001),'stale')
  assert.equal(agentState(null,false,start),'unavailable')
})

const feed = {
  state:'live', observedAt:'2026-01-01T00:00:00.000Z',
  rows:[
    {id:'s3',parentId:'s2',status:'approval'},
    {id:'s2',parentId:'s1',status:'active'},
    {id:'s1',parentId:null,status:'idle'},
    {id:'s4',parentId:'s1',status:'input'},
    {id:'s5',parentId:null,status:'error'}
  ]
}

test('observer nests unordered rows and counts observed states separately', () => {
  const tree = observerTree(feed,false,Date.parse(feed.observedAt))
  assert.deepEqual(tree.roots.map(node => node.id),['s1','s5'])
  assert.equal(tree.roots[0].children[0].children[0].id,'s3')
  assert.equal(tree.counts,'1 active · 1 idle · 2 waiting · 1 error')
  assert.equal(observerTree({...feed,rows:[]},false,Date.parse(feed.observedAt)).counts,'No threads observed')
})

test('observer removes rows on expiry, disconnect, bad timestamps and failed refresh', () => {
  const start = Date.parse(feed.observedAt)
  for (const tree of [
    observerTree(feed,true,start), observerTree(feed,false,start+15001),
    observerTree({...feed,state:'disconnected'},false,start),
    observerTree({...feed,observedAt:null},false,start)
  ]) {
    assert.deepEqual(tree.roots,[])
    assert.match(tree.counts,/unknown/)
  }
  assert.equal(observerTree({...feed,state:'demo',observedAt:null}).roots.length,2)
})

test('turn wall time and outcome stay distinct from a current runtime state', () => {
  assert.equal(turnLabel({durationMs:null,turnStatus:null}),'Unavailable')
  assert.equal(turnLabel({durationMs:0,turnStatus:'completed'}),'Completed · 0.00 s')
  assert.equal(turnLabel({durationMs:1600,turnStatus:'interrupted'}),'Interrupted · 1.60 s')
  assert.equal(turnLabel({durationMs:null,turnStatus:'inProgress'}),'In progress · Time unavailable')
})

test('ongoing wall time uses the turn clock and never the connection age', () => {
  const running = {turnStatus:'inProgress',startedAt:1700000000,durationMs:null}
  assert.equal(turnLabel(running,1700000005500),'In progress · ~5 s elapsed')
  assert.equal(turnLabel(running,1699999999900),'In progress · Time unavailable')
})

test('monitoring off is a distinct state with no retained hierarchy', () => {
  const result = observerTree({...feed,state:'off'},false)
  assert.equal(result.state,'off')
  assert.deepEqual(result.roots,[])
  assert.equal(result.counts,'Monitoring off')
})

test('cached off state cannot confirm a switch while the server is unreachable',async()=>{
  const {monitorControl}=await import('../public/app.js')
  assert.deepEqual(monitorControl('off','ok'),{action:'enable',confirmed:true})
  for (const current of ['off','live','disconnected']) {
    assert.deepEqual(monitorControl(current,'stale'),{action:'disable',confirmed:false})
  }
})

test('design review task names label the spawn independently of the native role',async()=>{
  const {reviewTitle}=await import('../public/app.js')
  assert.equal(reviewTitle({parentId:null}),'Root session')
  assert.equal(reviewTitle({parentId:'s1'}),'Subagent')
  assert.equal(reviewTitle({parentId:'s1',role:'worker',review:{specialty:'architect',round:2}}),
    'Architecture reviewer · Round 2')
})
