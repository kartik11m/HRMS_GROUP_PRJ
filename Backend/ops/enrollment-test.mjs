import EmbeddedPostgres from 'embedded-postgres'
import path from 'node:path'
import fs from 'node:fs'
import {createHmac,createHash,randomUUID} from 'node:crypto'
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
 const hub='workspace/connect'
 const connect=(auth,action,body={},status)=>call(hub,{action,...body},auth,status)
 const inbox=async auth=>(await call(hub+'/inbox',null,auth)).items
 const {scoped}=await import('../db/tenant.js')
 const {deliver}=await import('../routes/reminders.js')
 const {rows:[alpha]}=await rootPool.query("SELECT workspace FROM public.workspaces WHERE name='Alpha'")
 const {default:pool}=await import('../db/db.js')
 await connect(emp,'announce',{title:'Blocked',body:'test'},403)
 await connect(a.auth,'announce',{title:'Welcome',body:'Team update',pinned:true})
 assert.equal((await inbox(c.auth)).length,0)
 const notice=(await inbox(emp)).find(n=>n.category==='Company')
 assert.ok((await inbox(emp)).some(n=>n.category==='Payroll'))
 await connect(manager,'read',{id:notice.id},403)
 await connect(emp,'archive',{id:notice.id})
 await connect(emp,'restore',{id:notice.id})
 await connect(emp,'preferences',{zone:'UTC',muted:true})
 await connect(emp,'remind',{title:'Test',due:new Date(Date.now()+60000)})
 await scoped(alpha.workspace,async()=>{
  await pool.query("UPDATE personal_reminders SET due=now()-interval '1 minute'")
  await pool.query("INSERT INTO tasks(title,assigned_to,due_date) VALUES('Ship',3,current_date)")
  await pool.query("INSERT INTO messages(sender_id,receiver_id,message) VALUES(1,3,'Hello')")
  await deliver()
  assert.equal(await deliver(),0)
 })
 assert.equal((await inbox(emp)).filter(n=>n.category==='Reminders').length,2)
 const {room}=await connect(manager,'create',{name:'Design',members:[3]})
 await connect(a.auth,'post',{room,body:'no'},403)
 await connect(emp,'post',{room,body:'First'})
 const {posts}=await call(hub+'/groups?room='+room,null,manager)
 const postId=posts[0].id
 await connect(manager,'post',{room,reply:postId,body:'Thanks'})
 await connect(manager,'edit',{room,id:postId,body:'no'},403)
 await connect(manager,'react',{room,id:postId,reaction:'Love'})
 await connect(emp,'edit',{room,id:postId,body:'Updated'})
 const history=await call(hub+'/groups?room='+room,null,emp)
 assert.equal(history.posts[0].reactions.length,1)
 assert.equal(history.posts[1].quoted,'Updated')
 await call(hub+'/groups?room='+room,null,c.auth,403)
 await connect(emp,'readAll')
 assert.equal((await call(hub+'/badge',null,emp)).count,0)
 const studio='workspace/studio/'
 const look={method:'PUT',name:'Alpha',palette:'Ocean',logo:'',tagline:'Better together',answers:[{question:'Where is the library?',answer:'Level four.'}]}
 await call(studio+'brand',look,manager,403)
 await call(studio+'brand',{...look,logo:'invalid'},a.auth,400)
 await call(studio+'brand',look,a.auth)
 assert.equal((await call(studio+'brand',null,emp)).palette,'Ocean')
 assert.equal((await call(studio+'brand',null,c.auth)).palette,'Violet')
 const report=studio+'insights?period=2024-04'
 await call(report,null,emp,403)
 const summary=await call(report,null,a.auth)
 assert.equal(summary.totals.members,3)
 assert.equal(summary.trend.length,6)
 assert.equal(summary.trend.at(-1).hours,8)
 assert.equal(summary.trend.at(-1).leave,3)
 assert.equal(Number(summary.pay[0].net),21400)
 assert.equal((await call(report+'&dept=Design',null,a.auth)).totals.members,1)
 const direct=await call(report,null,manager)
 assert.equal(direct.totals.members,1)
 assert.equal(direct.pay,undefined)
 assert.equal((await call(report,null,c.auth)).trend.at(-1).hours,0)
 const ask=async(question,auth=emp)=>call(studio+'ask',{question,date},auth)
 for(const [q,expected] of [['How much paid leave do I have left?','Leave'],['Where is the library?','Company FAQ'],['What tasks are due?','My assignments'],['My attendance','Attendance'],['What is my latest payslip?','Payroll'],['Who is my manager?','Reporting line'],['What is the weather in Rome?','Help'],['My review progress','Reviews'],['What meetings do I have?','Schedule'],['Team size','Your workspace'],['Unread notifications','Inbox']]){
  const response=await ask(q)
  assert.ok(response.source.startsWith(expected),q+' returned '+response.source)
 }
 assert.equal((await ask('Team size',manager)).source,'Workforce insights')
 assert.equal((await ask('Where is the library?',c.auth)).source,'Help')
 assert.match((await ask('leave balance')).message,/10 paid/)
 await call('lms/courses',{title:'Test'},emp,403)
 await call('lms/skills/3',null,manager,403)
 await call('admin/users/3/points',null,manager,403)
 const directory=await call('users/3',null,manager)
 assert.equal(directory.user.phone,undefined)
 assert.equal(directory.user.password,undefined)
 await request(app).post('/api/users/upload-profile').expect(401)
 await request(app).get('/api/'+studio+'brand').expect(401)
 await request(app).get('/health/ready').expect('X-Frame-Options','SAMEORIGIN').expect(200)
 console.log('Assistant, branding, HR analytics, permissions and headers passed')
 const plans='workspace/subscriptions'
 const loginOwner=async()=> (await call('users/login',{email:'owner@example.com',password:a.password})).token
 await rootPool.query("INSERT INTO public.users(fullname,email,password,role,status) SELECT 'Owner','owner@example.com',password,'Admin','ACTIVE' FROM "+alpha.workspace+".users WHERE id=1")
 const ownerToken=await loginOwner()
 await call(plans+'/challenge',{},ownerToken,403)
 await rootPool.query("INSERT INTO public.saas_owners(owner,email) SELECT id,email FROM public.users WHERE email='owner@example.com'")
 assert.equal((await call('workspace/me',null,ownerToken)).platformEligible,true)
 assert.equal((await call('workspace/me',null,a.auth)).platformEligible,false)
 await call(plans,null,emp,403)
 await call(plans+'/platform',null,a.auth,403)
 await call(plans+'/platform',null,ownerToken,403)
 await call(plans+'/challenge',{},ownerToken)
 const codeFile='.dayflow/mail/platform-1.txt'
 const unlockCode=fs.readFileSync(codeFile,'utf8')
 fs.unlinkSync(codeFile)
 await call(plans+'/verify',{code:'bad'},ownerToken,403)
 const unlock=await call(plans+'/verify',{code:unlockCode},ownerToken)
 await call(plans+'/verify',{code:unlockCode},ownerToken,403)
 async function platform(body,status=200,token=ownerToken,route='platform'){
  const r=await request(app)[body?'post':'get']('/api/'+plans+'/'+route).set('Authorization','Bearer '+token).set('X-Platform-Ticket',unlock.ticket).send(body)
  assert.equal(r.status,status,route+' '+r.status+' '+r.body.message)
  return r.body
 }
 await platform(null,403,a.auth)
 const subscription=async token=>(await call(plans,null,token)).subscription
 assert.equal((await subscription(a.auth)).seats,3)
 await call(plans+'/manage',{action:'request',tier:'Team',revision:0,workspace:'public'},a.auth)
 assert.equal((await subscription(ownerToken)).requested,null)
 const dashboard=await platform()
 assert.equal(dashboard.companies.length,3)
 assert.equal(dashboard.service.discrepancies,0)
 assert.equal(dashboard.companies.find(o=>o.workspace===alpha.workspace).requested,'Team')
 const contract={workspace:alpha.workspace,action:'assign',tier:'Custom',capacity:3,price:'500',end:'2099-12-31',revision:1,note:'Synthetic term'}
 await platform({...contract,capacity:2},409)
 await platform(contract)
 await platform(contract,409)
 assert.equal((await subscription(a.auth)).seat_limit,3)
 await call('enroll/invite',{email:'full@example.com'},a.auth,409)
 await assert.rejects(scoped(alpha.workspace,()=>pool.query("INSERT INTO users(fullname,email,password) VALUES('Fourth','full@example.com','unused')")),{code:'P5001'})
 await call(plans+'/manage',{action:'cancel',revision:2},a.auth)
 assert.equal((await subscription(a.auth)).state,'Ending')
 await call(plans+'/manage',{action:'resume',revision:3},a.auth)
 await rootPool.query("UPDATE public.saas_subscriptions SET ends=now()-interval '1 second' WHERE workspace=$1",[alpha.workspace])
 assert.equal((await subscription(a.auth)).active_tier,'Starter')
 await platform({...contract,tier:'Scale',revision:4,trial:true})
 assert.equal((await subscription(a.auth)).state,'Trial')
 const betaSpace=(await subscription(c.auth)).workspace
 await platform({...contract,workspace:betaSpace,capacity:2,revision:0})
 const simultaneous=await Promise.allSettled([1,2].map(n=>scoped(betaSpace,()=>pool.query("INSERT INTO users(fullname,email,password) SELECT 'Race',$1,password FROM users WHERE id=1",['race'+n+'@example.com']))))
 assert.equal(simultaneous.filter(r=>r.status==='fulfilled').length,1)
 assert.equal(simultaneous.find(r=>r.status==='rejected').reason.code,'P5001')
 assert.equal((await subscription(c.auth)).seats,2)
 assert.equal((await platform()).service.discrepancies,0)

 const bill=plans+'/billing'
 await call(bill,{action:'review'},ownerToken)
 assert.equal((await call(plans,null,ownerToken)).billing.setup.reviewed,true)
 assert.equal((await call(plans,null,a.auth)).billing.setup.reviewed,false)
 const originalFetch=global.fetch
 const secret=randomUUID()
 Object.assign(process.env,{RAZORPAY_KEY_ID:'rzp_test_dummy',RAZORPAY_KEY_SECRET:secret,RAZORPAY_WEBHOOK_SECRET:secret,RAZORPAY_TEAM_PLAN:'plan_demo'})
 const ts=Math.floor(Date.now()/1000)
 const sub={id:'sub_demo',plan_id:'plan_demo',status:'active',current_start:ts,current_end:ts+2592000,short_url:'https://rzp.io/demo'}
 const pay={id:'pay_demo',status:'captured',invoice_id:'inv_demo',amount:50000,currency:'INR',created_at:ts}
 const invoice={id:'inv_demo',payment_id:pay.id,subscription_id:sub.id,status:'paid',amount_paid:pay.amount,currency:'INR',short_url:'https://rzp.io/invoice'}
 global.fetch=async url=>({ok:true,json:async()=>url.includes('/plans/')?{period:'monthly',interval:1,item:{currency:'INR',amount:pay.amount}}:url.includes('/invoices/')?invoice:url.endsWith('/cancel')?{...sub,status:'cancelled'}:sub})
 const start={action:'start',tier:'Team',revision:(await subscription(ownerToken)).revision}
 await call(bill,start,ownerToken)
 await call(bill,start,ownerToken,409)
 assert.equal((await subscription(ownerToken)).active_tier,'Starter')
 async function charge(code,status){
  const body=JSON.stringify({event:'subscription.charged',payload:{subscription:{entity:sub},payment:{entity:pay}}})
  await request(app).post('/api/billing/webhook').type('json').set('x-razorpay-signature',createHmac('sha256',code).update(body).digest('hex')).send(body).expect(status)
 }
 await charge('wrong',401)
 await charge(secret,204)
 await charge(secret,204)
 assert.equal((await subscription(ownerToken)).active_tier,'Team')
 assert.equal((await call(plans,null,ownerToken)).billing.invoices.length,1)
 assert.equal((await call(plans,null,a.auth)).billing.invoices.length,0)
 await call(bill,{action:'stop',revision:(await subscription(ownerToken)).revision},ownerToken)
 assert.equal((await call(plans,null,ownerToken)).billing.contract,undefined)
 global.fetch=originalFetch
 console.log('Mock Razorpay checkout, signature, replay, invoice isolation and cancellation passed')
 await platform({},200,ownerToken,'lock')
 await platform(null,403)
 console.log('Subscription lifecycle, capacity, owner verification, replay and isolation passed')
 if(process.env.TEST_LIVE_CHAT==='1'||process.argv.includes('--full')){
  const {spawn}=await import('node:child_process')
  const {io}=await import('socket.io-client')
  const host='http://127.0.0.1:45687'
  const child=spawn(process.execPath,['server.js'],{windowsHide:true,env:{...process.env,HOST:'127.0.0.1',PORT:'45687',MIGRATE_ONLY:'0'}})
  const sockets=[]
  try{
   await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('Server startup timed out')),14000)
    child.stdout.on('data',data=>{if(String(data).includes('Server is running')){clearTimeout(timer);ok()}})
   })
   const {verifyTasks}=await import('../test/tasks.test.js')
   await verifyTasks(host,a.auth,emp,manager)
   const hits=[0,0,0]
   for(const auth of [emp,manager,c.auth]){
    const socket=io(host,{auth:{token:auth},forceNew:true,reconnection:false})
    const index=sockets.length
    sockets.push(socket)
    socket.on('inbox:refresh',()=>hits[index]++)
    await new Promise((ok,no)=>{socket.on('connect',ok);socket.on('connect_error',no)})
   }
   const response=await fetch(host+'/api/'+hub,{method:'POST',headers:{authorization:'Bearer '+manager,'content-type':'application/json'},body:JSON.stringify({action:'post',room,body:'Live test'})})
   assert.equal(response.status,200)
   await new Promise(ok=>setTimeout(ok,450))
   assert.deepEqual(hits,[1,1,0])
   sockets[1].emit('send_message',{receiverId:3,message:'Private test',id:'demo'})
   await new Promise(ok=>setTimeout(ok,450))
   assert.deepEqual(hits,[2,1,0])
   console.log('Socket group, DM and tenant isolation passed')
  }finally{for(const s of sockets)s.disconnect();child.kill()}
 }
 console.log('Notification, reminders, group privacy and announcements passed')
 console.log('HR workflow tests passed')
 console.log('Onboarding, payroll, attendance, role and document tests passed')
 console.log('Registration and isolation tests passed')
 await rootPool.end()
}finally{await pg.stop()}
