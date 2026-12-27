import EmbeddedPostgres from 'embedded-postgres'
import path from 'node:path'
import fs from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import request from 'supertest'
import assert from 'node:assert/strict'
const pw=randomUUID()
const pg=new EmbeddedPostgres({databaseDir:path.resolve('.dayflow','verify-'+pw),persistent:false,user:'postgres',password:pw,port:55443,authMethod:'scram-sha-256',initdbFlags:['--encoding=UTF8','--locale=C'],onLog:()=>{}})
await pg.initialise()
await pg.start()
Object.assign(process.env,{DATABASE_URL:'postgresql://postgres:'+pw+'@127.0.0.1:55443/postgres',JWT_SECRET:pw,ORG_ID:'local',NODE_ENV:'development',LOCAL_MAIL:'1',FRONTEND_ORIGIN:'http://localhost:5173',AUTO_MIGRATE:'false'})
try{
 const {rootPool}=await import('../db/db.js')
 await rootPool.query(fs.readFileSync('ops/schema.sql','utf8'))
 const {default:app}=await import('../app.js')
 async function call(route,body,auth,status=200){
  const r=request(app)[body?.method?'put':body?'post':'get']('/api/'+route)
  if(auth)r.set('Authorization','Bearer '+auth)
  const res=await r.send(body)
  assert.equal(res.status,status,route+' '+res.status+' '+res.body.message)
  return res.body
 }
 async function register(mode,company,code,admin){
  const email=randomUUID()+'@example.com',password=randomUUID()
  await call('enroll/'+(admin?'invite':'request'),{email,mode,company,code},admin)
  const file='.dayflow/mail/'+createHash('sha256').update(email).digest('hex')+'.txt'
  const token=fs.readFileSync(file,'utf8').split('#')[1]
  fs.unlinkSync(file)
  assert.equal((await call('enroll/inspect',{token})).company,company)
  const data={token,password,fullname:'Test User'}
  await call('enroll/complete',data,null,201)
  await call('enroll/complete',data,null,410)
  const login=await call('users/login',{email,password})
  const org=await call('enroll/company',null,login.token)
  assert.equal(org.name,company)
  assert.equal(!!org.code,mode==='create')
  return {...org,auth:login.token,email,password}
 }
 const a=await register('create','Alpha')
 const b=await register('join','Alpha',a.code)
 await call('enroll/invite',{email:'test@example.com'},b.auth,403)
 const employee=await register('invite','Alpha',null,a.auth)
 const c=await register('create','Beta')
 for(const [org,n] of [[a,3],[c,1]])assert.equal((await call('workspace/access',null,org.auth)).members.length,n)

 const peoplePath='workspace/people/'
 const date=new Date().toLocaleDateString('sv-SE')
 const overview=auth=>call(peoplePath+'overview?date='+date+'&month='+date.slice(0,7),null,auth)
 const setup={method:'PUT',name:'Alpha',departments:['Design'],titles:['Designer'],currency:'INR'}
 await call(peoplePath+'organization',setup,b.auth,403)
 await call(peoplePath+'organization',setup,a.auth)
 assert.equal((await overview(c.auth)).company.currency,null)
 await call(peoplePath+'member',{method:'PUT',id:3,department:'Design',title:'Designer',leave:12},a.auth)
 await call(peoplePath+'profile',{method:'PUT',fullname:'Jane Employee',phone:'123456789'},employee.auth)
 await call(peoplePath+'acknowledge',{method:'PUT'},employee.auth)
 await call(peoplePath+'clock',{date,action:'in'},employee.auth)
 await call(peoplePath+'clock',{date,action:'in'},employee.auth,409)
 const pdf=Buffer.from('%PDF-1.4 test')
 await request(app).post('/api/'+peoplePath+'documents').set('Authorization','Bearer '+a.auth).field({owner:'3',kind:'Payslip',period:date.slice(0,7),amount:'120'}).attach('pdf',pdf,'pay.pdf').expect(201)
 await request(app).post('/api/'+peoplePath+'documents').set('Authorization','Bearer '+employee.auth).attach('pdf',pdf,'form.pdf').expect(201)
 const mine=await overview(employee.auth)
 assert.equal(mine.members.length,1)
 assert.equal(Number(mine.members[0].leave_days),12)
 assert.equal(mine.documents.length,2)
 assert.equal((await overview(c.auth)).documents.length,0)
 await call('workspace/access/2',{method:'PUT',role:'Manager',manager:null},a.auth)
 await call('workspace/access/3',{method:'PUT',role:'Employee',manager:2},a.auth)
 const manager=(await call('users/login',{email:b.email,password:b.password})).token
 const team=await overview(manager)
 assert.equal(team.members.length,2)
 assert.ok(team.members.find(u=>u.id===3).arrival)
 assert.equal(team.members.find(u=>u.id===3).leave_days,null)
 assert.equal(team.documents.length,0)
 await call(peoplePath+'documents/1',null,manager,404)
 assert.equal((await call(peoplePath+'search?q=Jane',null,manager)).length,1)
 assert.equal((await call(peoplePath+'search?q=Jane',null,c.auth)).length,0)
 console.log('Onboarding, payroll, attendance, role and document tests passed')
 console.log('Registration and isolation tests passed')
 await rootPool.end()
}finally{await pg.stop()}
