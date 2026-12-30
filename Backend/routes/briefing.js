import pool from '../db/db.js'

// Lightweight multinomial Naive Bayes. Learn only from the signed-in person's
// completed assignments. Last edit date approximates completion for older rows.
function train(history){
 const words=s=>[...new Set(s.toLowerCase().match(/[\p{L}]{3,}/gu)||[])].slice(0,20)
 const counts=[new Map(),new Map()],totals=[0,0],samples=[0,0],vocabulary=new Set()
 for(const row of history){
  const k=Number(row.late)
  samples[k]++
  for(const word of words(row.title)){
   vocabulary.add(word)
   totals[k]++
   counts[k].set(word,(counts[k].get(word)||0)+1)
  }
 }
 if(Math.min(...samples)<3||history.length<15)return null
 return title=>{
  const known=words(title).filter(w=>vocabulary.has(w))
  if(!known.length)return false
  const scores=counts.map((m,k)=>known.reduce((s,w)=>s+Math.log(((m.get(w)||0)+1)/(totals[k]+vocabulary.size)),Math.log(samples[k])))
  return scores[1]-scores[0]>0.7
 }
}
export async function briefing(id,role,date,tasks,team){
 const {rows:history}=await pool.query("SELECT title,updated_at::date>due_date AS late FROM tasks WHERE assigned_to=$1 AND status='completed' AND due_date IS NOT NULL AND updated_at IS NOT NULL ORDER BY updated_at DESC LIMIT 250",[id])
 const predict=train(history)
 const {rows:calls}=await pool.query("SELECT title,starts FROM video_calls WHERE $1=ANY(participants) AND ended IS NULL AND ends>now() AND starts<now()+interval '24 hours' ORDER BY starts LIMIT 3",[id])
 const {rows:leave}=await pool.query(`SELECT DISTINCT h.owner,h.starts::text,h.ends::text FROM hr_requests h JOIN users u ON u.id=h.owner
 WHERE h.kind!='Correction' AND h.status='Approved' AND h.starts<=$1::date+6 AND h.ends>=$1::date
 AND (h.owner=$2 OR $3='Admin' OR ($3='Manager' AND u.manager_id=$2))`,[date,id,role])
 const open=tasks.filter(t=>t.status!=='completed')
 const priorities=open.filter(t=>t.assigned_to===id).map(t=>{
  const days=t.due_date?(Date.parse(t.due_date)-Date.parse(date))/86400000:Infinity
  const conflict=leave.some(l=>l.owner===id&&l.starts<=t.due_date&&l.ends>=t.due_date)
  const risk=predict?.(t.title)
  const reason=conflict?'Due during leave':days<0?'Overdue':days===0?'Due today':days===1?'Due tomorrow':risk?'Similar tasks ran late':days<=6?'Due this week':t.status==='in_progress'?'Already started':'Next assignment'
  const score=(days<0?100:days===0?90:days===1?70:days<=6?48-days:0)+(conflict?22:0)+(risk?12:0)+(t.status==='in_progress'?4:0)
  return {id:t.id,title:t.title,reason,score,deadline:t.due_date}
 }).sort((a,b)=>b.score-a.score)
 const warnings=[]
 for(const p of team){
  const work=open.filter(t=>t.assigned_to===p.id)
  const absent=leave.find(l=>l.owner===p.id)
  const clash=work.filter(t=>leave.some(l=>l.owner===p.id&&l.starts<=t.due_date&&l.ends>=t.due_date))
  const urgent=work.filter(t=>t.due_date&&Date.parse(t.due_date)<=Date.parse(date)+2*86400000)
  const candidate=clash[0]||urgent[0]||work[0]
  const cover=candidate&&(clash.length||urgent.length>=3||p.pending>=5)?team.filter(other=>other.id!==p.id&&other.pending<p.pending&&
   !leave.some(l=>l.owner===other.id&&l.starts<=(candidate.due_date||date)&&l.ends>=date))
   .sort((a,b)=>Number(b.department===p.department)-Number(a.department===p.department)||a.pending-b.pending)[0]:null
  if(absent||urgent.length||p.pending>=5)warnings.push({id:p.id,name:p.fullname,absence:absent,
   swap:cover?{task:candidate.id,title:candidate.title,to:cover.id,name:cover.fullname,pending:cover.pending}:null,count:p.pending,urgent:urgent.length,clash:clash.length,
   advice:clash.length?'Arrange cover before leave':urgent.length>=3||p.pending>=5?'Review workload and redistribute tasks':absent?'Plan coverage':'Check deadline progress'})
 }
 warnings.sort((a,b)=>b.clash-a.clash||b.urgent-a.urgent||b.count-a.count)
 const coverage=[]
 for(let i=0;i<7&&team.length;i++){
  const day=new Date(Date.parse(date)+i*86400000).toISOString().slice(0,10)
  const away=team.filter(p=>leave.some(l=>l.owner===p.id&&l.starts<=day&&l.ends>=day)).length
  coverage.push({day,away,total:team.length})
 }
 return {priorities:priorities.slice(0,3),total:priorities.length,model:!!predict,calls,warnings,coverage,
  overdue:priorities.filter(t=>t.deadline&&t.deadline<date).length,today:priorities.filter(t=>t.deadline===date).length}
}
