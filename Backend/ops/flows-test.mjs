import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import express from 'express'
import test from 'supertest'
const {PGlite}=createRequire(import.meta.url)(process.env.PGLITE_PATH||'@electric-sql/pglite')
const db=new PGlite()
process.env.DATABASE_URL='postgres://localhost/isolated'
const {rootPool}=await import('../db/db.js')
rootPool.query=(...args)=>db.query(...args)
rootPool.connect=async()=>({query:rootPool.query,release(){}})
const {default:flows,automate}=await import('../routes/flows.js')
const {briefing}=await import('../routes/briefing.js')
const schema=readFileSync('ops/schema.sql','utf8')
await db.exec(schema)
await db.exec(readFileSync('ops/alerts.sql','utf8'))
await db.exec(schema.split('-- Workspace onboarding')[1])
await db.exec("INSERT INTO users(fullname,email,password,role) VALUES ('Admin','a','x','Admin'),('Manager','b','x','Manager')")
const app=express()
app.use(express.json(),(req,res,next)=>{req.user={id:1,role:req.headers.actor||'Admin'};next()},flows)
await test(app).get('/').set('actor','Employee').expect(403)
await test(app).post('/').set('actor','Manager').send({}).expect(403)
const create=(event,action,target,days=0)=>test(app).post('/').send({event,action,target,days,due:2,label:'Prepare for {name}',department:''})
await create('deadline','task','admin').expect(400)
await create('join','task','member').expect(200)
await create('probation','review','admin',90).expect(200)
await create('leave','notify','manager').expect(200)
await create('deadline','notify','member',3).expect(200)
await create('exit','task','admin').expect(200)
await db.exec(`INSERT INTO users(fullname,email,password,manager_id,date_of_joining) VALUES('Employee','c','x',2,current_date-85);
 INSERT INTO hr_requests(owner,kind,starts,ends,days,reason) VALUES(3,'Paid',current_date,current_date+3,4,'Test');
 UPDATE hr_requests SET status='Approved';
 INSERT INTO staff_exits(member,kind,last_day,reason) VALUES(3,'Resignation',current_date+20,'Test');
 UPDATE staff_exits SET state='Approved'`)
assert.equal(await automate(),4)
assert.equal(await automate(),2)
assert.equal(await automate(),0)
const rows=async sql=>(await db.query(sql)).rows
assert.equal((await rows('SELECT * FROM tasks')).length,2)
assert.equal((await rows('SELECT * FROM hr_reviews')).length,1)
assert.equal((await rows("SELECT * FROM inbox_items WHERE owner=2 AND title LIKE 'Prepare%'")).length,1)
const tasks=await rows('SELECT id,title,assigned_to,due_date::text FROM tasks')
const day=(await rows('SELECT current_date::text AS day'))[0].day
const team=[{id:3,fullname:'Employee',pending:1}]
assert.equal((await briefing(2,'Manager',day,tasks,team)).warnings[0].clash,1)
assert.equal((await briefing(3,'Employee',day,tasks,[])).priorities[0].reason,'Due during leave')
assert.equal((await briefing(1,'Employee',day,tasks,[])).coverage.length,0)
await db.exec("INSERT INTO tasks(title,assigned_to,due_date,status) SELECT CASE WHEN n<10 THEN 'Prepare for meeting' ELSE 'Answer calls' END,3,current_date+CASE WHEN n<10 THEN -1 ELSE 1 END,'completed' FROM generate_series(1,18)n")
assert.equal((await briefing(3,'Employee',day,tasks,[])).model,true)
await test(app).post('/').send({id:1,event:'join',action:'task',target:'member',label:'Welcome',department:'',days:0,due:2}).expect(200)
assert.equal(await automate(),0)
await test(app).put('/1').send({enabled:false}).expect(200)
await db.exec("INSERT INTO users(fullname,email,password) VALUES('Next','d','x')")
assert.equal(await automate(),0)
await test(app).delete('/1').expect(200)
delete process.env.GROQ_API_KEY
Object.assign(process.env,{BREVO_API_KEY:'fixture',SMTP_FROM:'hr@example.invalid',MAIL_DISABLED:'false',OPENAI_API_KEY:'test'})
let calls=0,fail=true
global.fetch=async(url,o)=>{
 if(url.includes('openai.com')){
  assert.ok(!o.body.includes('Prepare for Employee'))
  return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({summary:'Plan ready',items:[{title:'Contact partner',date:day}]})}}]})}
 }
 assert.equal(url,'https://api.brevo.com/v3/smtp/email')
 calls++
 if(fail)throw Error('test offline')
 return {ok:true,json:async()=>({messageId:'fixture'})}
}
await db.exec("UPDATE users SET email='person@example.invalid',department='Product' WHERE id=3")
const step={action:'notify',label:'Hi {name}',target:'member',due:7}
const rule={event:'daily',department:'Product',days:0,config:{events:['daily','join'],role:'Employee',minimum:1,time:'00:00',zone:'UTC',steps:[step,{...step,action:'email'},{...step,action:'task'}]}}
await test(app).post('/').send(rule).expect(200)
assert.equal(await automate(),1)
assert.equal(calls,1)
await db.exec('UPDATE workflow_mail SET available=now()')
fail=false
assert.equal(await automate(),0)
assert.equal(calls,2)
assert.equal((await rows('SELECT * FROM workflow_mail WHERE sent IS NOT NULL')).length,1)
const logs=(await test(app).get('/').expect(200)).body.history
assert.equal(logs[0].sent,1)
assert.equal((await rows("SELECT * FROM tasks WHERE title='Hi Employee'")).length,1)
const ai=express()
ai.use(express.json(),(req,res,next)=>{req.user={id:2};next()},(await import('../routes/intelligence.js')).default)
assert.deepEqual((await test(ai).get('/').expect(200)).body.team,[])
const ask=(mode,text,cloud=false)=>test(ai).post('/').send({mode,day,text,cloud,provider:'OpenAI'}).expect(200)
assert.equal((await ask('notes','Decision: release. Alex will send slides tomorrow.')).body.items.length,1)
assert.equal((await ask('task','Remind me to send slides tomorrow')).body.items[0].title,'send slides tomorrow')
assert.equal((await ask('morning','',true)).body.source,'OpenAI')
assert.equal((await ask('evening','')).body.source,'Local')
console.log('AI, schedules, multiple steps, filters, retry and mail logs passed')
process.env.GROQ_API_KEY='test-groq'
assert.equal((await test(ai).get('/')).body.provider,'Groq')
await test(ai).post('/').send({mode:'morning',day,cloud:true,provider:'OpenAI'}).expect(409)
global.fetch=async(url,o)=>{
 assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
 assert.equal(o.headers.Authorization,'Bearer test-groq')
 assert.equal(JSON.parse(o.body).model,'qwen/qwen3.8-27b')
 return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({summary:'Ready',items:[]})}}]})}
}
assert.equal((await test(ai).post('/').send({mode:'morning',day,cloud:true,provider:'Groq'}).expect(200)).body.source,'Groq')
console.log('Groq routing and consent passed')
await db.close()
console.log('All five triggers, access, duplicate prevention, pause, deletion and briefing passed')
