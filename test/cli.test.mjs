import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {writeFileSync,mkdtempSync,mkdirSync,rmSync,realpathSync,symlinkSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url))
test('private CLI lifecycle binds exact checkouts, survives missing worktree and refuses unsafe state',async t=>{
  const home=realpathSync(mkdtempSync(join(tmpdir(),'sw-')))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const repo=join(home,'repo'), work=join(home,'linked')
  mkdirSync(repo)
  mkdirSync(join(repo,'sub'))
  const env={HOME:home,PATH:process.env.PATH,SWARMWATCH_PORT:'0'}
  const run=(cmd,args,cwd=repo)=>execFileSync(cmd,args,{env,cwd,encoding:'utf8',stdio:'pipe',timeout:5000})
  const sw=(...args)=>run(process.execPath,[cli,...args])
  const rejected=(...args)=>assert.throws(()=>sw(...args),e=>!e.stderr.includes(home)&&e.status===1)
  run('git',['init','-q'])
  run('git',['-c','user.name=test','-c','user.email=test@example.invalid','commit','--allow-empty','-qm','fixture'])
  run('git',['worktree','add','-q','-b','linked',work])
  symlinkSync(repo,join(home,'.swarmwatch'))
  rejected('register','first')
  rmSync(join(home,'.swarmwatch'))
  assert.match(sw('register','first'),/first/)
  rejected('register','duplicate')
  rejected('register','first')
  assert.match(run(process.execPath,[cli,'register','branch','--codex'],work),/branch/)
  assert.match(sw('list'),/branch/)
  assert.match(sw('status'),/first.*stopped/)
  assert.ok(!existsSync(join(repo,'.swarmwatch')))
  const child=spawn(process.execPath,[cli,'start'],{env,cwd:repo,stdio:['ignore','pipe','pipe']})
  t.after(()=>child.kill())
  const exit=once(child,'exit')
  const url=String((await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)}))[0]).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  assert.match(run(process.execPath,[cli,'open','--print'],join(repo,'sub')),/#first/)
  assert.match(sw('status'),/Monitoring not configured/)
  assert.match(sw('status','branch'),/No socket configured/)
  assert.match(sw('doctor'),/running/)
  assert.ok((await fetch(url+'/api/projects/status')).ok)
  rejected('remove','first')
  rejected('start')
  sw('stop')
  await exit
  rmSync(work,{recursive:true})
  const snapshot=join(home,'.swarmwatch','branch.workflow.json')
  writeFileSync(snapshot,'{}')
  sw('remove','branch')
  sw('remove','first')
  assert.match(sw('list'),/No registered/)
  rejected('register','branch')
  assert.ok(existsSync(snapshot))
  rejected('stop')
})

test('foreign listener cannot be adopted or stopped, failed startup releases the lock',async t=>{
  const {createServer}=await import('node:net')
  const home=realpathSync(mkdtempSync(join(tmpdir(),'sw-')))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const other=createServer(socket=>socket.destroy())
  other.listen(0,'127.0.0.1')
  await once(other,'listening')
  t.after(()=>other.close())
  const env={HOME:home,PATH:process.env.PATH,SWARMWATCH_PORT:String(other.address().port)}
  const call=cmd=>execFileSync(process.execPath,[cli,cmd],{env,stdio:'pipe',encoding:'utf8',timeout:3000})
  assert.match(call('doctor'),/unmanaged/)
  assert.throws(()=>call('start'))
  assert.throws(()=>call('stop'))
  assert.ok(other.listening)
  assert.ok(!existsSync(join(home,'.swarmwatch','control.sock')))
})
