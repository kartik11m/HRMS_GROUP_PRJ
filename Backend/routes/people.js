import {Router} from 'express'
import multer from 'multer'
import pool from '../db/db.js'
import {tenant} from '../db/tenant.js'
import {authorizeRoles} from '../middleware/auth.middleware.js'

const router=Router()
const admin=authorizeRoles('Admin')
const run=fn=>(req,res,next)=>fn(req,res).catch(next)
const invalid=(res,message)=>res.status(400).json({message})
const dateOK=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
const monthOK=m=>typeof m==='string'&&dateOK(m+'-01')
const upload=multer({limits:{fileSize:3*1024*1024,files:1,fields:5}}).single('pdf')

router.get('/search',run(async(req,res)=>{
 const q=String(req.query.q||'').trim().slice(0,80)
 if(!q)return res.json([])
 const {rows}=await pool.query(`(SELECT id,fullname AS label,'Person' AS kind FROM users
 WHERE upper(status)='ACTIVE' AND strpos(lower(fullname),lower($1))>0 ORDER BY fullname LIMIT 6)
 UNION ALL (SELECT t.id,t.title,'Task' FROM tasks t JOIN users u ON u.id=t.assigned_to
 WHERE strpos(lower(t.title),lower($1))>0 AND ($2='Admin' OR t.assigned_to=$3 OR ($2='Manager' AND u.manager_id=$3))
 ORDER BY t.id DESC LIMIT 6)`,[q,req.user.role,req.user.id])
 res.json(rows)
}))

router.get('/overview',run(async(req,res)=>{
 const {id,role}=req.user
 const {date,month}=req.query
 if(!dateOK(date)||!monthOK(month))return invalid(res,'Choose a valid date.')
 const isAdmin=role==='Admin'
 const [company,members,documents,summary]=await Promise.all([
  pool.query(`SELECT w.name,s.departments,s.titles,s.currency,
   EXISTS(SELECT FROM public.enrollments WHERE workspace=w.workspace AND invite AND expires>now()) AS invited
   FROM public.workspaces w LEFT JOIN organization_setup s ON true WHERE w.workspace=$1`,[tenant()]),
  pool.query(`SELECT u.id,u.fullname,u.department,u.job_title,
   CASE WHEN u.id=$1 THEN u.phone END AS phone,
   CASE WHEN u.id=$1 OR $2='Admin' THEN m.leave_days END AS leave_days,
   m.acknowledged,a.arrival,a.departure
   FROM users u LEFT JOIN member_setup m ON m.owner=u.id
   LEFT JOIN day_attendance a ON a.owner=u.id AND a.workday=$3
   WHERE u.id=$1 OR (upper(u.status)='ACTIVE' AND ($2='Admin' OR ($2='Manager' AND u.manager_id=$1)))
   ORDER BY u.fullname`,[id,role,date]),
  pool.query(`SELECT d.id,d.owner,d.kind,d.period,d.uploaded,d.amount,d.currency,u.fullname FROM personnel_documents d
   JOIN users u ON u.id=d.owner WHERE d.owner=$1 OR ($2 AND (kind='Onboarding' OR period=$3)) ORDER BY uploaded DESC`,[id,isAdmin,month]),
  isAdmin?pool.query(`SELECT (SELECT count(*)::int FROM applications) AS applicants,
   (SELECT count(*)::int FROM jobs) AS jobs,
   (SELECT count(*)::int FROM promotion_applications WHERE lower(status)='pending') AS approvals`):null
 ])
 res.json({company:company.rows[0],members:members.rows,documents:documents.rows,summary:summary?.rows[0],id,role})
}))

router.put('/organization',admin,run(async(req,res)=>{
 const {name,departments,titles,currency}=req.body
 const valid=s=>typeof s==='string'&&s.trim()&&s.length<=80&&!/[\r\n]/.test(s)
 if(!valid(name)||!['INR','USD','GBP','EUR','CAD','AUD','AED'].includes(currency)||
 ![departments,titles].every(a=>Array.isArray(a)&&a.length&&a.length<=100&&a.every(valid)))return invalid(res,'Enter a company name, departments and job titles (80 characters each).')
 await pool.query(`WITH changed AS (UPDATE public.workspaces SET name=$1 WHERE workspace=$2)
 INSERT INTO organization_setup(departments,titles,currency) VALUES($3,$4,$5)
 ON CONFLICT(singleton) DO UPDATE SET departments=excluded.departments,titles=excluded.titles,currency=excluded.currency`,
 [name.trim(),tenant(),departments,titles,currency])
 res.json({ok:true})
}))
router.put('/member',admin,run(async(req,res)=>{
 const {id,department,title,leave}=req.body
 if(!Number.isInteger(id)||!(leave===null||(Number.isFinite(leave)&&leave>=0&&leave<=366)))return invalid(res,'Check the member and remaining leave days.')
 const result=await pool.query(`WITH changed AS (
 UPDATE users SET department=$2,job_title=$3,designation=$3 FROM organization_setup
 WHERE id=$1 AND $2=ANY(departments) AND $3=ANY(titles) RETURNING id)
 INSERT INTO member_setup(owner,leave_days) SELECT id,$4 FROM changed
 ON CONFLICT(owner) DO UPDATE SET leave_days=excluded.leave_days`,[id,department,title,leave])
 if(!result.rowCount)return invalid(res,'Save the company setup and choose an existing department and title.')
 res.json({ok:true})
}))
router.put('/profile',run(async(req,res)=>{
 const {phone,fullname}=req.body
 if(typeof fullname!=='string'||!fullname.trim()||fullname.length>100||typeof phone!=='string'||!/^\+?[\d ()-]{7,24}$/.test(phone)||phone.replace(/\D/g,'').length<7)return invalid(res,'Check your name and phone number.')
 await pool.query('UPDATE users SET fullname=$1,phone=$2 WHERE id=$3',[fullname.trim(),phone,req.user.id])
 res.json({ok:true})
}))
router.put('/acknowledge',run(async(req,res)=>{
 await pool.query('INSERT INTO member_setup(owner,acknowledged) VALUES($1,true) ON CONFLICT(owner) DO UPDATE SET acknowledged=true',[req.user.id])
 res.json({ok:true})
}))
router.post('/clock',run(async(req,res)=>{
 const {date,action}=req.body
 if(!dateOK(date)||Math.abs(Date.now()-Date.parse(date)-43200000)>26*3600000||!['in','out'].includes(action))return invalid(res,'Check your device date.')
 const r=await pool.query(action==='in'?'INSERT INTO day_attendance(owner,workday) VALUES($1,$2) ON CONFLICT DO NOTHING':
 'UPDATE day_attendance SET departure=now() WHERE owner=$1 AND workday=$2 AND departure IS NULL',[req.user.id,date])
 if(!r.rowCount)return res.status(409).json({message:'Attendance already changed. Refresh the page.'})
 res.json({ok:true})
}))
router.post('/documents',(req,res,next)=>upload(req,res,e=>e?invalid(res,'Choose one PDF under 3 MB.'):next()),run(async(req,res)=>{
 const pdf=req.file?.buffer
 if(!pdf||pdf.subarray(0,5).toString()!=='%PDF-')return invalid(res,'Choose a PDF under 3 MB.')
 const {kind,period,amount,owner}=req.body
 if(kind==='Payslip'){
  if(req.user.role!=='Admin')return res.sendStatus(403)
  if(!monthOK(period)||typeof amount!=='string'||!/^\d{1,10}(\.\d{1,2})?$/.test(amount)||!Number.isSafeInteger(Number(owner)))return invalid(res,'Check employee, pay month and net amount.')
  const r=await pool.query(`INSERT INTO personnel_documents(owner,kind,period,amount,currency,content)
   SELECT u.id,'Payslip',$2,$3,s.currency,$4 FROM users u CROSS JOIN organization_setup s WHERE u.id=$1
   ON CONFLICT DO NOTHING`,[owner,period,amount,pdf])
  if(!r.rowCount)return invalid(res,'Check company setup and employee. Only one payslip per person per month is allowed.')
 }else{
  await pool.query(`INSERT INTO personnel_documents(owner,kind,period,content) VALUES($1,'Onboarding','',$2)
   ON CONFLICT(owner,kind,period) DO UPDATE SET content=excluded.content,uploaded=now()`,[req.user.id,pdf])
 }
 res.status(201).json({ok:true})
}))
router.get('/documents/:id',run(async(req,res)=>{
 const {rows:[file]}=await pool.query('SELECT content,kind FROM personnel_documents WHERE id=$1 AND (owner=$2 OR $3)',[req.params.id,req.user.id,req.user.role==='Admin'])
 if(!file)return res.sendStatus(404)
 res.attachment(file.kind+'.pdf').send(file.content)
}))
export default router
