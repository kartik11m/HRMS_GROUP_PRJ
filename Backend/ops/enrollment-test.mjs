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
 const emp=(await call('users/login',{email:employee.email,password:employee.password})).token
 const period='2024-04'
 const getHR=(auth=a.auth)=>call('workspace/hr?period='+period,null,auth)
 const act=(auth,body,status)=>call('workspace/hr',body,auth,status)
 await call(peoplePath+'clock',{date,action:'out'},emp)
 const leave={action:'request',kind:'Paid',first:'2024-04-01',last:'2024-04-02',reason:'Family'}
 await act(emp,leave)
 await act(emp,leave,409)
 const approve={action:'decide',id:1,status:'Approved'}
 await act(emp,approve,403)
 await act(manager,approve)
 await act(manager,approve,409)
 assert.equal(Number((await getHR(emp)).members[0].balance),10)
 await act(emp,{...leave,kind:'Unpaid',first:'2024-04-03',last:'2024-04-03'})
 await act(a.auth,{...approve,id:2})
 await act(emp,{...leave,kind:'Correction',first:'2024-04-05',last:'2024-04-05',arrival:'2024-04-05T08:00Z',departure:'2024-04-05T16:00Z'})
 await act(manager,{...approve,id:3})
 assert.equal((await getHR(manager)).shifts.length,1)
 const rate={action:'rate',owner:3,effective:period,salary:'22000',allowance:'500',deduction:'100'}
 await act(manager,rate,403)
 await act(a.auth,rate)
 const [preview]=(await getHR()).payroll
 assert.equal(preview.net,21400)
 const issue={action:'issue',period,owner:3,version:preview.version}
 await act(a.auth,{...issue,version:'stale'},409)
 await act(a.auth,issue)
 await act(a.auth,issue,409)
 assert.equal((await getHR(manager)).slips.length,0)
 const issued=(await getHR(emp)).slips
 assert.equal(issued.length,1)
 assert.equal((await getHR()).payroll.length,0)
 const downloaded=await request(app).get('/api/'+peoplePath+'documents/'+issued[0].id).set('Authorization','Bearer '+emp).expect(200)
 assert.equal(downloaded.body.subarray(0,5).toString(),'%PDF-')
 await call(peoplePath+'documents/'+issued[0].id,null,manager,404)
 await act(emp,{...leave,first:'2024-04-10',last:'2024-04-10'},409)
 await act(manager,{action:'goals',owner:3,cycle:'Annual',goals:'Ship release'})
 await act(emp,{action:'reflect',id:1,progress:95,reflection:'Delivered'})
 await act(manager,{action:'publish',id:1,rating:5,feedback:'Great progress'})
 await act(emp,{action:'ack',id:1})
 assert.ok((await getHR(emp)).reviews[0].acknowledged)
 assert.equal((await getHR(c.auth)).reviews.length,0)
 await act(emp,{...leave,first:'2024-05-01',last:'2024-05-01'})
 await act(manager,{...approve,id:4})
 const undo={...approve,id:4,status:'Reversed'}
 await act(emp,undo,403)
 await act(manager,undo)
 await act(manager,undo,409)
 assert.equal(Number((await getHR(emp)).members[0].balance),10)
 await act(manager,{...undo,id:1},409)
 console.log('HR workflow tests passed')
 console.log('Onboarding, payroll, attendance, role and document tests passed')
 console.log('Registration and isolation tests passed')
 await rootPool.end()
}finally{await pg.stop()}
