import {createHmac,timingSafeEqual} from 'node:crypto'
import {rootPool as db} from '../db/db.js'
import {tenant} from '../db/tenant.js'
const env=process.env
const seats={Team:50,Scale:250}
const configured=()=>env.RAZORPAY_KEY_ID&&env.RAZORPAY_KEY_SECRET&&env.RAZORPAY_WEBHOOK_SECRET
const plans=()=>Object.keys(seats).flatMap(tier=>{
 const id=env['RAZORPAY_'+tier.toUpperCase()+'_PLAN']
 return configured()&&/^plan_[a-zA-Z0-9]+$/.test(id)?[{tier,id}]:[]
})
function link(url){
 if(!/^https:\/\/(?:rzp\.io|rzp\.io\.in|(?:[\w-]+\.)*razorpay\.com)\//i.test(url))throw Error('Unexpected payment link')
 return url
}
async function razor(path,data){
 const auth=Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64')
 const r=await fetch('https://api.razorpay.com/v1/'+path,{method:data?'POST':'GET',headers:{Authorization:'Basic '+auth,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(8000),redirect:'error'})
 if(!r.ok)throw Error('Payment service unavailable')
 return r.json()
}
export async function billing(){
 const w=tenant()
 const {rows:[contract]}=await db.query('SELECT status,tier,amount,checkout,stopping FROM public.billing_contracts WHERE workspace=$1 AND NOT closed',[w])
 const {rows:invoices}=await db.query('SELECT * FROM public.billing_invoices WHERE workspace=$1 ORDER BY paid DESC',[w])
 const {rows:[setup]}=await db.query(`SELECT EXISTS(SELECT FROM "${w}".workspace_brand) branded,EXISTS(SELECT FROM public.customer_setup WHERE workspace=$1) reviewed`,[w])
 return {contract,invoices,setup,offers:plans().map(p=>p.tier),test:env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')}
}
async function transaction(fn){
 const c=await db.connect()
 try{
  await c.query('BEGIN')
  const result=await fn(c)
  await c.query('COMMIT')
  return result
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{business:true})}
const lock=async(c,w)=>(await c.query('SELECT * FROM public.saas_overview WHERE workspace=$1 FOR UPDATE',[w])).rows[0]
const current=async(c,w)=>(await c.query('SELECT * FROM public.billing_contracts WHERE workspace=$1 AND NOT closed FOR UPDATE',[w])).rows[0]
async function log(c,w,actor,action,tier){
 await c.query('INSERT INTO public.saas_history(workspace,actor,action,platform,details) VALUES($1,$2,$3,false,$4)',[w,actor,action,{tier}])
 await c.query('UPDATE public.saas_subscriptions SET revision=revision+1 WHERE workspace=$1',[w])
}
export async function manageBilling(req,res){
 const w=tenant(),actor=req.user.id,{action,tier}=req.body||{}
 try{
  if(action==='review'){
   await db.query('INSERT INTO public.customer_setup(workspace) VALUES($1) ON CONFLICT DO NOTHING',[w])
   return res.json({ok:true})
  }
  const result=await transaction(async c=>{
   const s=await lock(c,w),old=await current(c,w)
   check(s.revision===req.body.revision,'Refresh your plan before continuing.')
   if(action==='stop'){
    check(old&&!old.stopping,'No available mandate.')
    const end=old.status==='active'
    const sub=await razor('subscriptions/'+old.provider+'/cancel',{cancel_at_cycle_end:end?1:0})
    check(sub.id===old.provider,'Confirm cancellation with support.')
    await c.query('UPDATE public.billing_contracts SET stopping=true,checkout=NULL,closed=$2,status=$3 WHERE provider=$1',[old.provider,sub.status==='cancelled',sub.status])
    await log(c,w,actor,'Razorpay cancellation requested',old.tier)
    return {ok:true}
   }
   const plan=plans().find(p=>p.tier===tier)
   check(action==='start'&&plan&&!old&&!s.requested&&s.active_tier==='Starter'&&s.seats<=seats[tier],'This plan is unavailable.')
   const p=await razor('plans/'+plan.id)
   check(p.period==='monthly'&&p.interval===1&&p.item.currency==='INR'&&Number.isSafeInteger(p.item.amount)&&p.item.amount>0,'A monthly INR plan is required.')
   const sub=await razor('subscriptions',{plan_id:plan.id,total_count:12,customer_notify:1,expire_by:Math.floor(Date.now()/1000)+86400})
   if(!/^sub_[A-Za-z0-9]+$/.test(sub.id)||sub.plan_id!==plan.id)throw Error()
   const checkout=link(sub.short_url)
   await c.query("INSERT INTO public.billing_contracts(provider,workspace,tier,plan,amount,actor,status,checkout) VALUES($1,$2,$3,$4,$5,$6,'created',$7)",[sub.id,w,tier,plan.id,p.item.amount,actor,checkout])
   await log(c,w,actor,'Razorpay checkout created',tier)
   return {checkout}
  })
  res.json(result)
 }catch(e){res.status(e.business?409:503).json({message:e.business?e.message:'Could not confirm with Razorpay. Refresh before retrying.'})}
}
export async function webhook(req,res){
 if(!configured())return res.sendStatus(503)
 const signature=req.get('x-razorpay-signature')||''
 if(!Buffer.isBuffer(req.body)||!/^[0-9a-f]{64}$/i.test(signature)||!timingSafeEqual(Buffer.from(signature,'hex'),createHmac('sha256',env.RAZORPAY_WEBHOOK_SECRET).update(req.body).digest()))return res.sendStatus(401)
 try{
  const {event,payload}=JSON.parse(req.body)
  const sub=payload?.subscription?.entity,pay=payload?.payment?.entity
  if(!event?.startsWith('subscription.')||!sub?.id)return res.sendStatus(204)
  const {rows:[b]}=await db.query('SELECT * FROM public.billing_contracts WHERE provider=$1',[sub.id])
  if(!b)return res.sendStatus(204)
  const w=b.workspace
  await transaction(async c=>{
   const s=await lock(c,w)
   const live=await current(c,w)
   const latest=await razor('subscriptions/'+b.provider)
   if(latest.id!==b.provider||latest.plan_id!==b.plan||sub.plan_id!==b.plan)throw Error()
   if(event==='subscription.charged'){
    if(pay?.status!=='captured'||pay.amount!==b.amount||pay.currency!=='INR'||!/^inv_[a-zA-Z0-9]+$/.test(pay.invoice_id)||!sub.current_end)throw Error()
    const inv=await razor('invoices/'+pay.invoice_id)
    if(inv.id!==pay.invoice_id||inv.status!=='paid'||inv.payment_id!==pay.id||inv.amount_paid!==b.amount||inv.currency!=='INR'||inv.subscription_id&&inv.subscription_id!==b.provider)throw Error()
    const added=await c.query('INSERT INTO public.billing_invoices(invoice,payment,workspace,tier,amount,url,paid) VALUES($1,$2,$3,$4,$5,$6,to_timestamp($7)) ON CONFLICT DO NOTHING',[inv.id,pay.id,w,b.tier,b.amount,link(inv.short_url),inv.paid_at||pay.created_at])
    if(added.rowCount){
     if((live?.provider===b.provider||!live&&s.active_tier==='Starter')&&(!s.ends||Date.parse(s.ends)<sub.current_end*1000)&&sub.current_end*1000>Date.now()){
      await c.query('UPDATE public.saas_subscriptions SET tier=$2,capacity=$3,monthly_inr=$4,begins=to_timestamp($5),ends=to_timestamp($6),trial=false,cancel=false WHERE workspace=$1',[w,b.tier,seats[b.tier],b.amount/100,sub.current_start||pay.created_at,sub.current_end])
     }
     await log(c,w,b.actor,'Invoice paid',b.tier)
     await c.query(`INSERT INTO "${w}".inbox_items(owner,category,title,link) SELECT id,'Company','New paid invoice · '||$1::text,'/subscription' FROM "${w}".users WHERE role='Admin'`,[b.tier])
    }
   }
   if(live?.provider===b.provider){
    await c.query("UPDATE public.billing_contracts SET status=$2,closed=$2 IN ('cancelled','completed','expired'),checkout=CASE WHEN $2='created' THEN checkout END WHERE provider=$1",[b.provider,latest.status])
    if(live.status!==latest.status)await log(c,w,b.actor,'Razorpay · '+latest.status,b.tier)
   }
  })
  res.sendStatus(204)
 }catch{res.sendStatus(503)}
}
