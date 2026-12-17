import { test } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { once } from 'node:events'
import { createServer } from '../server.mjs'

async function start(t, sample) {
  const server = createServer({ sample, assets: { '/': 'shell' } })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  const origin = 'http://127.0.0.1:' + server.address().port
  function get(path, headers = {}, method = 'GET') {
    return new Promise((resolve, reject) => {
      request(origin, { path, headers, method }, async res => {
        let body = ''
        for await (const chunk of res) body += chunk
        resolve({ status: res.statusCode, headers: res.headers, body })
      }).on('error', reject).end()
    })
  }
  return { origin, get }
}

test('exact local reads only', async t => {
  const { origin, get } = await start(t, async () => ({}))
  const res = await get('/', { Origin: origin })
  assert.equal(res.body, 'shell')
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.match(res.headers['content-security-policy'], /frame-ancestors 'none'/)
  assert.equal(res.headers['access-control-allow-origin'], undefined)
  for (const headers of [{ Host: 'other' }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    assert.equal((await get('/api/alpha', headers)).status, 403)
  }
  for (const path of ['/api/alpha?x', '/api/gamma', '/api/../alpha', '/constructor', '/server.mjs']) {
    assert.equal((await get(path)).status, 404)
  }
  assert.equal((await get('/', {}, 'POST')).status, 405)
})

test('one shared sample, isolated and stable project records', async t => {
  let calls = 0
  const { get } = await start(t, async () => {
    calls++
    await new Promise(resolve => setTimeout(resolve, 30))
    return { cpu: 19 }
  })
  const [a,b] = await Promise.all(['/api/alpha','/api/beta'].map(path => get(path)))
  assert.equal(JSON.parse(a.body).project.id, 'alpha')
  assert.equal(JSON.parse(b.body).project.id, 'beta')
  assert.doesNotMatch(b.body, /A-12/)
  const again = JSON.parse((await get('/api/alpha')).body)
  assert.equal(again.host.cpu, 19)
  assert.deepEqual(again.project.tasks, JSON.parse(a.body).project.tasks)
  assert.equal(calls, 1)
})

test('a failed host reader cannot suppress project records or leak its error', async t => {
  const { get } = await start(t, async () => { throw Error('sentinel') })
  const { body } = await get('/api/alpha')
  assert.doesNotMatch(body, /sentinel/)
  assert.equal(JSON.parse(body).host, null)
  assert.equal(JSON.parse(body).project.id, 'alpha')
})

test('a stalled sample times out for both projects without spawning duplicates and recovers', { timeout: 1800 }, async t => {
  let finish, calls = 0
  const { get } = await start(t, () => {
    calls++
    return new Promise(resolve => { finish = resolve })
  })
  const a = JSON.parse((await get('/api/alpha')).body)
  const b = JSON.parse((await get('/api/beta')).body)
  assert.equal(a.host, null)
  assert.equal(b.project.id, 'beta')
  assert.equal(calls, 1)
  finish({ cpu: 17 })
  assert.equal(JSON.parse((await get('/api/beta')).body).host.cpu, 17)
})

test('the shipped shell and its assets use only local routes', async t => {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  const base = 'http://127.0.0.1:' + server.address().port
  const html = await (await fetch(base)).text()
  const links = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(match => match[1])
  assert.deepEqual([...new Set(links)], ['/icon.svg', '/style.css', '/app.js'])
  for (const link of links) {
    const response = await fetch(base + link)
    assert.equal(response.status, 200)
    assert.ok((await response.text()).length)
  }
})

test('registered routes allow local IDs only and require explicit inventory requests', async t => {
  let scans = 0
  const registry = {
    ids:['pilot'],
    async read(id) { return {project:{id,unavailable:true},canScan:true} },
    async scan() { scans++; return {rows:[]} }
  }
  const server = createServer({ registry, sample: async () => null })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  assert.deepEqual(await (await fetch(base+'projects')).json(), ['alpha','beta','pilot'])
  assert.equal((await (await fetch(base+'pilot')).json()).project.id,'pilot')
  assert.equal((await fetch(base+'pilot/inventory')).status,403)
  assert.equal(scans,0)
  const headers = {'X-SwarmWatch':'inventory'}
  for (const path of ['pilot/inventory?path=x','unknown/inventory','alpha/inventory']) {
    assert.equal((await fetch(base+path,{headers})).status,404)
  }
  assert.equal((await fetch(base+'pilot/inventory',{headers})).status,200)
  assert.equal(scans,1)
})

test('only registered IDs consult the observer and Alpha is always clearly synthetic', async t => {
  const reads = []
  const registry = {ids:['pilot'],read:async id=>({project:{id}})}
  const observer = {read(id){reads.push(id);return {state:'disconnected',rows:[]}}}
  const server = createServer({registry,observer,sample:async()=>null})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(() => {server.close();server.closeAllConnections()})
  const read = async id => (await fetch('http://127.0.0.1:'+server.address().port+'/api/'+id)).json()
  const demo=(await read('alpha')).observer
  assert.equal(demo.state,'demo')
  assert.deepEqual(demo.rows.map(row=>row.review),[null,{specialty:'security',round:1},{specialty:'architect',round:2}])
  assert.equal((await read('beta')).observer,undefined)
  assert.equal((await read('pilot')).observer.state,'disconnected')
  assert.deepEqual(reads,['pilot'])
})

test('monitoring starts off, accepts only explicit same-origin controls and clears on stop', async t => {
  const { monitoring } = await import('../src/supervise.mjs')
  let starts = 0, stops = 0
  const registry = {ids:['pilot','second'],scopes:[{id:'pilot',cwd:'/fixture'}],read:async id=>({project:{id}})}
  const observer = monitoring('/fixture/socket',registry.scopes,(_,scopes) => {
    assert.deepEqual(scopes,registry.scopes)
    starts++
    return {read:()=>({state:'live',rows:[]}),stop(){stops++}}
  })
  const server = createServer({registry,observer,sample:async()=>null})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  const origin = 'http://127.0.0.1:'+server.address().port
  const url = origin+'/api/pilot'
  const headers = {Origin:origin,'X-SwarmWatch':'observer'}
  const toggle = (action,h=headers) => fetch(url+'/observer/'+action,{method:'POST',headers:h})
  const status = async () => (await (await fetch(url)).json()).observer.state
  assert.equal(await status(),'off')
  assert.equal((await toggle('enable',{})).status,403)
  assert.equal((await toggle('enable',{Origin:origin})).status,403)
  assert.equal((await toggle('enable',{...headers,Origin:'null'})).status,403)
  assert.equal((await toggle('enable?extra')).status,405)
  assert.equal((await fetch(origin+'/api/second/observer/enable',{method:'POST',headers})).status,404)
  assert.equal(starts,0)
  assert.equal((await toggle('enable')).status,200)
  await toggle('enable')
  assert.equal(await status(),'live')
  assert.equal(starts,1)
  await toggle('disable')
  await toggle('disable')
  assert.equal(stops,1)
  assert.equal(await status(),'off')
})
