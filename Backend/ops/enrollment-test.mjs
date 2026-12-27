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
  const r=request(app)[body?'post':'get']('/api/'+route)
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
  return {...org,auth:login.token}
 }
 const a=await register('create','Alpha')
 const b=await register('join','Alpha',a.code)
 await call('enroll/invite',{email:'test@example.com'},b.auth,403)
 await register('invite','Alpha',null,a.auth)
 const c=await register('create','Beta')
 for(const [org,n] of [[a,3],[c,1]])assert.equal((await call('workspace/access',null,org.auth)).members.length,n)
 console.log('Registration and isolation tests passed')
 await rootPool.end()
}finally{await pg.stop()}
