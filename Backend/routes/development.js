import {Router} from 'express'
import pool from '../db/db.js'
import {tenant} from '../db/tenant.js'
const router=Router()
const run=fn=>(req,res,next)=>fn(req,res).catch(next)
const week="date_trunc('week',current_date)::date"
const read=async(sql,args)=>(await pool.query(sql,args)).rows
const words=s=>new Set(s.toLowerCase().match(/[\p{L}\p{N}+#]{2,}/gu)||[])
router.get('/growth',run(async(req,res)=>{
 const id=req.user.id
 const [[plan],steps,mentors,pairs,jobs]=await Promise.all([
  read('SELECT goal,target::text,expertise,available FROM career_plans WHERE owner=$1',[id]),
  read('SELECT id,skill,milestone,level,aim,due::text,evidence FROM growth_steps WHERE owner=$1 ORDER BY due,id',[id]),
  read(`SELECT u.id,u.fullname,u.job_title,c.expertise FROM career_plans c JOIN users u ON c.owner=u.id
   WHERE available AND u.id<>$1 AND upper(u.status)='ACTIVE' ORDER BY u.fullname`,[id]),
  read(`SELECT m.*,u.fullname FROM mentoring m JOIN users u ON u.id=CASE WHEN mentor=$1 THEN learner ELSE mentor END
   WHERE (mentor=$1 OR learner=$1) AND state IN ('Pending','Accepted') ORDER BY m.id DESC`,[id]),
  read(`SELECT j.id,j.title,j.location,j.description,j.experience,j.salary,j.visibility,
    (SELECT a.status FROM applications a WHERE a.job_id=j.id AND a.hiring->>'owner'=$1 ORDER BY a.id DESC LIMIT 1) AS applied
    FROM jobs j WHERE visibility IN ('Public','Internal') ORDER BY j.id DESC`,[String(id)])
 ])
 const interests=words([plan?.goal,...steps.map(s=>s.skill)].join(' '))
 const ranked=rows=>rows.map(r=>({...r,common:[...words(r.expertise||[r.title,r.description].join(' '))].filter(w=>interests.has(w)).slice(0,5)})).sort((a,b)=>b.common.length-a.common.length)
 res.json({id,plan:plan||{},steps,mentors:ranked(mentors),pairs,jobs:ranked(jobs)})
}))
router.get('/wellbeing',run(async(req,res)=>{
 const {id,role}=req.user
 const [pulses,[work],handlers,cases,[calendar],trends,notes]=await Promise.all([
  read('SELECT week::text,mood,load,satisfaction FROM weekly_pulse WHERE owner=$1 ORDER BY week DESC LIMIT 8',[id]),
  read(`SELECT count(*)::int AS open,count(*) FILTER(WHERE due_date<current_date)::int AS late,
   count(*) FILTER(WHERE due_date BETWEEN current_date AND current_date+6)::int AS upcoming FROM tasks WHERE assigned_to=$1 AND status!='completed'`,[id]),
  read("SELECT id,fullname FROM users WHERE role='Admin' AND upper(status)='ACTIVE' AND id<>$1 ORDER BY fullname",[id]),
  read(`SELECT c.*,u.fullname AS contact FROM staff_concerns c JOIN users u ON u.id=CASE WHEN reporter=$1 THEN handler ELSE reporter END
   WHERE reporter=$1 OR (handler=$1 AND $2='Admin') ORDER BY thread->-1->>'at' DESC`,[id,role]),
  read('SELECT '+week+'::text AS current'),
  role==='Admin'?read(`SELECT week::text,count(*)::int AS responses,round(avg(mood),1) AS mood,round(avg(load),1) AS load,round(avg(satisfaction),1) AS satisfaction
   FROM weekly_pulse WHERE week<${week} GROUP BY week HAVING count(*)>=5 ORDER BY week DESC LIMIT 12`):[],
  role==='Admin'?read('SELECT id,topic,message,response FROM voice_notes ORDER BY (response=\'\'),id'):[]
 ])
 res.json({id,admin:role==='Admin',pulses,work,handlers,cases,week:calendar.current,trends,notes})
}))
function check(ok,message='Check the form and try again.',status=400){
 if(!ok)throw Object.assign(Error(message),{client:status})
}
function text(s,n=160,optional=false){
 check(typeof s==='string'&&s.length<=n&&(optional||s.trim()))
 return s.trim()
}
function score(v){check(Number.isInteger(v)&&v>=1&&v<=5);return v}
function date(v){
 check(typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v),'Choose a valid date.')
 return v
}
const uuid=v=>{check(typeof v==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v));return v}
router.post('/:page',run(async(req,res)=>{
 const {id,role}=req.user,b=req.body||{},a=b.action
 const growth=['plan','step','remove','offer','request','pair']
 check(req.params.page===(growth.includes(a)?'growth':'wellbeing'))
 const db=await pool.connect(),targets=[]
 try{
  await db.query('BEGIN')
  const query=(s,args)=>db.query(s,args)
  async function changed(sql,args){
   const r=await query(sql,args)
   check(r.rows.length,'This item is unavailable. Refresh and try again.',409)
   return r.rows[0]
  }
  async function alert(owner,title,path){
   await query("INSERT INTO inbox_items(owner,category,title,link) VALUES($1,'HR',$2,$3)",[owner,title,path])
   targets.push(owner)
  }
  if(a==='plan'){
   await query('INSERT INTO career_plans(owner,goal,target) VALUES($1,$2,$3) ON CONFLICT(owner) DO UPDATE SET goal=$2,target=$3',[id,text(b.goal,100),date(b.target)])
  }else if(a==='step'){
   const args=[id,text(b.skill,80),text(b.milestone,300),score(b.level),score(b.aim),date(b.due),text(b.evidence,800,true)]
   if(b.id)await changed('UPDATE growth_steps SET skill=$2,milestone=$3,level=$4,aim=$5,due=$6,evidence=$7 WHERE owner=$1 AND id=$8 RETURNING id',[...args,b.id])
   else await query('INSERT INTO growth_steps(owner,skill,milestone,level,aim,due,evidence) VALUES($1,$2,$3,$4,$5,$6,$7)',args)
  }else if(a==='remove'){
   await changed('DELETE FROM growth_steps WHERE owner=$1 AND id=$2 RETURNING id',[id,b.id])
  }else if(a==='offer'){
   check(typeof b.available==='boolean')
   await query('INSERT INTO career_plans(owner,expertise,available) VALUES($1,$2,$3) ON CONFLICT(owner) DO UPDATE SET expertise=$2,available=$3',[id,text(b.expertise,240,!b.available),b.available])
  }else if(a==='request'){
   await changed(`INSERT INTO mentoring(learner,mentor,topic) SELECT $1,u.id,$3 FROM career_plans c JOIN users u ON u.id=c.owner
    WHERE u.id=$2 AND u.id<>$1 AND available AND upper(u.status)='ACTIVE' RETURNING id`,[id,b.mentor,text(b.topic,240)])
   await alert(b.mentor,'New mentorship request','/growth?tab=Mentors')
  }else if(a==='pair'){
   check(['Accepted','Declined','Ended'].includes(b.state))
   const pair=await changed(`UPDATE mentoring SET state=$3 WHERE id=$1 AND ((mentor=$2 AND state='Pending' AND $3 IN ('Accepted','Declined'))
    OR ($3='Ended' AND (learner=$2 OR mentor=$2) AND state IN ('Pending','Accepted'))) RETURNING learner,mentor`,[b.id,id,b.state])
   await alert(pair.mentor===id?pair.learner:pair.mentor,'Mentorship · '+b.state,'/growth?tab=Mentors')
  }else if(a==='pulse'){
   await query(`INSERT INTO weekly_pulse(owner,week,mood,load,satisfaction) VALUES($1,${week},$2,$3,$4)
    ON CONFLICT(owner,week) DO UPDATE SET mood=$2,load=$3,satisfaction=$4`,[id,score(b.mood),score(b.load),score(b.satisfaction)])
  }else if(a==='feedback'){
   check(['Culture','Workload','Leadership','Other'].includes(b.topic))
   await query('INSERT INTO voice_notes(topic,message) VALUES($1,$2)',[b.topic,text(b.message,1500)])
  }else if(a==='review'){
   check(role==='Admin','Access denied.',403)
   await changed('UPDATE voice_notes SET response=$1 WHERE id=$2 RETURNING id',[text(b.response,600),uuid(b.id)])
  }else if(a==='report'){
   const entry={from:'Employee',message:text(b.message,2500),at:new Date()}
   await changed(`INSERT INTO staff_concerns(reporter,handler,thread) SELECT $1,id,$3 FROM users
    WHERE id=$2 AND id<>$1 AND role='Admin' AND upper(status)='ACTIVE' RETURNING id`,[id,b.handler,JSON.stringify([entry])])
   await alert(b.handler,'A private message needs your attention','/wellbeing?tab=Confidential')
  }else if(a==='reply'){
   const c=await changed("SELECT * FROM staff_concerns WHERE id=$1 AND (reporter=$2 OR (handler=$2 AND $3='Admin')) FOR UPDATE",[uuid(b.id),id,role])
   const own=c.reporter===id
   check(own?['Open','Resolved'].includes(b.state):['In review','Resolved'].includes(b.state))
   const entry={from:own?'Employee':'Administrator',message:text(b.message,2500),at:new Date()}
   await query('UPDATE staff_concerns SET state=$2,thread=thread||$3::jsonb WHERE id=$1',[b.id,b.state,JSON.stringify([entry])])
   await alert(own?c.handler:c.reporter,'You have a private reply','/wellbeing?tab=Confidential')
  }else check(false)
  await db.query('COMMIT')
  if(targets.length)global.dayflowSignal?.(tenant(),targets)
  res.json({ok:true})
 }catch(e){
  await db.query('ROLLBACK')
  if(e.client)return res.status(e.client).json({message:e.message})
  if(e.code==='23505')return res.status(409).json({message:'A mentorship already exists.'})
  if(['22P02','22003'].includes(e.code))return res.status(400).json({message:'Invalid selection.'})
  throw e
 }finally{db.release()}
}))
export default router
