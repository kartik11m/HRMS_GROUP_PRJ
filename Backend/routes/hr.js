import {Router} from 'express'
import PDFDocument from 'pdfkit'
import pool from '../db/db.js'
import {tenant,digest} from '../db/tenant.js'

const router=Router()
function check(ok,message='Access denied.',status=403){
 if(!ok)throw Object.assign(new Error(message),{http:status})
}
const valid=(ok,message)=>check(ok,message,400)
const conflict=(ok,message='This record changed. Refresh and try again.')=>check(ok,message,409)
const date=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
const month=m=>typeof m==='string'&&date(m+'-01')
const text=(v,max=1500)=>{
 valid(typeof v==='string'&&v.trim()&&v.length<=max,'Enter a value up to '+max+' characters.')
 return v.trim()
}
function businessDays(start,end){
 let n=0
 for(let t=Date.parse(start);t<=Date.parse(end);t+=86400000)if(new Date(t).getUTCDay()%6)n++
 return n
}
const lastDay=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).toISOString().slice(0,10)
const scope="(u.id=$1 OR $2='Admin' OR ($2='Manager' AND u.manager_id=$1))"
async function preview(db,period,only=null){
 const first=period+'-01',last=lastDay(period),working=businessDays(first,last)
 const {rows}=await db.query(`SELECT r.*,u.fullname,s.currency AS current_currency,
  EXISTS(SELECT FROM personnel_documents WHERE owner=u.id AND kind='Payslip' AND period=$1) AS issued,
  EXISTS(SELECT FROM hr_requests WHERE owner=u.id AND status='Pending' AND starts<=$3 AND ends>=$2) AS pending,
  EXISTS(SELECT FROM day_attendance WHERE owner=u.id AND workday BETWEEN $2 AND $3 AND departure IS NULL) AS open_shift,
  (SELECT count(*)::int FROM hr_requests h CROSS JOIN LATERAL generate_series(greatest(starts,$2::date)::timestamp,least(ends,$3::date)::timestamp,interval '1 day') d
    WHERE h.owner=u.id AND status='Approved' AND kind='Unpaid' AND extract(isodow FROM d)<=5) AS unpaid
  FROM hr_rates r JOIN users u ON u.id=r.owner CROSS JOIN organization_setup s
  WHERE upper(u.status)='ACTIVE' AND r.effective=(SELECT max(x.effective) FROM hr_rates x WHERE x.owner=r.owner AND x.effective<=$1) AND ($4::int IS NULL OR r.owner=$4) ORDER BY u.fullname`,[period,first,last,only])
 return rows.filter(r=>!r.issued).map(r=>{
  const cents=v=>Math.round(Number(v)*100)
  const loss=Math.round(cents(r.salary)*r.unpaid/working)
  const net=(cents(r.salary)+cents(r.allowance)-cents(r.deduction)-loss)/100
  const block=r.pending?'Pending requests':r.open_shift?'Open shift':r.currency!==r.current_currency?'Update currency':net<0?'Negative net pay':''
  const item={...r,working,period,loss:loss/100,net,block}
  return {...item,version:digest(JSON.stringify(item))}
 })
}
function payslip(item,company){
 return new Promise((resolve,reject)=>{
  const pdf=new PDFDocument({size:'A4',margin:52}),buffers=[]
  pdf.on('data',c=>buffers.push(c)).on('error',reject).on('end',()=>resolve(Buffer.concat(buffers)))
  pdf.fillColor('#6345cf').fontSize(16).text('DAYFLOW     /     '+item.period)
  pdf.moveDown().fillColor('#20233b').fontSize(25).text(company).moveDown(.35).fontSize(17).text('Payslip for '+item.fullname+'  (#'+item.owner+')')
  pdf.moveDown().fontSize(12).text(item.working+' working days   /   '+item.unpaid+' approved unpaid days').moveDown()
  for(const [label,key] of [['Monthly salary','salary'],['Allowance','allowance'],['Unpaid leave deduction','loss'],['Other deductions','deduction'],['Net pay','net']]){
   pdf.moveDown().fillColor(key==='net'?'#6345cf':'#23233e').fontSize(key==='net'?18:13).text(label+'      '+item.currency+' '+Number(item[key]).toFixed(2))
  }
  pdf.moveDown(3).fontSize(10).text('Issued '+new Date().toISOString().slice(0,10)+'   |   Payroll statement. Contact your administrator for adjustments.')
  pdf.end()
 })
}
function transaction(fn){
 return async(req,res,next)=>{
  let db
  try{
   db=await pool.connect()
   await db.query('BEGIN')
   const data=await fn(req,db)
   await db.query('COMMIT')
   res.json(data||{ok:true})
  }catch(e){
   if(db)await db.query('ROLLBACK').catch(()=>{})
   if(e.http)return res.status(e.http).json({message:e.message})
   if(e.code==='23505')return res.status(409).json({message:'That record already exists.'})
   next(e)
  }finally{db?.release()}
 }
}
router.get('/',transaction(async({user:{id,role},query:{period}},db)=>{
 valid(month(period),'Choose a month.')
 const args=[id,role],range=[...args,period+'-01',lastDay(period)]
 const rows=async(sql,params=args)=>(await db.query(sql,params)).rows
 const members=await rows(`SELECT u.id,u.fullname,u.department,CASE WHEN u.id=$1 THEN m.leave_days END AS balance
 FROM users u LEFT JOIN member_setup m ON m.owner=u.id WHERE ${scope} AND upper(u.status)='ACTIVE' ORDER BY u.fullname`)
 const shifts=await rows(`SELECT a.owner,a.workday::text,a.arrival,a.departure FROM day_attendance a JOIN users u ON u.id=a.owner
 WHERE ${scope} AND (a.workday BETWEEN $3 AND $4 OR a.departure IS NULL) ORDER BY a.workday DESC`,range)
 const requests=await rows(`SELECT h.*,h.starts::text AS first,h.ends::text AS last,u.fullname,v.fullname AS reviewer_name
 FROM hr_requests h JOIN users u ON u.id=h.owner LEFT JOIN users v ON v.id=h.reviewer
 WHERE ${scope} AND (h.status='Pending' OR (h.starts<=$4 AND h.ends>=$3)) ORDER BY h.created DESC`,range)
 const reviews=await rows(`SELECT h.*,u.fullname,v.fullname AS reviewer_name FROM hr_reviews h JOIN users u ON u.id=h.owner LEFT JOIN users v ON v.id=h.reviewer WHERE ${scope} ORDER BY h.id DESC`)
 const slips=await rows(`SELECT p.id,p.period,p.amount,p.currency,p.owner,u.fullname,h.breakdown FROM personnel_documents p JOIN users u ON u.id=p.owner
 LEFT JOIN hr_payroll h ON h.owner=p.owner AND h.period=p.period WHERE p.kind='Payslip' AND (p.owner=$1 OR $2='Admin') AND p.period=$3`,[...args,period])
 const [org]=await rows('SELECT currency FROM organization_setup',[])
 return {id,role,period,members,shifts,requests,reviews,slips,currency:org?.currency,
  rates:role==='Admin'?await rows('SELECT DISTINCT ON(owner) * FROM hr_rates WHERE effective<=$1 ORDER BY owner,effective DESC',[period]):[],
  payroll:role==='Admin'?await preview(db,period):[]}
}))

async function lock(db,id){
 const {rows:[u]}=await db.query("SELECT id,manager_id FROM users WHERE id=$1 AND upper(status)='ACTIVE' FOR UPDATE",[id])
 check(u)
 return u
}
async function editable(db,owner,first,last){
 const result=await db.query("SELECT FROM hr_payroll WHERE owner=$1 AND period BETWEEN $2 AND $3",[owner,first.slice(0,7),last.slice(0,7)])
 conflict(!result.rowCount,'Payroll is finalized for this period. Contact your administrator.')
}
export const clock=transaction(async({user:{id},body:{date:day,action}},db)=>{
 valid(date(day)&&['in','out'].includes(action),'Invalid date or action.')
 await lock(db,id)
 const {rows:[open]}=await db.query('SELECT workday::text FROM day_attendance WHERE owner=$1 AND departure IS NULL ORDER BY workday DESC LIMIT 1',[id])
 if(action==='in'){
  valid(Math.abs(Date.now()-Date.parse(day)-43200000)<=26*3600000,'Check your device date.')
  conflict(!open,'Check out of the previous shift first.')
  await editable(db,id,day,day)
  const blocked=await db.query("SELECT FROM hr_requests WHERE owner=$1 AND status IN ('Pending','Approved') AND kind!='Correction' AND $2 BETWEEN starts AND ends AND extract(isodow FROM $2::date)<=5",[id,day])
  conflict(!blocked.rowCount,'This date has a leave request.')
  await db.query('INSERT INTO day_attendance(owner,workday) VALUES($1,$2)',[id,day])
 }else{
  conflict(open&&open.workday===day,'Select your open shift in HR center.')
  await db.query('UPDATE day_attendance SET departure=now() WHERE owner=$1 AND workday=$2',[id,day])
 }
})

router.post('/',transaction(async({user:{id,role},body:b},db)=>{
 const {action,period}=b
 const admin=role==='Admin'
 const supervises=u=>u.id!==id&&(admin||(role==='Manager'&&u.manager_id===id))
 if(action==='request'){
  const {kind,first,last}=b
  valid(['Paid','Unpaid','Correction'].includes(kind)&&date(first)&&date(last)&&first<=last&&Date.parse(last)-Date.parse(first)<=365*86400000,'Select a valid range within one year.')
  const correction=kind==='Correction'
  const days=correction?0:businessDays(first,last)
  const arrival=correction?new Date(b.arrival):null,departure=correction?new Date(b.departure):null
  if(correction)valid(first===last&&arrival<departure&&departure<=new Date()&&departure-arrival<=86400000&&Math.abs(+arrival-Date.parse(first)-43200000)<=26*3600000,'Choose an elapsed shift of at most 24 hours.')
  else valid(days>0,'Include at least one weekday.')
  await lock(db,id)
  await editable(db,id,first,last)
  const overlap=await db.query(`SELECT FROM hr_requests WHERE owner=$1 AND starts<=$3 AND ends>=$2 AND
   (status='Pending' OR (status='Approved' AND kind!='Correction'))`,[id,first,last])
  conflict(!overlap.rowCount,'Dates overlap another request.')
  if(!correction){
   const shifts=await db.query('SELECT FROM day_attendance WHERE owner=$1 AND workday BETWEEN $2 AND $3 AND extract(isodow FROM workday)<=5',[id,first,last])
   conflict(!shifts.rowCount,'Leave overlaps recorded attendance.')
  }
  if(kind==='Paid'){
   const balance=await db.query("SELECT FROM member_setup WHERE owner=$1 AND leave_days >= $2 + (SELECT coalesce(sum(days),0) FROM hr_requests WHERE owner=$1 AND kind='Paid' AND status='Pending')",[id,days])
   conflict(balance.rowCount,'Insufficient available paid leave. Check pending requests or contact HR.')
  }
  await db.query('INSERT INTO hr_requests(owner,kind,starts,ends,days,arrival,departure,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,kind,first,last,days,arrival,departure,text(b.reason,500)])
 }else if(action==='decide'){
  const {rows:[r]}=await db.query('SELECT *,starts::text AS first,ends::text AS last FROM hr_requests WHERE id=$1 FOR UPDATE',[b.id])
  check(r)
  const member=await lock(db,r.owner)
  const cancel=b.status==='Cancelled'
  check(cancel?r.owner===id:supervises(member))
  valid(['Approved','Declined','Cancelled','Reversed'].includes(b.status),'Invalid decision.')
  if(b.status==='Reversed'){
   conflict(r.status==='Approved'&&r.kind!=='Correction')
   await editable(db,r.owner,r.first,r.last)
   if(r.kind==='Paid')await db.query('UPDATE member_setup SET leave_days=leave_days+$2 WHERE owner=$1',[r.owner,r.days])
  }else conflict(r.status==='Pending')
  if(b.status==='Approved'){
   await editable(db,r.owner,r.first,r.last)
   if(r.kind==='Paid'){
    const changed=await db.query('UPDATE member_setup SET leave_days=leave_days-$2 WHERE owner=$1 AND leave_days>=$2',[r.owner,r.days])
    conflict(changed.rowCount,'Insufficient remaining leave.')
   }
   if(r.kind==='Correction')await db.query(`INSERT INTO day_attendance(owner,workday,arrival,departure) VALUES($1,$2,$3,$4)
    ON CONFLICT(owner,workday) DO UPDATE SET arrival=excluded.arrival,departure=excluded.departure`,[r.owner,r.first,r.arrival,r.departure])
  }
  await db.query('UPDATE hr_requests SET status=$2,reviewer=$3,response=$4,decided=now() WHERE id=$1',[r.id,b.status,id,b.response?.trim()?text(b.response,500):null])
 }else if(action==='goals'){
  const u=await lock(db,b.owner)
  check(supervises(u))
  await db.query('INSERT INTO hr_reviews(owner,cycle,goals,reviewer) VALUES($1,$2,$3,$4)',[u.id,text(b.cycle,60),text(b.goals),id])
 }else if(['reflect','publish','ack'].includes(action)){
  const {rows:[r]}=await db.query('SELECT * FROM hr_reviews WHERE id=$1 FOR UPDATE',[b.id])
  check(r)
  if(action==='publish'){
   check(supervises(await lock(db,r.owner)))
   conflict(!r.rating&&r.reflection,'A self-assessment is required before publishing.')
   valid(Number.isInteger(b.rating)&&b.rating>=1&&b.rating<=5,'Select a rating.')
   await db.query('UPDATE hr_reviews SET rating=$2,feedback=$3,reviewer=$4 WHERE id=$1',[r.id,b.rating,text(b.feedback),id])
  }else{
   check(r.owner===id)
   if(action==='ack'){
    conflict(r.rating&&!r.acknowledged)
    await db.query('UPDATE hr_reviews SET acknowledged=now() WHERE id=$1',[r.id])
   }else{
    conflict(!r.rating)
    valid(Number.isInteger(b.progress)&&b.progress>=0&&b.progress<=100,'Progress must be 0–100.')
    await db.query('UPDATE hr_reviews SET progress=$2,reflection=$3 WHERE id=$1',[r.id,b.progress,text(b.reflection)])
   }
  }
 }else if(action==='rate'){
  check(admin)
  await lock(db,b.owner)
  valid(month(b.effective)&&[b.salary,b.allowance,b.deduction].every(n=>typeof n==='string'&&/^\d{1,9}(\.\d{1,2})?$/.test(n))&&Number(b.salary)>0,'Check the start month and pay amounts.')
  await editable(db,b.owner,b.effective+'-01',b.effective+'-01')
  const changed=await db.query(`INSERT INTO hr_rates(owner,currency,salary,allowance,deduction,effective)
   SELECT $1,currency,$2,$3,$4,$5 FROM organization_setup
   ON CONFLICT(owner,effective) DO UPDATE SET currency=excluded.currency,salary=excluded.salary,allowance=excluded.allowance,deduction=excluded.deduction,effective=excluded.effective`,[b.owner,b.salary,b.allowance,b.deduction,b.effective])
  conflict(changed.rowCount,'Set the company currency first.')
 }else if(action==='issue'){
  check(admin)
  valid(month(period)&&period<new Date(Date.now()-12*3600000).toISOString().slice(0,7),'Only completed months can be finalized.')
  await lock(db,b.owner)
  const [item]=await preview(db,period,b.owner)
  conflict(item&&!item.block&&item.version===b.version,'Preview changed or blocked. Refresh before issuing.')
  const {rows:[org]}=await db.query('SELECT name FROM public.workspaces WHERE workspace=$1',[tenant()])
  const pdf=await payslip(item,org.name)
  await db.query('INSERT INTO hr_payroll(owner,period,breakdown,issued_by) VALUES($1,$2,$3,$4)',[b.owner,period,item,id])
  await db.query("INSERT INTO personnel_documents(owner,kind,period,amount,currency,content) VALUES($1,'Payslip',$2,$3,$4,$5)",[b.owner,period,item.net,item.currency,pdf])
 }else valid(false,'Unknown action.')
 await db.query("INSERT INTO audit_events(actor,action,subject) VALUES($1,$2,$3)",[id,'HR '+action,b.owner||id])
}))
export default router
