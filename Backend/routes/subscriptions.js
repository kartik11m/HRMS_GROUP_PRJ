import {billing,manageBilling} from './billing.js'
import {Router} from 'express'
import {randomInt,randomBytes,createHmac} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import {rootPool as db} from '../db/db.js'
import {tenant,digest} from '../db/tenant.js'
import {health,mailEnabled,mailer} from '../operations.js'
import {signal} from './reminders.js'

const tiers={Starter:10,Team:50,Scale:250,Custom:null}
const router=Router()
const run=fn=>(req,res,next)=>fn(req,res,next).catch(next)
const fail=(res,message,status=400)=>res.status(status).json({message})
const otp=(session,code)=>createHmac('sha256',process.env.JWT_SECRET).update(session+'|'+code).digest('hex')
export async function eligible(req){
 if(tenant()!=='public'||req.user.role!=='Admin')return false
 return !!(await db.query('SELECT 1 FROM public.saas_owners WHERE owner=$1 AND email=lower($2)',[req.user.id,req.user.email])).rowCount
}
router.get('/',run(async(req,res)=>{
 const args=[tenant()]
 const {rows:[subscription]}=await db.query('SELECT * FROM public.saas_overview WHERE workspace=$1',args)
 const {rows:history}=await db.query('SELECT id,created,action,details,platform FROM public.saas_history WHERE workspace=$1 ORDER BY id DESC LIMIT 40',args)
 res.json({subscription,history,tiers,billing:await billing()})
}))
router.post('/billing',run(manageBilling))
router.post('/manage',run((req,res)=>change(req,res,false)))
router.use(run(async(req,res,next)=>{
 if(!await eligible(req))return fail(res,'Platform access is restricted.',403)
 next()
}))
router.post('/challenge',run(async(req,res)=>{
 const code=String(randomInt(10000000,100000000))
 const session=digest(req.token)
 const {rowCount}=await db.query(`INSERT INTO public.saas_auth(owner,session_key,challenge,expires)
 VALUES($1,$2,$3,now()+interval '10 minutes') ON CONFLICT(owner) DO UPDATE SET
 session_key=$2,challenge=$3,ticket=NULL,attempts=0,expires=excluded.expires,sent_at=now()
 WHERE saas_auth.sent_at<now()-interval '60 seconds'`,[req.user.id,session,otp(session,code)])
 if(!rowCount)return fail(res,'Wait a minute before requesting another code.',429)
 try{
  if(process.env.NODE_ENV==='development'&&process.env.LOCAL_MAIL==='1'){
   await mkdir('.dayflow/mail',{recursive:true})
   await writeFile('.dayflow/mail/platform-'+req.user.id+'.txt',code,{mode:0o600})
  }else await mailer().sendMail({from:process.env.SMTP_FROM,to:req.user.email,subject:'Dayflow platform sign-in',text:'Your one-time platform code is '+code+'. It expires in 10 minutes. Never share this code. If you did not request access, reset your password.'})
  res.json({ok:true})
 }catch{
  await db.query('DELETE FROM public.saas_auth WHERE owner=$1 AND challenge=$2',[req.user.id,otp(session,code)])
  fail(res,'Could not deliver the code. Try again later.',503)
 }
}))
router.post('/verify',run(async(req,res)=>{
 const session=digest(req.token),code=String(req.body?.code||''),ticket=randomBytes(32).toString('hex')
 const {rows:[record]}=await db.query(`UPDATE public.saas_auth SET attempts=attempts+1,
  ticket=CASE WHEN challenge=$3 THEN $4 END,
  expires=CASE WHEN challenge=$3 THEN now()+interval '15 minutes' ELSE expires END,
  challenge=CASE WHEN challenge=$3 THEN NULL ELSE challenge END
  WHERE owner=$1 AND session_key=$2 AND expires>now() AND attempts<5 AND challenge IS NOT NULL
  RETURNING ticket IS NOT NULL AS accepted,expires`,[req.user.id,session,otp(session,code),digest(ticket)])
 if(!record?.accepted)return fail(res,'Code invalid or expired. Request a new code after five attempts.',403)
 await db.query('UPDATE public.users SET verified_at=coalesce(verified_at,now()) WHERE id=$1 AND lower(email)=lower($2)',[req.user.id,req.user.email])
 await db.query("INSERT INTO public.saas_history(workspace,actor,platform,action,details) VALUES('public',$1,true,'Platform unlocked','{}')",[req.user.id])
 res.json({ticket,expires:record.expires})
}))
router.use(run(async(req,res,next)=>{
 const ticket=req.get('X-Platform-Ticket')
 if(!ticket||!(await db.query('SELECT 1 FROM public.saas_auth WHERE owner=$1 AND session_key=$2 AND ticket=$3 AND expires>now()',[req.user.id,digest(req.token),digest(ticket)])).rowCount)return fail(res,'Unlock the platform again.',403)
 next()
}))
router.post('/lock',run(async(req,res)=>{
 await db.query('DELETE FROM public.saas_auth WHERE owner=$1 AND ticket=$2',[req.user.id,digest(req.get('X-Platform-Ticket'))])
 res.json({ok:true})
}))
router.get('/platform',run(async(req,res)=>{
 const start=performance.now()
 const {rows:companies}=await db.query('SELECT * FROM public.saas_overview ORDER BY requested_at DESC NULLS LAST,name,workspace')
 const {rows:history}=await db.query('SELECT h.*,w.name FROM public.saas_history h JOIN public.workspaces w USING(workspace) ORDER BY id DESC LIMIT 75')
 const {rows:[backup]}=await db.query('SELECT verified,tables FROM public.cloud_runs ORDER BY day DESC LIMIT 1')
 const {rows:[check]}=await db.query(`SELECT count(*)::int AS discrepancies FROM public.saas_subscriptions s
 WHERE seats<>(SELECT count(*) FROM public.member_directory d WHERE d.workspace=s.workspace)`)
 res.json({companies,tiers,history,service:{...health,...check,backup:backup||null,uptime:process.uptime(),mail:mailEnabled(),dbMs:Math.round(performance.now()-start),waiting:db.waitingCount}})
}))
router.post('/platform',run((req,res)=>change(req,res,true)))

async function change(req,res,platform){
 const b=req.body||{}
 const workspace=platform?b.workspace:tenant()
 const allowed=platform?['assign','decline']:['request','withdraw','cancel','resume']
 if(!allowed.includes(b.action)||typeof workspace!=='string'||!Number.isInteger(b.revision))return fail(res,'Choose a valid action.')
 const note=String(b.note||'').trim()
 if(note.length>320)return fail(res,'Keep notes under 320 characters.')
 const client=await db.connect()
 try{
  await client.query('BEGIN')
  const {rows:[s]}=await client.query('SELECT * FROM public.saas_overview WHERE workspace=$1 FOR UPDATE',[workspace])
  const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{business:true})}
  check(s&&s.revision===b.revision,'The subscription changed. Refresh before continuing.')
  check(!(await client.query('SELECT FROM public.billing_contracts WHERE workspace=$1 AND NOT closed',[workspace])).rowCount,'Close the Razorpay subscription before changing manual terms.')
  const args=[workspace]
  let fields,action,details={note}
  const clear='requested=NULL,request_note=NULL,requested_at=NULL'
  if(b.action==='request'){
   check(!s.requested&&['Team','Scale','Custom'].includes(b.tier),'Choose an available plan or withdraw your existing request.')
   fields='requested=$2,request_note=$3,requested_at=now()'
   args.push(b.tier,note)
   action=b.tier===s.active_tier?'Renewal requested':'Plan requested'
   details.tier=b.tier
  }else if(['decline','withdraw'].includes(b.action)){
   check(s.requested,'There is no pending request.')
   fields=clear
   action=platform?'Request declined':'Request withdrawn'
   details.tier=s.requested
  }else if(['cancel','resume'].includes(b.action)){
   const cancel=b.action==='cancel'
   check(s.active_tier!=='Starter'&&s.cancel!==cancel,'There is no matching active term.')
   fields='cancel=$2'+(cancel?','+clear:'')
   args.push(cancel)
   action=cancel?'Cancellation scheduled':'Cancellation withdrawn'
   details.ends=s.ends
  }else{
   check(Object.hasOwn(tiers,b.tier),'Choose a plan.')
   const free=b.tier==='Starter',trial=!free&&b.trial===true
   const capacity=tiers[b.tier]??b.capacity
   check(Number.isInteger(capacity)&&capacity>=s.seats&&capacity>0&&capacity<=100000,'Seat capacity must cover all registered members.')
   const price=free||trial?'0':String(b.price??'')
   check(/^\d{1,9}(\.\d{1,2})?$/.test(price),'Enter the agreed monthly fee in INR.')
   const end=free?null:String(b.end||'')
   check(free||(/^20\d\d-\d\d-\d\d$/.test(end)&&Number.isFinite(Date.parse(end))&&new Date(end).toISOString().slice(0,10)===end&&Date.parse(end)+86400000>Date.now()),'Choose a valid last day for the term.')
   check(note.length>0,'Add a reason for this change.')
   fields=clear+",tier=$2,capacity=$3,monthly_inr=$4,trial=$5,begins=now(),ends=($6::date+1)::timestamp AT TIME ZONE 'UTC',cancel=false"
   args.push(b.tier,capacity,price,trial,end)
   action=trial?'Trial started':'Plan assigned'
   details={note,tier:b.tier,capacity,monthly_inr:price,end,from:s.active_tier}
  }
  await client.query('UPDATE public.saas_subscriptions SET '+fields+',revision=revision+1 WHERE workspace=$1',args)
  await client.query('INSERT INTO public.saas_history(workspace,actor,platform,action,details) VALUES($1,$2,$3,$4,$5)',[workspace,req.user.id,platform,action,details])
  check(/^(public|org_[a-f0-9]{24})$/.test(workspace),'Invalid workspace.')
  await client.query(`INSERT INTO "${workspace}".inbox_items(owner,category,title,link)
    SELECT id,'Company',$1,'/subscription' FROM "${workspace}".users WHERE role='Admin' AND upper(status)='ACTIVE'`,[action+(details.tier?' · '+details.tier:'')])
  if(b.action==='request')await client.query("INSERT INTO public.inbox_items(owner,category,title,link) SELECT owner,'Company',$1,'/platform' FROM public.saas_owners",[s.name+' requested '+b.tier])
  await client.query('COMMIT')
  global.dayflowSignal?.(workspace)
  if(b.action==='request')global.dayflowSignal?.('public')
  res.json({ok:true})
 }catch(e){
  await client.query('ROLLBACK')
  if(e.business)return fail(res,e.message,409)
  throw e
 }finally{client.release()}
}
export default router
