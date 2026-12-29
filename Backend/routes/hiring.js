import {Router} from 'express'
import multer from 'multer'
import jwt from 'jsonwebtoken'
import pool,{rootPool} from '../db/db.js'
import {tenant,scoped} from '../db/tenant.js'
import {authenticate,authorizeRoles} from '../middleware/auth.middleware.js'
import {mailer} from '../operations.js'
// Do not share the public application quota with employee login.
const attempts=new Map()
setInterval(()=>attempts.clear(),15*60*1000).unref()
function limit(req,res,next){
 const client=process.env.RENDER_EXTERNAL_URL?req.get('x-forwarded-for')?.split(',').at(-1).trim():null
 const key=tenant()+':'+(client||req.ip)+':'+req.route.path
 const count=(attempts.get(key)||0)+1
 attempts.set(key,count)
 if(count>(req.path.endsWith('/link')?6:50))return res.status(429).json({message:'Please try again in 15 minutes.'})
 next()
}

const router=Router(),admin=authorizeRoles('Admin')
const check=(ok,message,status=400)=>{if(!ok)throw Object.assign(Error(message),{status})}
const run=fn=>async(req,res,next)=>{
 try{await fn(req,res,next)}catch(e){
  if(e.status)return res.status(e.status).json({message:e.message})
  console.error('Hiring request failed',e.code)
  res.status(500).json({message:'Recruitment is unavailable. Refresh before retrying.'})
 }
}
const clean=(v,n,optional=false)=>{
 const s=typeof v==='string'?v.trim():''
 check((s||optional)&&s.length<=n,'Check required fields and their length.')
 return s
}
const emailOf=v=>{
 const email=clean(v,100).toLowerCase()
 check(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email),'Enter a valid email.')
 return email
}
const one=async(sql,args=[])=>(await pool.query(sql,args)).rows[0]
const company=()=>one(`SELECT w.name,substr(md5(w.workspace),1,16) slug,b.logo,b.tagline,b.palette
 FROM public.workspaces w LEFT JOIN workspace_brand b ON true WHERE w.workspace=$1`,[tenant()])
const sign=(audience,data)=>jwt.sign({org:tenant(),...data},process.env.JWT_SECRET,{audience,expiresIn:'30d'})
function read(token,audience){
 try{
  const claims=jwt.verify(token,process.env.JWT_SECRET,{audience})
  if(claims.org===tenant())return claims
 }catch{/* Expired or invalid link */}
 check(false,'This link is invalid or expired. Request a fresh link.',403)
}
async function notify(a,org){
 try{
  const token=sign('candidate',{id:a.id,email:a.email})
  const url=process.env.FRONTEND_ORIGIN+'/careers/'+org.slug+'#'+token
  const meeting=a.status==='INTERVIEW'&&a.hiring?.meeting
  const stage=a.status==='APPLIED'?'Application received':a.status==='INTERVIEW'?'Interview scheduled':a.status==='OFFER'?'Offer available':'Application update'
  await mailer().sendMail({from:process.env.SMTP_FROM,to:a.email,subject:stage+' · '+org.name,
   text:stage+' for '+a.title+' at '+org.name+'.'+(meeting?'\nInterview time: '+new Date(meeting.date).toUTCString():'')+'\n\nView your status and next steps using this private link. It expires in 30 days. Do not forward it.\n'+url})
  return true
 }catch{return false}
}
const upload=multer({limits:{files:1,fileSize:2*1024*1024,fields:8,fieldSize:10000}}).single('resume')
const pdf=(req,res,next)=>upload(req,res,e=>e?res.status(400).json({message:'Upload one PDF up to 2 MB.'}):next())
async function transaction(fn){
 const db=await pool.connect()
 try{
  await db.query('BEGIN')
  const result=await fn(db)
  await db.query('COMMIT')
  return result
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e}
 finally{db.release()}
}
const columns='id,title,location,experience,salary,description,created_at,visibility'
const candidate=`SELECT a.id,a.job_id,a.name,a.email,a.created_at,a.status,a.hiring,j.title,
 EXISTS(SELECT FROM hiring_files WHERE candidate=a.id) AS pdf FROM applications a JOIN jobs j ON a.job_id=j.id`
async function apply(req,res){
 const {body,file,user}=req
 const email=emailOf(user?user.email:body.email),name=clean(user?user.fullname:body.name,100)
 const letter=clean(body.letter,2500,true)
 check(user||file,'Please attach your résumé.')
 if(file)check(file.buffer.subarray(0,5).toString()==='%PDF-'&&file.buffer.includes('%%EOF'),'Upload a valid PDF.')
 const org=await company()
 const ref=!user&&body.referral?read(body.referral,'referral'):null
 if(ref)check(String(ref.job)===req.params.job,'Referral is for a different opening.')
 const a=await transaction(async db=>{
  const {rows:[job]}=await db.query('SELECT * FROM jobs WHERE id=$1 FOR UPDATE',[req.params.job])
  check(job&&(job.visibility==='Public'||(user&&job.visibility==='Internal')),'This role is unavailable.',404)
  const {rowCount}=await db.query('SELECT id FROM applications WHERE job_id=$1 AND lower(email)=$2',[job.id,email])
  if(rowCount)return null
  const hiring={letter,source:user?'Internal':ref?'Referral':'Careers',referrer:ref?.name,owner:user?.id}
  const {rows:[row]}=await db.query('INSERT INTO applications(job_id,name,email,hiring) VALUES($1,$2,$3,$4) RETURNING id,email,status',[job.id,name,email,hiring])
  if(file)await db.query('INSERT INTO hiring_files VALUES($1,$2)',[row.id,file.buffer])
  return {...row,title:job.title}
 })
 if(!a)return res.status(409).json({message:'If you already applied, request a tracking link using your email.'})
 res.status(201).json({sent:await notify(a,org)})
}

router.use('/careers/:slug',run(async(req,res,next)=>{
 const {rows:[org]}=await rootPool.query('SELECT workspace FROM public.workspaces WHERE substr(md5(workspace),1,16)=$1',[req.params.slug])
 check(org,'Careers page not found.',404)
 scoped(org.workspace,next)
}))
router.get('/careers/:slug',run(async(req,res)=>{
 const {rows:jobs}=await pool.query('SELECT '+columns+" FROM jobs WHERE visibility='Public' ORDER BY id DESC")
 res.json({org:await company(),jobs})
}))
router.post('/careers/:slug/apply/:job',limit,pdf,run(apply))
router.post('/careers/:slug/link',limit,run(async(req,res)=>{
 const email=emailOf(req.body.email)
 const {rows}=await pool.query(candidate+' WHERE lower(a.email)=$1 ORDER BY a.id DESC LIMIT 10',[email])
 const org=await company()
 res.json({ok:true})
 for(const row of rows)await notify(row,org)
}))
router.post('/careers/:slug/status',limit,run(async(req,res)=>{
 const {id,email}=read(req.body.token,'candidate')
 const choice=req.body.choice
 if(choice){
  check(['ACCEPTED','DECLINED'].includes(choice),'Invalid response.')
  const updated=await one("UPDATE applications SET status=$1 WHERE id=$2 AND email=$3 AND status='OFFER' AND hiring ? 'offer' RETURNING id",[choice,id,email])
  check(updated,'This offer has changed. Refresh to see its status.',409)
 }
 const a=await one(candidate+' WHERE a.id=$1 AND a.email=$2',[id,email])
 check(a,'Application unavailable.',404)
 res.json({title:a.title,status:a.status,created_at:a.created_at,meeting:a.status==='INTERVIEW'?a.hiring.meeting:null,
  offer:['OFFER','ACCEPTED','DECLINED','HIRED'].includes(a.status)?a.hiring.offer:null})
}))

router.post('/jobs/:job/apply',authenticate,limit,pdf,run(apply))
router.use('/hiring',authenticate)
router.get('/hiring',run(async(req,res)=>{
 const manager=req.user.role==='Admin'
 const {rows:jobs}=await pool.query('SELECT '+columns+' FROM jobs '+(manager?'':"WHERE visibility!='Closed'")+' ORDER BY id DESC')
 for(const j of jobs)if(j.visibility==='Public')j.referral=sign('referral',{job:j.id,name:req.user.fullname})
 const {rows:people}=manager?await pool.query(candidate+' ORDER BY a.id DESC'):await pool.query("SELECT id,job_id,status FROM applications WHERE hiring->>'owner'=$1",[String(req.user.id)])
 if(manager){
  // Legacy installations used two different interview schemas.
  for(const table of ['interviews','offers','offer_letters']){
   if(!(await one('SELECT to_regclass($1) AS name',[table])).name)continue
   const {rows}=await pool.query('SELECT * FROM '+table+' ORDER BY id DESC')
   const index=new Map(people.map(p=>[p.id,p]))
   for(const row of rows){
    const p=index.get(row.application_id)
    if(!p)continue
    if(table==='interviews'){
     p.legacyMeeting??={date:row.date||[row.interview_date&&new Date(row.interview_date).toISOString().slice(0,10),row.interview_time].join('T'),interviewer:row.interviewer,location:row.mode||row.type}
    }else{
     p.legacyOffer??={salary:row.salary||row.ctc,start:row.joining_date&&new Date(row.joining_date).toISOString().slice(0,10),terms:row.position+' · '+row.status}
     if(table==='offer_letters')p.legacyLetter??=row.id
    }
   }
  }
 }
 res.json({org:await company(),people,jobs})
}))
router.post('/hiring/apply/:job',limit,pdf,run(apply))
router.use('/hiring',admin)
const visibility=v=>{check(['Public','Internal','Closed'].includes(v),'Choose a visibility.');return v}
router.post('/hiring/jobs',run(async(req,res)=>{
 const b=req.body
 const job=await one('INSERT INTO jobs(title,location,experience,salary,description,visibility) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',
 [clean(b.title,100),clean(b.location,100),clean(b.experience,50,true),clean(b.salary,50,true),clean(b.description,5000),visibility(b.visibility)])
 res.json(job)
}))
router.patch('/hiring/jobs/:id',run(async(req,res)=>{
 const row=await one('UPDATE jobs SET visibility=$1 WHERE id=$2 RETURNING id',[visibility(req.body.visibility),req.params.id])
 check(row,'Job not found.',404)
 res.json(row)
}))
router.get('/hiring/resume/:id',run(async(req,res)=>{
 const f=await one('SELECT content FROM hiring_files WHERE candidate=$1',[req.params.id])
 check(f,'File unavailable.',404)
 res.attachment('resume-'+req.params.id+'.pdf').type('application/octet-stream').send(f.content)
}))
router.put('/hiring/notes/:id',run(async(req,res)=>{
 const saved=await one("UPDATE applications SET hiring=jsonb_set(hiring,'{notes}',to_jsonb($1::text)) WHERE id=$2 RETURNING id",[clean(req.body.notes,3000,true),req.params.id])
 check(saved,'Candidate not found.',404)
 res.json({ok:true})
}))
router.patch('/hiring/candidates/:id',run(async(req,res)=>{
 const {id}=req.params,b=req.body
 const a=await one(candidate+' WHERE a.id=$1',[id])
 check(a,'Application unavailable.',404)
 const org=await company()
 if(b.resend)return res.json({sent:await notify(a,org)})
 const stage=b.stage
 check(['APPLIED','REVIEW','INTERVIEW','OFFER','REJECTED','HIRED'].includes(stage),'Invalid stage.')
 check(!['HIRED','DECLINED'].includes(a.status)&&a.status===b.previous,'Refresh the candidate list.',409)
 check(stage!=='HIRED'||a.status==='ACCEPTED','The candidate must accept the offer first.')
 check(a.status!=='ACCEPTED'||stage==='HIRED','This offer was already accepted.')
 const hiring={...a.hiring}
 if(stage==='INTERVIEW'){
  const date=new Date(b.date)
  check(date.getTime()>Date.now(),'Choose a future time.')
  hiring.meeting={date:date.toISOString(),interviewer:clean(b.interviewer,100),location:clean(b.location,300)}
 }
 if(stage==='OFFER'){
  check(/^\d{4}-\d\d-\d\d$/.test(b.start)&&Number.isFinite(Date.parse(b.start)),'Choose a start date.')
  hiring.offer={salary:clean(b.salary,100),start:b.start,terms:clean(b.terms,2500)}
 }
 const updated=await one('UPDATE applications SET status=$1,hiring=$2 WHERE id=$3 AND status=$4 AND hiring=$5 RETURNING id',[stage,hiring,a.id,a.status,a.hiring])
 check(updated,'The application changed. Refresh and try again.',409)
 res.json({sent:await notify({...a,hiring,status:stage},org)})
}))
export default router
