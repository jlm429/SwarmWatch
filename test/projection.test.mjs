import test from 'node:test'
import assert from 'node:assert/strict'
import { projectThreads, reviewLabel, validRows } from '../src/observer/projection.mjs'

const cwd = '/work/a'
const root = {id:'root', cwd, source:'cli', status:{type:'idle'}, preview:'SENTINEL'}
function child(id, parent) {
  return {
    id, cwd, parentThreadId:parent, source:{subAgent:{thread_spawn:{parent_thread_id:parent,agent_role:'coder'}}},
    status:{type:'active',activeFlags:[]}, model:'gpt-5.4', reasoningEffort:'high',
    threadSource:'SENTINEL', turns:[{items:['SENTINEL']}], agentNickname:'SENTINEL'
  }
}
function project(threads) {
  const names = new Map()
  return projectThreads(threads,cwd,id => {
    if (!names.has(id)) names.set(id,'s' + (names.size + 1))
    return names.get(id)
  })
}

test('links nested agents out of order and projects settings only', () => {
  for (const source of ['cli','vscode','appServer','exec']) {
    const threads = project([child('grandchild','sub'),{...root,source},{...child('sub','root'),parentThreadId:null}])
    assert.equal(threads.size,3)
    assert.equal(threads.get('root').parentId,null)
    assert.equal(threads.get('root').status,'idle')
    assert.equal(threads.get('sub').parentId,threads.get('root').id)
    assert.deepEqual(threads.get('grandchild'),{
      id:threads.get('grandchild').id,parentId:threads.get('sub').id,status:'active',role:'coder',review:null,
      model:'gpt-5.4',effort:'high',tokens:null,startedAt:null,durationMs:null,turnStatus:null
    })
    const rows = [...threads.values()]
    assert.ok(validRows(rows))
    assert.doesNotMatch(JSON.stringify(rows),/SENTINEL|grandchild|root|work|actualModel/)
  }
})

test('a missing, duplicate, conflicting or out-of-scope ancestor invalidates its branch', () => {
  const sub = child('sub','root')
  for (const parents of [
    [], [root,root], [root,{...root,cwd:'/work/b'}], [{...root,cwd:cwd+'/nested'}],
    [{...root,source:'unknown'}], [{...root,source:{custom:'cli'}}], [{...root,parentThreadId:'other'}],
    [child('root','sub')], [child('root','root')], [child('root','orphan')],
    [{...child('root','other'),parentThreadId:'sub'}],
  ]) assert.equal(project([...parents,sub,child('nested','sub')]).size,0)
  assert.equal(project([root,{...sub,parentThreadId:'other'},child('nested','sub')]).size,1)
  assert.equal(project([root,{...sub,cwd:'/work/b'},child('nested','sub')]).size,1)
})

test('unknown fields never provide model, effort, role or active execution evidence', () => {
  for (const [status,expected] of [
    [{type:'active',activeFlags:['waitingOnApproval']},'approval'],
    [{type:'active',activeFlags:['waitingOnUserInput']},'input'],
    [{type:'systemError'},'error'], [{type:'notLoaded'},'unknown'],
    [{type:'active',activeFlags:['other']},'unknown'], [{type:'active'},'unknown'],
  ]) {
    const value = project([{...root,status,agentRole:'SENTINEL',model:'gpt-5-SENTINEL',reasoningEffort:'SENTINEL'}]).get('root')
    assert.equal(value.status,expected)
    assert.deepEqual([value.role,value.model,value.effort],[null,null,null])
  }
})

test('IPC validates the complete row schema, numbers, aliases and ancestry', () => {
  const row = {...project([root]).get('root'),durationMs:121,tokens:0,turnStatus:'completed'}
  assert.ok(validRows([row]))
  assert.ok(validRows([]))
  for (const bad of [
    {message:'SENTINEL'}, {id:'root'}, {id:1}, {parentId:row.id}, {parentId:'s2'},
    {status:'running'}, {role:'SENTINEL'}, {model:'SENTINEL'}, {effort:'SENTINEL'},
    {tokens:-1}, {tokens:NaN}, {durationMs:1.1}, {durationMs:2**60}, {turnStatus:'SENTINEL'}
  ]) assert.equal(validRows([{...row,...bad}]),false)
  assert.equal(validRows([{...row,parentId:'s2'},{...row,id:'s2',parentId:row.id}]),false)
  assert.equal(validRows(Array.from({length:101},(_,i)=>({...row,id:'s'+(i+1)}))),false)
  for(const rows of [[row,row],null,[null],{},[{}]]) assert.equal(validRows(rows),false)
})

test('mixed session origins are ambiguous even with a matching parent', () => {
  const sub = child('sub','root')
  for (const source of [
    {...sub.source,custom:'cli'},
    {subAgent:{...sub.source.subAgent,other:'SENTINEL'}}
  ]) assert.equal(project([root,{...sub,source}]).size,1)
})

test('same directory cannot join an explicit conflicting Codex project lineage', () => {
  const family = [
    {...root,projectId:'project-one'},
    {...child('child','root'),projectId:'project-two'},
    child('leaf','child')
  ]
  assert.equal(project(family).size,0)
  family[1].projectId = 'project-one'
  assert.equal(project(family).size,3)
})

test('current daemon Astra setting is a recognized model label',()=>{
  assert.equal(project([{...root,model:'gpt-6.3-astra'}]).get('root').model,'gpt-6.3-astra')
})

test('review labels require an exact final task segment and valid IPC fields',()=>{
  const rows=[...project([root,child('sub','root')]).values()]
  for (const specialty of ['pm','architect','designer','security','ux','cto']) {
    const review={specialty,round:2}
    assert.deepEqual(reviewLabel('/root/parent/design_review_'+specialty+'_r2_2'),review)
    assert.ok(validRows([rows[0],{...rows[1],review}]))
  }
  for (const bad of ['security_r0','security_r01','security_r1_1','security_r2_02','security_r1_extra',
    'security_r2/child','engineer_r1','ux_r1\n','pm_r123456789','cto_R1']) {
    assert.equal(reviewLabel('/root/design_review_'+bad),null)
  }
  for (const path of [undefined,null,[],{},'design_review_pm_r2','/outside/design_review_pm_r2',
    '/root//design_review_ux_r3','/root/../design_review_cto_r2']) assert.equal(reviewLabel(path),null)
  for (const review of [{specialty:'security',round:0},{specialty:'SENTINEL',round:1},
    {specialty:'ux',round:1,extra:'SENTINEL'},{specialty:'pm',round:'2'}]) {
    assert.equal(validRows([rows[0],{...rows[1],review}]),false)
  }
  assert.equal(validRows([{...rows[0],review:{specialty:'pm',round:1}}]),false)
})
