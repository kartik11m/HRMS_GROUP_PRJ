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
await db.close()
console.log('All five triggers, access, duplicate prevention, pause, deletion and briefing passed')
