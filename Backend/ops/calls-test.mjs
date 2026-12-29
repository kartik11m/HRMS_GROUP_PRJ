import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import express from 'express'
import test from 'supertest'
import jwt from 'jsonwebtoken'
const {PGlite}=createRequire(import.meta.url)(process.env.PGLITE_PATH||'@electric-sql/pglite')
const db=new PGlite()
Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'postgres://localhost/isolated',ORG_ID:'fixture',JWT_SECRET:'fixture-only',BREVO_API_KEY:'fixture',FRONTEND_ORIGIN:'https://example.invalid'})
const {rootPool}=await import('../db/db.js')
const {routeTenant}=await import('../db/tenant.js')
const {default:calls,attachCalls}=await import('../routes/calls.js')
const {authenticate}=await import('../middleware/auth.middleware.js')
const {deliver}=await import('../routes/reminders.js')
const query=async(sql,args)=>{
 try{const r=await db.query(sql,args);return {...r,rowCount:r.affectedRows||r.rows.length}}
 catch(e){console.error(e.message);throw e}
}
rootPool.query=query
rootPool.connect=async()=>({query,release(){}})
const schema=readFileSync('ops/schema.sql','utf8')
const room='org_'+('a'.repeat(24))
await db.exec("CREATE TABLE workspaces(workspace text,name text); INSERT INTO workspaces VALUES('public','First'),('"+room+"','Second'); CREATE SCHEMA "+room+"; CREATE TABLE enrollments(digest text,email text,workspace text,company text,expires timestamptz,invite boolean);CREATE VIEW saas_overview AS SELECT workspace,1 seats,10 seat_limit FROM workspaces;")
for(const name of ['public',room]){
 await db.exec('SET search_path TO '+name+';'+schema+';'+schema.split('-- Workspace onboarding')[1])
 await db.exec("INSERT INTO users(fullname,email,password,role) VALUES('Admin','admin@example.org','x','Admin'),('Employee','member@example.org','x','Employee')")
}
await db.exec('SET search_path TO public')

const app=express()
app.use(routeTenant,express.json())
app.use('/api/workspace/calls',authenticate,calls)

const client=test(app)
const auth=(id=1,tenant=room)=>({Authorization:'Bearer '+jwt.sign({id,tenant},process.env.JWT_SECRET,{audience:'fixture'})})
import {createServer} from 'node:http'
import {Server} from 'socket.io'
import {resolve} from 'node:path'
const endpoint='/api/workspace/calls'
const form={title:'Video check',duration:30,people:[2]}
await client.post(endpoint).set(auth()).send({...form,people:[4]}).expect(400)
await client.post(endpoint).set(auth()).send(form).expect(201)
assert.equal((await client.get(endpoint).set(auth(2,'public'))).body.length,0)
const {body:call}=await client.post(endpoint).set(auth(1,'public')).send(form).expect(201)
await client.delete(endpoint+'/'+call.id).set(auth(2,'public')).expect(403)
assert.equal((await query('SELECT owner FROM inbox_items')).rows[0].owner,2)
await db.exec('CREATE TABLE public.saas_subscriptions(workspace text,tier text,ends timestamptz)')
const scheduled=await client.post(endpoint).set(auth(2,'public')).send({...form,people:[1],start:new Date(Date.now()+300000)}).expect(201)
await deliver()
await deliver()
assert.equal((await query("SELECT count(*)::int n FROM inbox_items WHERE unique_key LIKE 'video:%'")).rows[0].n,2)
await client.delete(endpoint+'/'+scheduled.body.id).set(auth(2,'public')).expect(200)
console.log('Meeting API and access checks passed')
if(process.env.CHROME_PATH){
 const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright-core')
 app.get('/api/workspace/me',authenticate,(req,res)=>res.json(req.user))
 app.use('/api',(req,res)=>res.json({}))
 app.use(express.static('../Hr/dist'))
 app.get('/meetings',(req,res)=>res.sendFile(resolve('../Hr/dist/index.html')))
 const server=createServer(app),io=new Server(server)
 io.use((socket,next)=>{const {id,tenant}=jwt.verify(socket.handshake.auth.token,process.env.JWT_SECRET);socket.data={org:tenant,userId:id};next()})
 io.on('connection',attachCalls)
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
 try{
  const pages=[]
  for(const id of [1,2]){
   const page=await browser.newPage({viewport:{width:id===1?1360:390,height:850}})
   page.setDefaultTimeout(20000)
   page.on('pageerror',e=>console.error(e.message))
   await page.addInitScript(token=>localStorage.setItem('token',token),auth(id,'public').Authorization.slice(7))
   await page.goto('http://127.0.0.1:'+server.address().port+'/meetings?join='+call.id)
   await page.getByText('Join now',{exact:true}).click()
   await page.getByText('Leave',{exact:true}).waitFor()
   pages.push(page)
  }
  for(const p of pages){
   await p.getByText('Camera on',{exact:true}).click()
   await p.getByText('Unmute',{exact:true}).click()
  }
  for(const p of pages){
   await p.waitForFunction(()=>{const v=document.querySelectorAll('.vc-tile video')[1];return v?.videoWidth>0&&v.currentTime>0&&v.srcObject.getAudioTracks()[0]?.readyState==='live'})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),p.viewportSize().width);console.log('Remote media playing at width',p.viewportSize().width)
  }
  await pages[0].getByText('Share screen',{exact:true}).click()
  await pages[1].waitForFunction(()=>document.querySelector('.vc-share video')?.videoWidth>0)
  await pages[0].getByText('Stop sharing',{exact:true}).click()
  console.log('Screen sharing passed')
  await pages[0].getByText('Mute',{exact:true}).click()
  await pages[1].waitForFunction(()=>!document.querySelector('.vc-share') && document.querySelectorAll('.vc-tile video')[1]?.videoWidth>0)
  await pages[0].getByText('Camera off',{exact:true}).click()
  await pages[1].waitForFunction(()=>document.querySelectorAll('.vc-tile video')[1].style.opacity==='0')
  await client.delete(endpoint+'/'+call.id).set(auth(1,'public')).expect(200)
  await pages[1].getByText('Meeting ended.',{exact:true}).waitFor()
  console.log('Camera, mute and host end checks passed')
 }finally{await browser.close();io.close();server.close()}
}
await db.close()
