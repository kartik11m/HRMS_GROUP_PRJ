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
const {default:exits}=await import('../routes/exits.js')
const schema=readFileSync('ops/schema.sql','utf8')
await db.exec(schema)
await db.exec(schema.split('-- Workspace onboarding')[1])
await db.exec(`CREATE TABLE public.workspaces(workspace text,name text);
 INSERT INTO workspaces VALUES('public','Test company');
 CREATE TABLE member_directory(email text,workspace text);
 INSERT INTO users(fullname,email,password,role) VALUES ('A','a','x','Admin'),('B','b','x','Employee'),('C','c','x','Employee');
 INSERT INTO tasks(title,assigned_to) VALUES('Finish',2)`)
const app=express()
app.use(express.json(),(req,res,next)=>{const id=Number(req.headers.actor);req.user={id,role:id===1?'Admin':'Employee'};next()},exits)
const get=async id=>(await test(app).get('/').set('actor',String(id)).expect(200)).body
const day=(await get(1)).today
let revision=1
async function act(id,action,body={},status=200){
 const r=await test(app).post('/').set('actor',String(id)).send({id:1,action,revision,...body})
 assert.equal(r.status,status,JSON.stringify(r.body))
 if(status===200&&action!=='Submit')revision++
}
await act(1,'Submit',{kind:'Resignation',day,reason:''},409)
await act(2,'Submit',{kind:'Account deletion',day,reason:''})
await act(2,'Submit',{kind:'Resignation',day,reason:''},409)
assert.equal((await get(3)).rows.length,0)
await act(2,'Approve',{},403)
await act(1,'Approve',{decision:'',day})
await act(1,'Close',{},409)
await act(1,'Handover',{assets:'Returned',handover:'Transferred',next:3})
await act(1,'Settle',{pay:'10.10',extra:'2',deductions:'1',reference:'Paid'})
assert.equal((await get(2)).rows[0].settlement.net,1110)
await act(1,'Issue letters',{},400)
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
await db.query("insert into workspace_brand(palette,logo,tagline) values('Ocean',$1,'Test')",[png])
await act(1,'Issue letters',{title:'Director',authorized:'yes',signature:png})
await act(1,'Close',{},409)
await test(app).get('/1/experience').set('actor','3').expect(404)
const pdf=await test(app).get('/1/experience').set('actor','2').expect(200)
assert.equal(pdf.body.subarray(0,5).toString(),'%PDF-')
Object.assign(process.env,{BREVO_API_KEY:'fixture',SMTP_FROM:'hr@example.invalid',JWT_SECRET:'fixture',MAIL_DISABLED:'false'})
let mail,offline=false
global.fetch=async(url,o)=>{
 assert.equal(url,'https://api.brevo.com/v3/smtp/email')
 if(offline)throw Error('offline')
 mail=JSON.parse(o.body)
 return {ok:true,json:async()=>({messageId:'fixture'})}
}
const deliver=(actor,action,body={},status=200)=>test(app).post('/delivery').set('actor',String(actor)).send({id:1,action,...body}).expect(status)
await deliver(1,'Send',{},409)
await deliver(2,'Code',{email:'personal@example.invalid'})
assert.equal(mail.attachment,undefined)
await deliver(2,'Verify',{code:'000000'},409)
await deliver(2,'Verify',{code:mail.textContent.match(/[0-9]{6}/)[0]})
await deliver(2,'Send',{},409)
offline=true
await deliver(1,'Send',{},409)
await act(1,'Close',{},409)
offline=false
await deliver(1,'Send')
assert.equal(mail.to[0].email,'personal@example.invalid')
assert.equal(mail.attachment.length,2)
assert.equal(mail.attachment[0].content,pdf.body.toString('base64'))
await act(1,'Close',{},409)
await deliver(2,'Receipt',{code:mail.textContent.match(/[0-9]{6}/)[0]})
assert.equal((await get(2)).rows[0].letters.name,'B')
await act(1,'Close')
assert.equal((await db.query('select assigned_to from tasks')).rows[0].assigned_to,3)
assert.equal((await db.query('select status from users where id=2')).rows[0].status,'RESIGNED')
await assert.rejects(db.query("update users set status='ACTIVE' where id=2"),/Closed employment/)
await assert.rejects(db.query("update users set role='Employee' where id=1"),/administrator/)
await assert.rejects(db.query("update users set status='INACTIVE' where id=1"),/administrator/)
revision=1
await act(3,'Submit',{kind:'Resignation',day,reason:'Personal'})
await act(3,'Withdraw',{id:(await get(3)).rows[0].id})
revision=1
await act(3,'Submit',{kind:'Resignation',day,reason:''})
await act(1,'Reject',{id:(await get(3)).rows[0].id,decision:''},400)
await act(1,'Reject',{id:(await get(3)).rows[0].id,decision:'Review proposed date'})
assert.deepEqual((await get(3)).rows.map(r=>r.state),['Rejected','Withdrawn'])
await db.close()
console.log('Exit lifecycle and administrator safeguards passed')
