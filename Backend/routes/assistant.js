import pool from '../db/db.js'

// Labelled examples for a local TF-IDF nearest-neighbour classifier.
// Only the selected handler can read records. No question text is stored.
const examples={
 leave:['leave','days off','how many days off do I have left','remaining leave balance','paid leave','available vacation days','PTO balance','days of holiday remaining','request time off','how to apply for leave','vacation'],
 attendance:['clock in','attendance','how many hours have I worked this month','am I checked in','shift','check out','fix my timesheet','correct a shift','work hours'],
 tasks:['tasks','my open assignments','what is due next','overdue deadlines','pending work','what should I work on today','my to do list','assigned tasks'],
 pay:['my latest payslip','payroll','when was my last pay slip','salary statement','download my payslips','paycheck','where can I find my payslip'],
 manager:['my manager','who do I report to','reporting line','supervisor','who approves my leave'],
 meetings:['video meetings','video calls','meetings','what is on my schedule','next meeting','calendar','today agenda','upcoming meetings'],
 reviews:['performance review','goals','my feedback','self assessment','review progress'],
 inbox:['new messages','notifications','unread alerts','inbox','reminders'],
 announcement:['latest announcement','company news','company board','announcements','updates from HR'],
 approvals:['pending approvals','requests awaiting approval','what needs my approval','who requested leave'],
 workforce:['team members checked in','team size','how many employees','headcount','team attendance','workforce analytics','how many checked in today','people working today'],
 recognition:['my recognition','praise','appreciation','kudos','recognition points']
}
const stop=new Set('a an the me i my is do to have are for of on in this show please can could you how what about has there and where when much find get tell give see which who from today please need want'.split(' '))
function features(sentence){
 const terms=(sentence.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>!stop.has(w))
 const out=new Map()
 for(const w of terms){
  out.set(w,2)
  for(let i=0;i<w.length-2;i++)out.set('#'+w.slice(i,i+3),.55)
 }
 return out
}
function train(labels){
 const df=new Map()
 const docs=Object.entries(labels).flatMap(([label,lines])=>lines.map(line=>{
  const terms=features(line)
  for(const k of terms.keys())df.set(k,(df.get(k)||0)+1)
  return {label,terms}
 }))
 function normalize(map){
  let norm=0
  for(const [k,v] of map){
   const weight=v*(1+Math.log((docs.length+1)/((df.get(k)||0)+1)))
   map.set(k,weight);norm+=weight**2
  }
  for(const [k,v] of map)map.set(k,v/Math.sqrt(norm))
  return map
 }
 docs.forEach(d=>normalize(d.terms))
 return sentence=>{
  const q=normalize(features(sentence)),scores=new Map()
  for(const {label,terms} of docs){
   let similarity=0
   for(const [key,v] of terms)similarity+=v*(q.get(key)||0)
   scores.set(label,Math.max(scores.get(label)||0,similarity))
  }
  return [...scores].sort((a,b)=>b[1]-a[1])
 }
}
const classify=train(examples)
export async function answer(user,question,date,faq){
 const {id,role}=user
 const lead=['Manager','Admin'].includes(role)
 const [[topic,score],second]=classify(question)
 const [match,confidence]=faq.length?train(Object.fromEntries(faq.map((f,i)=>[i,[f.question]])))(question)[0]:[null,0]
 const result=(message,source,link)=>({message,source,link})
 if(confidence>=.54&&confidence>=score)return result(faq[match].answer,'Company FAQ · '+faq[match].question,'/assistant')
 if(/\b(policy|policies|regulations|tax|legal)\b/i.test(question))return result('I could not match that to a published company FAQ. Please check with your HR team.','Company guidance','/chat')
 if(score<.32||score-second[1]<.045||/\b(delete|cancel|approve|decline|issue|submit|transfer|send|change|edit|update|assign|book)\b/i.test(question))
  return result('I can look up records and explain company FAQs. I can’t make changes. Try one question about your tasks, leave, payslip or schedule.','Help','/hr')
 const rows=async(sql,params=[id])=>(await pool.query(sql,params)).rows
 const hr=(text,tab)=>result(text,tab,'/hr?tab='+tab)
 if(topic==='leave'){
  const [m]=await rows(`SELECT (SELECT leave_days FROM member_setup WHERE owner=$1) AS balance,
   coalesce(sum(days),0)::int AS pending FROM hr_requests WHERE owner=$1 AND status='Pending' AND kind='Paid'`)
  return hr((m.balance==null?'Your leave balance has not been assigned.':`You have ${Number(m.balance)} paid days remaining. ${m.pending} reserved in pending requests. ${Math.max(0,m.balance-m.pending)} available to request.`)+ ' To request leave, select dates and a reason in Leave.','Leave')
 }
 if(topic==='attendance'){
  const [a]=await rows(`SELECT round(coalesce(sum(extract(epoch from departure-arrival))/3600,0),1) AS hours,
    EXISTS(SELECT FROM day_attendance WHERE owner=$1 AND departure IS NULL) AS working
    FROM day_attendance WHERE owner=$1 AND workday BETWEEN date_trunc('month',$2::date)::date AND $2::date`,[id,date])
  return hr((a.working?'You’re checked in.':'You’re checked out.')+' Completed shifts this month total '+a.hours+' hours.','Attendance')
 }
 if(topic==='tasks'){
  const items=await rows("SELECT title,due_date::text AS deadline,count(*) OVER() AS total FROM tasks WHERE assigned_to=$1 AND status!='completed' ORDER BY due_date NULLS LAST,id LIMIT 4")
  return result(items.length?items[0].total+' open tasks. Next up\n'+items.map(t=>'• '+t.title+' · '+(t.deadline||'No deadline')).join('\n'):'You have no open tasks.','My assignments','/dashboard')
 }
 if(topic==='pay'){
  const [p]=await rows("SELECT period FROM personnel_documents WHERE owner=$1 AND kind='Payslip' ORDER BY period DESC LIMIT 1")
  return result(p?'Your latest payslip is for '+p.period+'. Open Payroll to download the private PDF.':'No payslips have been issued to you yet.','Payroll','/hr?tab=Payroll'+(p?'&period='+p.period:''))
 }
 if(topic==='manager'){
  const [m]=await rows('SELECT fullname FROM users WHERE id=(SELECT manager_id FROM users WHERE id=$1)')
  return result(m?'Your manager is '+m.fullname+'.':'You have no assigned manager. Contact your administrator.','Reporting line','/employees')
 }
 if(topic==='meetings'){
  const calls=await rows("SELECT title,starts FROM video_calls WHERE $1=ANY(participants) AND ended IS NULL AND ends>now() ORDER BY starts LIMIT 4")
  const items=await rows("SELECT title,meeting_date::text AS day,to_char(start_time,'HH24:MI') AS start FROM meetings WHERE meeting_date>=$1 ORDER BY meeting_date,start_time LIMIT 4",[date])
  if(calls.length)return result([...calls.map(c=>new Date(c.starts).toUTCString()+' · Video · '+c.title),...items.map(m=>m.day+' · '+m.start+' · '+m.title)].join('\n'),'Video meetings','/meetings')
  return result(items.length?'From today onward\n'+items.map(m=>m.day+' · '+(m.start||'TBD')+' · '+m.title).join('\n'):'No meetings scheduled from today onward.','Schedule','/dashboard')
 }
 if(topic==='reviews'){
  const [r]=await rows('SELECT cycle,progress,rating,acknowledged FROM hr_reviews WHERE owner=$1 ORDER BY id DESC LIMIT 1')
  return hr(r?r.cycle+' · '+r.progress+'% complete. '+(r.acknowledged?'Acknowledged.':r.rating?'Your review is ready to acknowledge.':'Share your progress in Reviews.'):'No review cycle has been assigned to you.','Reviews')
 }
 if(topic==='inbox'){
  const [r]=await rows('SELECT count(*) AS total FROM inbox_items WHERE owner=$1 AND seen IS NULL AND NOT archived')
  return result('You have '+r.total+' unread updates.','Inbox','/inbox')
 }
 if(topic==='announcement'){
  const [n]=await rows('SELECT id,title,body FROM team_notices ORDER BY id DESC LIMIT 1',[])
  return result(n?n.title+'\n'+n.body:'No company announcements yet.','Company board',n?'/inbox?notice='+n.id:'/inbox')
 }
 if(topic==='recognition')return result('Your current balance is '+Number(user.points||0)+' points.','Recognition','/recognition')
 if(!lead)return result('Team summaries and approvals are available to managers and administrators.','Your workspace','/dashboard')
 if(topic==='approvals'){
  const [r]=await rows(`SELECT count(*) FILTER(WHERE kind='Correction') AS shifts,count(*) FILTER(WHERE kind!='Correction') AS leave
  FROM hr_requests h JOIN users u ON u.id=h.owner WHERE h.status='Pending' AND u.id!=$1 AND ($2='Admin' OR u.manager_id=$1)`,[id,role])
  return hr('Pending decisions · '+r.leave+' leave requests and '+r.shifts+' shift corrections.',Number(r.leave)?'Leave':'Attendance')
 }
 const [r]=await rows(`SELECT count(*) AS total,count(a.arrival) AS present FROM users u LEFT JOIN day_attendance a ON a.owner=u.id AND a.workday=$3
  WHERE upper(u.status)='ACTIVE' AND ($2='Admin' OR u.manager_id=$1)`,[id,role,date])
 return result((role==='Admin'?'Organization':'Direct reports')+' · '+r.total+' active members. '+r.present+' checked in today, including finished shifts.','Workforce insights','/insights')
}
