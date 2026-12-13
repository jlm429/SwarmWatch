#!/usr/bin/env node
import {execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {lstat,mkdir,readFile,realpath,rename,writeFile} from 'node:fs/promises'
import {connect,createServer as channel} from 'node:net'
import {homedir} from 'node:os'
import {join,dirname} from 'node:path'
import {createServer} from './server.mjs'
import {profilesRegistry} from './src/registry.mjs'
import {monitoring} from './src/supervise.mjs'
import {statuses} from './src/status.mjs'
import {statusLabel} from './public/app.js'

const help = `swarmwatch register ALIAS [--codex] | remove ALIAS | list | status [ALIAS]
swarmwatch start [--observer-socket SOCKET] | stop | doctor | open [ALIAS] [--print]
Start runs in the foreground. Change registrations while stopped. All readers start off.`
function fail(message) {
  throw Object.assign(new Error(),{notice:message})
}
async function owned(path,type) {
  const info = await lstat(path)
  if (!info[type]() || info.uid!==process.getuid() || (info.mode & 0o077) ||
      (type==='isFile' && (info.nlink!==1 || info.size>262144))) fail('Unsafe local state. Check ownership and permissions.')
}
function checkout() {
  try {
    const path = execFileSync('git',['--no-optional-locks','rev-parse','--show-toplevel'],{
      encoding:'utf8',stdio:'pipe',timeout:2500,env:{PATH:process.env.PATH,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}
    }).replace(/\n$/,'')
    if (!path.startsWith('/') || /[\r\n]/.test(path)) throw Error()
    return realpath(path)
  } catch { fail('Cannot resolve a Git checkout. Check Git or supply a registered alias.') }
}
async function readProfiles(file) {
  try { await owned(file,'isFile') }
  catch (error) { if (error.code==='ENOENT') return []
    throw error }
  const items = JSON.parse(await readFile(file,'utf8'))
  if (!Array.isArray(items) || items.some(p=>p.roots?.length!==1 || p.roots[0].kind!=='project' ||
    !/^[a-z][a-z0-9-]{0,23}$/.test(p.id) || typeof p.roots[0].path!=='string')) fail('Invalid CLI registry.')
  return items
}

// A private Unix listener doubles as an exclusive lock. Never signal a PID.
async function query(socket,command) {
  await owned(socket,'isSocket')
  const client = connect(socket)
  client.setTimeout(2000,()=>client.destroy(Error()))
  client.on('connect',()=>client.write(command+'\n'))
  let data=''
  for await (const chunk of client) {
    data+=chunk
    if (data.length>16384) throw Error()
  }
  return JSON.parse(data)
}
async function serve(lock,dir,items,path,port) {
  if (path) {
    if (!items.some(p=>p.codex)) fail('Register a project with --codex first.')
    if (await realpath(path)!==path) fail('Use a canonical observer socket.')
    await owned(dirname(path),'isDirectory')
    const info=await lstat(path)
    if (!info.isSocket() || info.uid!==process.getuid()) fail('Invalid observer socket.')
    await import('./src/observer/transport.mjs')
  }
  const registry=items.length ? await profilesRegistry(dir,items) : undefined
  const observer=path ? monitoring(path,registry.scopes) : undefined
  const server=createServer({registry,observer})
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  function stop() {
    observer?.stop()
    server.close()
    server.closeAllConnections()
    lock.close()
  }
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
  lock.on('connection',peer=>{
    peer.setTimeout(1500,()=>peer.destroy())
    peer.on('error',()=>peer.destroy())
    peer.once('data',chunk=>{
      if (chunk.toString()==='stop\n') {
        peer.end('{"stopped":true}')
        stop()
      } else if (chunk.toString()==='status\n') {
        peer.end(JSON.stringify({url,rows:statuses(registry,observer)}))
      } else peer.destroy()
    })
  })
  console.log('SwarmWatch running '+url+' · Ctrl+C to stop')
}

async function main([command,...args]) {
  if (!command || command==='--help') return console.log(help)
  const arg=args[0]
  const valid = {
    register:args.length===1 || (args.length===2 && args[1]==='--codex'),
    remove:args.length===1, list:!args.length, doctor:!args.length, stop:!args.length,
    start:!args.length || (args.length===2 && arg==='--observer-socket'),
    open:args.length<=1 || (args.length===2 && args[1]==='--print'), status:args.length<=1
  }
  if (!Object.hasOwn(valid,command) || !valid[command]) fail(help)
  process.umask(0o077)
  const dir=join(await realpath(homedir()),'.swarmwatch')
  await mkdir(dir,{recursive:true,mode:0o700})
  await owned(dir,'isDirectory')
  const socket=join(dir,'control.sock')
  if (Buffer.byteLength(socket)>102) fail('Home path too long for private socket.')
  const file=join(dir,'swarmwatch.json')
  const port=Number(process.env.SWARMWATCH_PORT ?? 4317)
  if (command==='stop') {
    try {
      if (!(await query(socket,'stop')).stopped) fail('Stop failed.')
    } catch (error) {
      if (error.code==='ENOENT') fail('No managed service is running.')
      throw error
    }
    return console.log('Stopped')
  }
  if (['register','remove','start'].includes(command)) {
    const lock=channel()
    lock.listen(socket)
    await once(lock,'listening')
    let serving=false
    try {
      const items=await readProfiles(file)
      if (command==='start') {
        await serve(lock,dir,items,args[1],port)
        serving=true
        return
      }
      if (command==='register') {
        items.push({id:arg,codex:args.length===2,roots:[{kind:'project',path:await checkout()}]})
        await profilesRegistry(dir,items)
        // A retained feed belongs to the previous registration, even after removal.
        for (const suffix of ['workflow','agents']) {
          try {
            await lstat(join(dir,arg+'.'+suffix+'.json'))
            fail('Alias has a retained snapshot. Choose a new alias.')
          } catch (error) {
            if (error.code!=='ENOENT') throw error
          }
        }
      } else {
        const index=items.findIndex(p=>p.id===arg)
        if (index<0) fail('Alias not registered.')
        items.splice(index,1)
      }
      const temp=join(dir,'registration-'+process.pid+'.tmp')
      await writeFile(temp,JSON.stringify(items),{flag:'wx',mode:0o600})
      await rename(temp,file)
      console.log(command==='register'?'Registered':'Removed',arg)
    } finally {
      if (!serving) lock.close()
    }
    return
  }
  const items=await readProfiles(file)
  let service
  try { service=await query(socket,'status') }
  catch (error) { if (error.code!=='ENOENT') throw error }
  if (command==='doctor') {
    console.log(service?'Managed service running':'Managed service stopped')
    if (!service && port) {
      const probe=connect(port,'127.0.0.1')
      try {
        await once(probe,'connect')
        console.log('Port occupied by an unmanaged service. Stop it separately.')
      } catch {} finally { probe.destroy() }
    }
    if (items.length) await profilesRegistry(dir,items)
    console.log(items.length+' registrations validated')
    if (items.some(p=>p.codex)) {
      try {
        await import('./src/observer/transport.mjs')
        console.log('Observer dependency available')
      } catch { fail('Install the optional observer dependency first.') }
    }
    for (const row of service?.rows ?? []) console.log(row.id,statusLabel(row))
    return
  }
  let target
  if (command!=='list') {
    if (arg && arg!=='--print') target=items.find(p=>p.id===arg)
    else {
      const path=await checkout()
      target=items.find(p=>p.roots[0].path===path)
    }
    if (!target) fail('Checkout or alias not registered. Use register ALIAS while stopped.')
  }
  if (command==='open') {
    if (!service) fail('Managed service stopped. Run swarmwatch start first.')
    if (!service.rows.some(row=>row.id===target.id)) fail('Registration changed. Restart the service.')
    const url=service.url+'/#'+target.id
    console.log(url)
    if (!args.includes('--print')) {
      try { execFileSync(process.platform==='darwin'?'open':'xdg-open',[url],{stdio:'ignore',timeout:4000}) }
      catch { console.log('Open the link above in a browser.') }
    }
    return
  }
  if (!items.length) console.log('No registered projects')
  for (const {id} of target?[target]:items) {
    const row=service?.rows.find(r=>r.id===id)
    console.log(id,'· registered ·',row?statusLabel(row):'service stopped')
  }
}
main(process.argv.slice(2)).catch(error=>{
  console.error(error.notice ?? (error.code==='EADDRINUSE'?'Service or port busy. Stop the managed service before changing registrations.':
    'Command failed. Check the checkout, registration, permissions and service with doctor.'))
  process.exit(1)
})
