import {documents,issue} from './exitDocuments.js'
import {Router} from 'express'
import pool from '../db/db.js'
import {tenant} from '../db/tenant.js'
import {randomUUID} from 'node:crypto'
const router=Router()
documents(router)
const active="upper(status) NOT IN ('INACTIVE','RESIGNED')"
function check(ok,message,status=409){
 if(!ok)throw Object.assign(Error(message),{client:status})
}
function note(value,required=true){
 check(typeof value==='string'&&(!required||value.trim())&&value.length<=1500,'Enter up to 1,500 characters.',400)
 return value.trim()
}
function error(res,e){
 if(e.client)return res.status(e.client).json({message:e.message})
 if(e.code==='23505')return res.status(409).json({message:'An exit request is already open.'})
 if(e.code==='P5010')return res.status(409).json({message:'Appoint another active administrator first.'})
 console.error('Exit workflow',e.code)
 res.status(500).json({message:'Could not process this exit. Refresh and try again.'})
}
router.get('/',async(req,res)=>{
 try{
  const {id,role}=req.user,admin=role==='Admin'
  const {rows}=await pool.query(`SELECT e.*,d.destination,d.verified,d.sent,d.received,d.experience IS NOT NULL AS signed,e.last_day::text AS day,e.submitted::text AS start,e.last_day-e.submitted AS days,
   u.fullname,u.job_title,(SELECT count(*)::int FROM tasks WHERE assigned_to=e.member AND status<>'completed') AS outstanding,
   (SELECT count(*)::int FROM users WHERE manager_id=e.member) AS reports
   FROM staff_exits e LEFT JOIN exit_documents d ON d.request=e.id JOIN users u ON u.id=e.member WHERE $1 OR member=$2 ORDER BY e.id DESC`,[admin,id])
  const people=admin?(await pool.query("SELECT id,fullname,status FROM users WHERE upper(status)<>'RESIGNED' ORDER BY fullname")).rows:[]
  const {rows:[{today}]}=await pool.query('SELECT current_date::text AS today')
  res.json({rows,people,today,admin,id})
 }catch(e){error(res,e)}
})
router.post('/',async(req,res)=>{
 let db
 try{
  db=await pool.connect()
  const query=(...a)=>db.query(...a)
  const one=async(...a)=>(await query(...a)).rows[0]
  const b=req.body||{},actor=req.user.id,action=b.action
  await query('BEGIN')
  await query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE')
  const user=await one('SELECT * FROM users WHERE id=$1 AND '+active,[actor])
  check(user,'Sign in again.',403)
  const admin=user.role==='Admin'
  const {today}=await one('SELECT current_date::text AS today')
  function date(day){
   check(typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&day>=today&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().startsWith(day),'Choose a valid date from today onward.',400)
   return day
  }
  let e
  if(action==='Submit'){
   const target=admin?Number(b.member||actor):actor
   check(Number.isInteger(target)&&['Resignation','Account deletion'].includes(b.kind),'Invalid request.',400)
   check(await one("SELECT id FROM users WHERE id=$1 AND upper(status)<>'RESIGNED'",[target]),'Employee unavailable.')
   check(await one("SELECT id FROM users WHERE role='Admin' AND id<>$1 AND "+active,[target]),'Add another active administrator under Access before starting your exit.')
   e=await one('INSERT INTO staff_exits(member,kind,last_day,reason) VALUES($1,$2,$3,$4) RETURNING *',[target,b.kind,date(b.day),note(b.reason,false)])
  }else{
   check(Number.isSafeInteger(b.id),'Invalid request.',400)
   e=await one('SELECT *,last_day::text AS day FROM staff_exits WHERE id=$1 FOR UPDATE',[b.id])
   check(e&&(admin||e.member===actor),'Access denied.',403)
   check(e.revision===b.revision,'This request changed. Refresh to see the latest version.')
   if(action==='Withdraw'){
    check(actor===e.member&&e.state==='Pending','Only your pending requests can be withdrawn.')
    e.state='Withdrawn'
   }else{
    check(admin&&actor!==e.member,'Another administrator must review this request.',403)
    if(['Approve','Reject'].includes(action)){
     check(e.state==='Pending','Already reviewed.')
     e.reviewer=actor
     e.decision=note(b.decision,action==='Reject')
     if(action==='Approve'){
      e.last_day=date(b.day)
      e.state='Approved'
     }else e.state='Rejected'
    }else{
     check(e.state==='Approved','Approval required.')
     const person=await one('SELECT *,date_of_joining::text AS joined FROM users WHERE id=$1',[e.member])
     const open=async()=>one("SELECT id FROM tasks WHERE assigned_to=$1 AND status!='completed' LIMIT 1",[e.member])
     if(action==='Handover'){
      e.assets=note(b.assets)
      e.handover=note(b.handover)
      if(await open()){
       const next=Number(b.next)
       check(Number.isInteger(next)&&next!==e.member&&await one('SELECT id FROM users WHERE id=$1 AND '+active,[next]),'Choose an active teammate for open tasks.')
       await query("UPDATE tasks SET assigned_to=$1,updated_at=now() WHERE assigned_to=$2 AND status!='completed'",[next,e.member])
       e.handover+=' · Tasks transferred to employee #'+next
      }
     }else if(action==='Settle'){
      check(!e.letters,'Letters already issued.')
      const cents=n=>{
       check(typeof n==='string'&&/^\d{1,10}(\.\d{1,2})?$/.test(n),'Enter a non-negative amount with up to two decimals.',400)
       return Math.round(Number(n)*100)
      }
      const pay=cents(b.pay),extra=cents(b.extra),deductions=cents(b.deductions)
      e.settlement={pay,extra,deductions,net:pay+extra-deductions,reference:note(b.reference),by:user.fullname,date:today}
     }else if(action==='Issue letters'||action==='Close'){
      check(e.assets&&e.handover&&e.settlement,'Complete handover and settlement first.')
      check(e.day<=today,'Wait until the last working day.')
      await query('LOCK TABLE tasks IN SHARE ROW EXCLUSIVE MODE')
      check(!await open(),'Reassign outstanding tasks first.')
      check(!await one('SELECT id FROM users WHERE manager_id=$1',[e.member]),'Reassign direct reports in Access first.')
      if(action==='Issue letters'){
       const org=await one('SELECT name FROM public.workspaces WHERE workspace=$1',[tenant()])
       e.letters={company:org.name,name:person.fullname,job:person.job_title||person.designation||'Employee',joined:person.joined,last:e.day,issued:today,signer:user.fullname}
       await issue(query,e,user,b,check)
      }else{
       check(e.letters&&await one('SELECT request FROM exit_documents WHERE request=$1 AND sent IS NOT NULL AND received IS NOT NULL AND experience IS NOT NULL AND relieving IS NOT NULL FOR UPDATE',[e.id]),'Confirm receipt of both PDFs before closing.')
       e.state='Closed'
       await query('INSERT INTO archived_users(original_id,data,resignation_reason,resigned_at,archived_by) VALUES($1,$2,$3,$4,$5)',[e.member,{user:{id:e.member,fullname:person.fullname,email:person.email,department:person.department,job_title:person.job_title,employee_id:person.employee_id}},e.reason,e.day,actor])
       await query("UPDATE users SET status='RESIGNED',resigned_at=$2,session_version=session_version+1,manager_id=NULL,password=$3 WHERE id=$1",[e.member,e.day,randomUUID()])
       await query('DELETE FROM public.member_directory WHERE workspace=$1 AND email=lower($2)',[tenant(),person.email])
       await query("UPDATE users SET email=$2,verified_at=NULL WHERE id=$1",[e.member,randomUUID()+'@deleted.invalid'])
       if(e.kind==='Account deletion')await query("UPDATE users SET fullname='Former employee',phone='',profile_picture=NULL,location_city='',location_country='',country='',gender=NULL WHERE id=$1",[e.member])
      }
     }else check(false,'Unknown action.',400)
    }
   }
  }
  e.history.push({action,by:user.fullname,at:new Date()})
  await query(`UPDATE staff_exits SET state=$2,last_day=$3,decision=$4,reviewer=$5,assets=$6,handover=$7,settlement=$8,letters=$9,history=$10,
   revision=revision+1,closed_at=CASE WHEN $2='Closed' THEN now() END WHERE id=$1`,[e.id,e.state,e.last_day,e.decision,e.reviewer,e.assets,e.handover,e.settlement,e.letters,JSON.stringify(e.history)])
  await query("INSERT INTO audit_events(actor,action,subject,details) VALUES($1,$2,$3,$4)",[actor,'Exit · '+action,e.member,{caseId:e.id}])
  await query(`INSERT INTO inbox_items(owner,category,title,link) SELECT id,'HR',$1,$2 FROM users
   WHERE (role='Admin' OR id=$3) AND id<>$4 AND ${active}`,['Exit request #'+e.id+' · '+action,'/exits?case='+e.id,e.member,actor])
  await query('COMMIT')
  if(e.state==='Closed')global.closeEmployee?.(e.member)
  global.dayflowSignal?.(tenant())
  res.json({id:e.id})
 }catch(e){if(db)await db.query('ROLLBACK');error(res,e)}
 finally{db?.release()}
})
export default router
