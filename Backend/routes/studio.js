import {Router} from 'express'
import pool from '../db/db.js'
import {tenant} from '../db/tenant.js'
import {authorizeRoles} from '../middleware/auth.middleware.js'
import {answer} from './assistant.js'
const router=Router()
const run=fn=>(req,res,next)=>fn(req,res).catch(next)
const invalid=(res,message)=>res.status(400).json({message})
const palettes=['Violet','Ocean','Forest','Berry','Clay']
const short=(s,n)=>typeof s==='string'&&s.length<=n&&!!s.trim()
async function brand(){
 const {rows:[row]}=await pool.query(`SELECT w.name,coalesce(b.palette,'Violet') palette,coalesce(b.logo,'') logo,
  coalesce(b.tagline,'') tagline,coalesce(b.answers,'[]'::jsonb) answers FROM public.workspaces w LEFT JOIN workspace_brand b ON true WHERE w.workspace=$1`,[tenant()])
 return row
}
router.get('/brand',run(async(req,res)=>res.json(await brand())))
router.put('/brand',authorizeRoles('Admin'),run(async(req,res)=>{
 const {name,logo,palette,tagline,answers}=req.body||{}
 if(!short(name,80)||/[\r\n]/.test(name)||!palettes.includes(palette)||typeof tagline!=='string'||tagline.length>120||
  !Array.isArray(answers)||answers.length>12||answers.some(v=>!short(v?.question,140)||!short(v?.answer,650))||
  Buffer.byteLength(JSON.stringify(answers))>30000)return invalid(res,'Check the name, colors and FAQ fields.')
 if(typeof logo!=='string'||logo.length>52000)return invalid(res,'Choose a smaller logo.')
 if(logo){
  const bytes=Buffer.from(logo.slice(22),'base64')
  if(!/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(logo)||bytes.length<32||bytes.subarray(0,16).toString('hex')!=='89504e470d0a1a0a0000000d49484452'||bytes.readUInt32BE(16)>160||bytes.readUInt32BE(20)>160)return invalid(res,'Choose a valid logo.')
 }
 await pool.query(`WITH org AS (UPDATE public.workspaces SET name=$1 WHERE workspace=$2),
 log AS (INSERT INTO audit_events(actor,action) VALUES($3,'Updated company branding and FAQs'))
 INSERT INTO workspace_brand(palette,logo,tagline,answers) VALUES($4,$5,$6,$7)
 ON CONFLICT(singleton) DO UPDATE SET palette=excluded.palette,logo=excluded.logo,tagline=excluded.tagline,answers=excluded.answers`,
 [name.trim(),tenant(),req.user.id,palette,logo,tagline.trim(),JSON.stringify(answers)])
 res.json(await brand())
}))
const requests=new Map()
setInterval(()=>requests.clear(),60000).unref()
router.post('/ask',run(async(req,res)=>{
 const key=tenant()+':'+req.user.id
 const count=(requests.get(key)||0)+1
 requests.set(key,count)
 if(count>40)return res.status(429).json({message:'Please wait a minute before asking again.'})
 const {question,date}=req.body||{}
 if(!short(question,350)||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||Math.abs(Date.now()-Date.parse(date)-43200000)>27*3600000)return invalid(res,'Check the question and your local date.')
 const {rows}=await pool.query('SELECT answers FROM workspace_brand')
 res.json(await answer(req.user,question,date,rows[0]?.answers||[]))
}))

// A fixed, current roster makes comparisons independent of access changes in prior months.
const roster=`SELECT id,coalesce(nullif(trim(department),''),'Unassigned') AS dept,coalesce(date_of_joining,created_at::date) AS joined
 FROM users WHERE upper(status)='ACTIVE' AND ($2='Admin' OR manager_id=$1)`
router.get('/insights',authorizeRoles('Admin','Manager'),run(async(req,res)=>{
 const {id,role}=req.user
 const {period,dept=''}=req.query
 if(typeof period!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(period)||typeof dept!=='string'||dept.length>100)return invalid(res,'Choose a month and department.')
 const args=[id,role,period+'-01',dept]
 const scope=`WITH roster AS (${roster}), team AS (SELECT * FROM roster WHERE $4='' OR dept=$4),
 months AS (SELECT d::date AS first,(d+interval '1 month')::date AS finish FROM generate_series($3::timestamp-interval '5 months',$3::timestamp,interval '1 month') d)`
 const query=async sql=>(await pool.query(scope+sql,args)).rows
 const [trend,departments,totals,pay]=await Promise.all([
 query(`SELECT to_char(first,'YYYY-MM') AS period,
  (SELECT count(*)::int FROM team WHERE joined>=first AND joined<finish) AS joined,
  (SELECT count(*)::int FROM day_attendance a JOIN team t ON t.id=a.owner WHERE workday>=first AND workday<finish AND departure IS NOT NULL) AS shifts,
  (SELECT coalesce(round(sum(extract(epoch FROM departure-arrival))/3600,1),0)::float FROM day_attendance a JOIN team t ON t.id=a.owner WHERE workday>=first AND workday<finish) AS hours,
  (SELECT count(*)::int FROM tasks k JOIN team t ON t.id=k.assigned_to WHERE k.created_at>=first AND k.created_at<finish) AS assigned,
  (SELECT count(*)::int FROM tasks k JOIN team t ON t.id=k.assigned_to WHERE k.created_at>=first AND k.created_at<finish AND k.status='completed') AS completed,
  (SELECT count(*)::int FROM appreciations a JOIN team t ON t.id=a.recipient_id WHERE a.created_at>=first AND a.created_at<finish) AS praise,
  (SELECT count(*)::int FROM hr_requests h JOIN team t ON t.id=h.owner CROSS JOIN LATERAL generate_series(greatest(h.starts,first)::timestamp,least(h.ends,finish-1)::timestamp,interval '1 day') d
    WHERE h.status='Approved' AND h.kind IN ('Paid','Unpaid') AND h.starts<finish AND h.ends>=first AND extract(isodow FROM d)<=5) AS leave
 FROM months ORDER BY first`),
 query(`SELECT dept,count(*)::int AS members FROM roster GROUP BY dept ORDER BY members DESC,dept`),
 query(`SELECT (SELECT count(*)::int FROM team) AS members,
  (SELECT count(*)::int FROM tasks k JOIN team t ON t.id=k.assigned_to WHERE k.status<>'completed' AND due_date<current_date) AS overdue,
  (SELECT count(*)::int FROM hr_reviews h JOIN team t ON t.id=h.owner WHERE h.acknowledged IS NULL) AS open_reviews,
  (SELECT count(*)::int FROM hr_requests h JOIN team t ON t.id=h.owner WHERE h.status='Pending') AS requests`),
 role==='Admin'?query(`SELECT p.currency,sum(p.amount)::text AS net,count(*)::int AS issued FROM personnel_documents p JOIN team t ON t.id=p.owner
  WHERE p.kind='Payslip' AND p.period=to_char($3::timestamp,'YYYY-MM') GROUP BY p.currency ORDER BY p.currency`):undefined
 ])
 res.json({trend,departments,totals:totals[0],pay,scope:role==='Admin'?'Organization':'Direct reports',dept,period})
}))
export default router
