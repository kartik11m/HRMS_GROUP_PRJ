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
const {default:events}=await import('../routes/event.routes.js')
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
app.use('/events',events)

const client=test(app)
const auth=(id=1,tenant=room)=>({Authorization:'Bearer '+jwt.sign({id,tenant},process.env.JWT_SECRET,{audience:'fixture'})})
const details={title:'Workshop',event_type:'Training',event_date:'2099-11-10',start_time:'10:00',end_time:'11:00',event_zone:'Asia/Kolkata',max_attendees:1}
const list=async(tenant=room)=>(await client.get('/events').set(auth(2,tenant)).expect(200)).body
await client.post('/events').set(auth(2)).send(details).expect(403)
await client.post('/events').set(auth()).send(details).expect(201)
assert.equal((await list('public')).length,0)
assert.equal((await list())[0].created_by,1)
assert.equal((await list())[0].starts,'2099-11-10T04:30:00.000Z')
const join=async id=>(await client.post('/events/1/register').set(auth(id)).send({}).expect(200)).body.response
assert.equal(await join(1),'Confirmed')
assert.equal(await join(1),'Confirmed')
assert.equal(await join(2),'Waitlisted')
await client.get('/events/1/attendees').set(auth(2)).expect(403)
await client.delete('/events/1/attendees/1').set(auth(2)).expect(403)
await client.delete('/events/1/attendees/1').set(auth()).expect(200)
assert.equal((await list())[0].response,'Confirmed')
await client.put('/events/1').set(auth(2)).send(details).expect(403)
await client.put('/events/1').set(auth()).send({...details,title:'Rescheduled'}).expect(200)
await client.delete('/events/1').set(auth()).expect(200)
await client.post('/events/1/register').set(auth(2)).expect(409)
assert.equal((await list())[0].status,'Cancelled')
await db.exec('CREATE TABLE public.saas_subscriptions(workspace text,tier text,ends timestamptz)')
await db.exec("INSERT INTO events(title,event_date,start_time,end_time,event_zone) SELECT 'Reminder',t::date,t::time,(t+interval '5 minutes')::time,'UTC' FROM (SELECT (now() AT TIME ZONE 'UTC')+interval '15 minutes' t) x; INSERT INTO event_attendees(event_id,user_id,rsvp_status) VALUES(1,2,'Confirmed')")
await deliver()
await deliver()
assert.equal((await query("SELECT * FROM inbox_items WHERE unique_key LIKE 'event:%' AND owner=2")).rows.length,1)
console.log('Verified organizers, tenant boundaries, time zones, RSVP limits, waitlist promotions, cancellations and reminder query')
await db.close()
