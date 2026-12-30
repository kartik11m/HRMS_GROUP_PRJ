import {configFor,flushMail} from './workflowMail.js'
import {Router} from 'express'
import pool from '../db/db.js'
import {tenant} from '../db/tenant.js'

const router=Router()
const active="upper(u.status)='ACTIVE'"
const run=fn=>(req,res,next)=>fn(req,res).catch(next)
const candidates=`WITH rules AS (
 SELECT r.*,v.kind,now() AT TIME ZONE coalesce(r.config->>'zone','UTC') AS local_now
 FROM flow_rules r CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(r.config->'events',jsonb_build_array(r.event))) v(kind)
 WHERE r.enabled
), triggers AS (
 SELECT r.id AS rule,f.member,'event-'||f.id AS source FROM rules r JOIN flow_events f
 ON f.event=r.kind AND f.happened>=r.since
 WHERE r.enabled AND (f.event!='leave' OR EXISTS(SELECT FROM hr_requests h WHERE h.id=f.source AND h.status='Approved' AND h.ends>=current_date))
 AND (f.event!='exit' OR EXISTS(SELECT FROM staff_exits e WHERE e.id=f.source AND e.state='Approved'))
 UNION ALL
 SELECT r.id,u.id,'review-'||u.id FROM rules r JOIN users u ON r.kind='probation'
 WHERE r.enabled AND u.date_of_joining+r.days BETWEEN current_date AND current_date+7
 UNION ALL
 SELECT r.id,t.assigned_to,'due-'||t.id||'-'||t.due_date FROM rules r JOIN tasks t ON r.kind='deadline'
 WHERE r.enabled AND t.status!='completed' AND t.due_date BETWEEN current_date AND current_date+r.days
 UNION ALL
 SELECT r.id,u.id,r.kind||'-'||r.local_now::date||'-'||u.id FROM rules r CROSS JOIN users u
 WHERE r.kind IN ('daily','weekly') AND (r.kind='daily' OR extract(isodow FROM local_now)=(config->>'weekday')::int)
 AND local_now::time>=(config->>'time')::time
)
SELECT r.*,x.member,x.source,u.fullname,u.manager_id,(u.date_of_joining+r.days)::text AS review_date,r.since::text AS generation
FROM triggers x JOIN flow_rules r ON r.id=x.rule JOIN users u ON u.id=x.member
WHERE ${active} AND (r.department='' OR lower(u.department)=lower(r.department))
 AND (coalesce(r.config->>'role','')='' OR r.config->>'role'=u.role)
 AND coalesce((r.config->>'minimum')::int,0)<=(SELECT count(*) FROM tasks WHERE assigned_to=u.id AND status!='completed')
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
   const {id,member,source,creator,manager_id,fullname,event}=item
   const label=item.label.replaceAll('{name}',()=>fullname)
   const {rows:[claim]}=await q(`INSERT INTO flow_runs(rule,source,member,label,result)
    SELECT id,$2,$3,$4,'Completed' FROM flow_rules WHERE id=$1 AND enabled AND since=$5::timestamptz ON CONFLICT DO NOTHING RETURNING id`,[id,source,member,label,item.generation])
   if(claim){
    const results=[]
    for(const {action,target,due,label:pattern} of item.config.steps||[item]){
    const label=pattern.replaceAll('{name}',()=>fullname)
    const recipients=await q(`SELECT u.id FROM users u WHERE ${active} AND
     CASE WHEN $1='member' THEN u.id=$2 WHEN $1='manager' AND EXISTS(SELECT FROM users m WHERE m.id=$3 AND m.role='Manager' AND upper(m.status)='ACTIVE') THEN u.id=$3 ELSE u.role='Admin' END ORDER BY u.id`,[target,member,manager_id])
    const people=['notify','email'].includes(action)?recipients.rows:recipients.rows.slice(0,1)
    let result='No active recipient'
    for(const {id:owner} of people){
     let link=source.startsWith('due-')?'/dashboard?task='+source.split('-')[1]:event==='exit'?'/exits':'/dashboard'
     result='Inbox notification'
     if(action==='email'){
      await q('INSERT INTO workflow_mail(run_id,recipient,body) VALUES($1,$2,$3)',[claim.id,owner,label])
      result='Email'
      continue
     }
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
    results.push(result)
    }
    const result=results.join(' · ')
    await q('UPDATE flow_runs SET result=$1 WHERE id=$2',[result,claim.id])
   }
   await db.query('COMMIT')
  }catch(e){await db.query('ROLLBACK');throw e}
  finally{db.release()}
 }
 await flushMail()
 if(targets.size)global.dayflowSignal?.(tenant(),[...targets])
 return rows.length
}
router.use((req,res,next)=>req.user.role==='Admin'?next():res.status(403).json({message:'Administrator access required.'}))
router.get('/',run(async(req,res)=>{
 const rules=await pool.query('SELECT r.*,(SELECT count(*)::int FROM flow_runs WHERE rule=r.id) AS runs FROM flow_rules r ORDER BY id DESC')
 const history=await pool.query(`SELECT r.id,r.label,r.result,r.ran, count(m.id)::int AS emails,count(m.sent)::int AS sent,count(*) FILTER(WHERE m.failed)::int AS failed FROM flow_runs r LEFT JOIN workflow_mail m ON m.run_id=r.id GROUP BY r.id ORDER BY r.id DESC LIMIT 50`)
 res.json({rules:rules.rows,history:history.rows})
}))
router.post('/',run(async(req,res)=>{
 const {event,department,days}=req.body||{}
 const config=configFor(req.body||{})
 if(!config||typeof department!=='string'||department.length>100||!(await pool.query('SELECT name FROM pg_timezone_names WHERE name=$1',[config.zone])).rows.length)
  return res.status(400).json({message:'Check triggers, time zone, recipients and actions.'})
 const {action,target,label,due}=config.steps[0]
 if(req.body.id!==undefined){
  if(!Number.isSafeInteger(req.body.id))return res.sendStatus(400)
  const changed=await pool.query('UPDATE flow_rules SET creator=$1,action=$2,target=$3,label=$4,department=$5,days=$6,due=$7,since=now(),config=$9,event=$10 WHERE id=$8 RETURNING id',[req.user.id,action,target,label.trim(),department.trim(),days,due,req.body.id,config,event])
  if(!changed.rows.length)return res.status(409).json({message:'Workflow unavailable. Refresh the page.'})
 }else await pool.query('INSERT INTO flow_rules(creator,event,action,target,label,department,days,due,config) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[req.user.id,event,action,target,label.trim(),department.trim(),days,due,config])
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
