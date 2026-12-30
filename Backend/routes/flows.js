import {Router} from 'express'
import pool from '../db/db.js'
import {tenant} from '../db/tenant.js'

const router=Router()
const active="upper(u.status)='ACTIVE'"
const run=fn=>(req,res,next)=>fn(req,res).catch(next)
const candidates=`WITH triggers AS (
 SELECT r.id AS rule,f.member,'event-'||f.id AS source FROM flow_rules r JOIN flow_events f
 ON f.event=r.event AND f.happened>=r.since
 WHERE r.enabled AND (f.event!='leave' OR EXISTS(SELECT FROM hr_requests h WHERE h.id=f.source AND h.status='Approved' AND h.ends>=current_date))
 AND (f.event!='exit' OR EXISTS(SELECT FROM staff_exits e WHERE e.id=f.source AND e.state='Approved'))
 UNION ALL
 SELECT r.id,u.id,'review-'||u.id FROM flow_rules r JOIN users u ON r.event='probation'
 WHERE r.enabled AND u.date_of_joining+r.days BETWEEN current_date AND current_date+7
 UNION ALL
 SELECT r.id,t.assigned_to,'due-'||t.id||'-'||t.due_date FROM flow_rules r JOIN tasks t ON r.event='deadline'
 WHERE r.enabled AND t.status!='completed' AND t.due_date BETWEEN current_date AND current_date+r.days
)
SELECT r.*,x.member,x.source,u.fullname,u.manager_id,(u.date_of_joining+r.days)::text AS review_date,r.since::text AS generation
FROM triggers x JOIN flow_rules r ON r.id=x.rule JOIN users u ON u.id=x.member
WHERE ${active} AND (r.department='' OR lower(u.department)=lower(r.department))
 AND NOT EXISTS(SELECT FROM flow_runs l WHERE l.rule=r.id AND l.source=x.source)
ORDER BY r.id,x.source LIMIT 80`

export async function automate(){
 const {rows}=await pool.query(candidates)
 const targets=new Set()
 for(const item of rows){
  const db=await pool.connect()
  try{
   await db.query('BEGIN')
   const q=(s,a)=>db.query(s,a)
   const {id,member,source,action,target,creator,manager_id,fullname,due,event}=item
   const label=item.label.replaceAll('{name}',()=>fullname)
   const {rows:[claim]}=await q(`INSERT INTO flow_runs(rule,source,member,label,result)
    SELECT id,$2,$3,$4,'Completed' FROM flow_rules WHERE id=$1 AND enabled AND since=$5::timestamptz ON CONFLICT DO NOTHING RETURNING id`,[id,source,member,label,item.generation])
   if(claim){
    const recipients=await q(`SELECT u.id FROM users u WHERE ${active} AND
     CASE WHEN $1='member' THEN u.id=$2 WHEN $1='manager' AND EXISTS(SELECT FROM users m WHERE m.id=$3 AND m.role='Manager' AND upper(m.status)='ACTIVE') THEN u.id=$3 ELSE u.role='Admin' END ORDER BY u.id`,[target,member,manager_id])
    const people=action==='notify'?recipients.rows:recipients.rows.slice(0,1)
    let result='No active recipient'
    for(const {id:owner} of people){
     let link=event==='exit'?'/exits':event==='deadline'?'/dashboard?task='+source.split('-')[1]:'/dashboard'
     result='Inbox notification'
     if(action==='task'){
      const {rows:[t]}=await q("INSERT INTO tasks(title,assigned_to,created_by,due_date) VALUES($1,$2,$3,current_date+$4::int) RETURNING id",[label,owner,creator,due])
      link='/dashboard?task='+t.id
      result='Task #'+t.id
     }
     if(action==='review'){
      const cycle='Probation · '+item.review_date
      const review=await q('INSERT INTO hr_reviews(owner,cycle,goals,reviewer) VALUES($1,$2,$3,$4) ON CONFLICT(owner,cycle) DO NOTHING RETURNING id',[member,cycle,label,owner])
      if(!review.rows.length){result='Review already exists';continue}
      result=cycle
      link='/hr?tab=Reviews'
     }
     if(action!=='task')await q("INSERT INTO inbox_items(owner,category,title,link) VALUES($1,'HR',$2,$3)",[owner,label,link])
     targets.add(owner)
    }
    await q('UPDATE flow_runs SET result=$1 WHERE id=$2',[result,claim.id])
   }
   await db.query('COMMIT')
  }catch(e){await db.query('ROLLBACK');throw e}
  finally{db.release()}
 }
 if(targets.size)global.dayflowSignal?.(tenant(),[...targets])
 return rows.length
}
router.use((req,res,next)=>req.user.role==='Admin'?next():res.status(403).json({message:'Administrator access required.'}))
router.get('/',run(async(req,res)=>{
 const rules=await pool.query('SELECT r.*,(SELECT count(*)::int FROM flow_runs WHERE rule=r.id) AS runs FROM flow_rules r ORDER BY id DESC')
 const history=await pool.query('SELECT id,label,result,ran FROM flow_runs ORDER BY id DESC LIMIT 30')
 res.json({rules:rules.rows,history:history.rows})
}))
router.post('/',run(async(req,res)=>{
 const {event,action,target,label,department,days,due}=req.body||{}
 if(!['leave','join','exit','probation','deadline'].includes(event)||!['notify','task','review'].includes(action)||
 !['admin','manager','member'].includes(target)||typeof label!=='string'||!label.trim()||label.length>150||
 typeof department!=='string'||department.length>100||!Number.isInteger(days)||days<0||days>365||(event==='probation'&&days===0)||!Number.isInteger(due)||due<0||due>90||
 (action==='review'&&(event!=='probation'||target!=='admin'))||(event==='deadline'&&(action!=='notify'||days>30))||
 (event==='exit'&&target!=='admin'))return res.status(400).json({message:'Check the trigger, action and recipients.'})
 if(req.body.id!==undefined){
  if(!Number.isSafeInteger(req.body.id))return res.sendStatus(400)
  const changed=await pool.query('UPDATE flow_rules SET creator=$1,action=$2,target=$3,label=$4,department=$5,days=$6,due=$7,since=now() WHERE id=$8 AND event=$9 RETURNING id',[req.user.id,action,target,label.trim(),department.trim(),days,due,req.body.id,event])
  if(!changed.rows.length)return res.status(409).json({message:'Workflow unavailable. Refresh the page.'})
 }else await pool.query('INSERT INTO flow_rules(creator,event,action,target,label,department,days,due) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[req.user.id,event,action,target,label.trim(),department.trim(),days,due])
 res.json({ok:true})
}))
router.post('/check',run(async(req,res)=>res.json({processed:await automate()})))
router.put('/:id',run(async(req,res)=>{
 if(typeof req.body?.enabled!=='boolean'||!/^\d+$/.test(req.params.id))return res.sendStatus(400)
 await pool.query('UPDATE flow_rules SET enabled=$1,since=now() WHERE id=$2',[req.body.enabled,req.params.id])
 res.json({ok:true})
}))
router.delete('/:id',run(async(req,res)=>{
 if(!/^\d+$/.test(req.params.id))return res.sendStatus(400)
 await pool.query('DELETE FROM flow_rules WHERE id=$1',[req.params.id])
 res.json({ok:true})
}))
export default router
