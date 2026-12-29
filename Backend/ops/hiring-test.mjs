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
const {default:hiring}=await import('../routes/hiring.js')
const {default:enroll}=await import('../routes/enrollment.js')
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
const mail=[]
globalThis.fetch=async(url,options)=>{mail.push(JSON.parse(options.body));return {ok:true,json:async()=>({})}}
const app=express()
app.use(routeTenant,express.json())
app.use('/enroll',enroll)
app.use(hiring)
const client=test(app)
const auth=(id=1,tenant=room)=>({Authorization:'Bearer '+jwt.sign({id,tenant},process.env.JWT_SECRET,{audience:'fixture'})})
const get=async(id=1,tenant)=> (await client.get('/hiring').set(auth(id,tenant)).expect(200)).body
const {org}=await get(),base='/careers/'+org.slug
const first='/careers/'+(await get(1,'public')).org.slug
const job={title:'Engineer',location:'Remote',description:'Build',visibility:'Public'}
await client.post('/hiring/jobs').set(auth(2)).send(job).expect(403)
await client.post('/hiring/jobs').set(auth()).send(job).expect(200)
await client.post('/hiring/jobs').set(auth()).send({...job,visibility:'Internal'}).expect(200)
assert.equal((await client.get(base)).body.jobs.length,1)
assert.equal((await client.get(first)).body.jobs.length,0)
await client.post('/hiring/apply/2').set(auth(2)).field('letter','Hello').expect(201)
const ref=(await get(2)).jobs.find(j=>j.id===1).referral
const apply=(id=1,content='%PDF-1.4 example %%EOF')=>client.post(base+'/apply/'+id).field('name','Applicant').field('email','applicant@example.org').field('referral',ref).attach('resume',Buffer.from(content),'cv.pdf')
await apply(1,'invalid').expect(400)
await apply().expect(201)
await apply().expect(409)
const token=mail.at(-1).textContent.split('#')[1]
const a=(await get()).people[0]
assert.equal(a.hiring.source,'Referral')
assert.equal((await get(2)).people.length,1)
await client.get('/hiring/resume/'+a.id).set(auth(2)).expect(403)
await client.get('/hiring/resume/'+a.id).set(auth()).expect(200)
await client.get('/hiring/resume/'+a.id).set(auth(1,'public')).expect(404)
await client.post(first+'/status').send({token}).expect(403)
const change=(stage,previous,fields={})=>client.patch('/hiring/candidates/'+a.id).set(auth()).send({stage,previous,...fields})
await client.put('/hiring/notes/'+a.id).set(auth()).send({notes:'Private note'}).expect(200)
assert.equal(JSON.stringify((await client.post(base+'/status').send({token})).body).includes('Private note'),false)
await change('REVIEW','APPLIED').expect(200)
await change('INTERVIEW','REVIEW',{interviewer:'HR',location:'Office',date:'2099-02-01T12:00:00Z'}).expect(200)
assert.equal((await client.post(base+'/status').send({token})).body.meeting.location,'Office')
await change('OFFER','INTERVIEW',{salary:'1000',start:'2099-04-01',terms:'Example'}).expect(200)
await change('HIRED','OFFER').expect(400)
await client.post(base+'/status').send({token,choice:'ACCEPTED'}).expect(200)
await client.post(base+'/status').send({token,choice:'DECLINED'}).expect(409)
await change('HIRED','ACCEPTED').expect(200)
await client.post('/enroll/invite').set(auth()).send({email:a.email}).expect(200)
assert.match(mail.at(-1).textContent,/Signup#/)
await client.patch('/hiring/jobs/1').set(auth()).send({visibility:'Closed'}).expect(200)
await client.post('/jobs/1/apply').set(auth(2)).field('letter','Hi').expect(404)
assert.equal((await client.get(base)).body.jobs.length,0)
console.log('Recruitment integration passed, including isolated companies and invitation email')
await db.close()
