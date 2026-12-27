import {useEffect,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {Clock3,CalendarDays,Wallet,Target,ArrowDownToLine,Check,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react'
import {api} from '../services/api'
import './hr.css'

const tabs=[['Attendance',Clock3],['Leave',CalendarDays],['Payroll',Wallet],['Reviews',Target]]
const local=()=>new Date().toLocaleDateString('sv-SE')
const time=d=>new Date(d).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const duration=r=>r.departure?(Date.parse(r.departure)-Date.parse(r.arrival))/3600000:0
const money=(n,c)=>Number(n).toLocaleString(undefined,{style:'currency',currency:c})
function download(blob,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function Empty({children}){return <p className="hr-empty">{children}</p>}
function Card({title,children,extra}){
 return <section className="hr-card"><header><h2>{title}</h2>{extra}</header>{children}</section>
}
function Request({r,me,send}){
 const own=r.owner===me
 return <article className="hr-row">
 <header><b>{r.fullname} · {r.kind}</b><small data-state={r.status}>{r.status}</small></header>
 <p>{r.first}{r.first!==r.last?' → '+r.last:''} · {r.days?r.days+' workdays':time(r.arrival)+' – '+time(r.departure)}</p>
 <p>{r.reason}</p>
 {r.status==='Pending'?own?<button onClick={()=>send({action:'decide',id:r.id,status:'Cancelled'})}>Cancel request</button>:
 <form onSubmit={e=>{e.preventDefault();send({action:'decide',id:r.id,response:e.currentTarget.response.value,status:e.nativeEvent.submitter.value})}}>
 <input name="response" aria-label="Decision note" maxLength={500} placeholder="Optional decision note"/>
 <div><button value="Approved" className="hr-primary">Approve</button> <button value="Declined">Decline</button></div></form>:
 <p>{r.reviewer_name}{r.response?' · '+r.response:''}</p>}
 {!own&&r.status==='Approved'&&r.kind!=='Correction'&&<button onClick={()=>{if(confirm('Reverse this leave approval? Paid days will be returned to the employee.'))send({action:'decide',id:r.id,status:'Reversed'})}}>Reverse approval</button>}
 </article>
}
function Review({r,me,send}){
 const own=r.owner===me
 const state=r.acknowledged?'Acknowledged':r.rating?'Published':r.reflection?'Ready for review':'Goals set'
 return <article className="hr-row">
 <header><b>{r.fullname} · {r.cycle}</b><small data-state={state}>{state}</small></header>
 <p>{r.goals}</p>
 <progress value={r.progress} max="100"/><p>{r.progress}% complete {r.reflection&&' · '+r.reflection}</p>
 {r.rating?<><b>{r.rating} / 5 · {r.reviewer_name}</b><p>{r.feedback}</p>
 {own&&!r.acknowledged&&<button onClick={()=>send({action:'ack',id:r.id})}>Acknowledge review</button>}</>:
 own?<form onSubmit={e=>{e.preventDefault();const f=e.currentTarget;send({action:'reflect',id:r.id,progress:Number(f.progress.value),reflection:f.reflection.value})}}>
 <label>Progress (%)<input required type="number" min="0" max="100" defaultValue={r.progress} name="progress"/></label>
 <label>Self-assessment<textarea required maxLength={1500} name="reflection" defaultValue={r.reflection||''}/></label><button>Share progress</button></form>:
 r.reflection?<form onSubmit={e=>{e.preventDefault();const f=e.currentTarget;if(confirm('Publish this final review to '+r.fullname+'?'))send({action:'publish',id:r.id,rating:Number(f.rating.value),feedback:f.feedback.value})}}>
 <label>Rating<select name="rating" required defaultValue=""><option value="">Choose rating</option>{['Needs support','Developing','Meets expectations','Exceeds expectations','Exceptional'].map((v,i)=><option key={v} value={i+1}>{i+1} · {v}</option>)}</select></label>
 <label>Feedback<textarea required maxLength={1500} name="feedback"/></label><button>Publish review</button></form>:<p>Waiting for self-assessment</p>}
 </article>
}
export default function HR(){
 const [params,change]=useSearchParams()
 const tab=tabs.find(([label])=>label===params.get('tab'))?.[0]||'Attendance'
 const [period,choose]=useState(()=>/^20\d\d-(0[1-9]|1[0-2])$/.test(params.get('period'))?params.get('period'):local().slice(0,7)),[data,set]=useState(null)
 const [day,selectDay]=useState('')
 const [busy,wait]=useState(false),[error,warn]=useState(''),[note,say]=useState('')
 const [version,reload]=useState(0),[owner,pick]=useState(''),[now,tick]=useState(Date.now())
 const today=local()
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),30000);return()=>clearInterval(t)},[])
 useEffect(()=>{
  const c=new AbortController()
  api('workspace/hr?period='+period,{signal:c.signal}).then(v=>{set(v);warn('')}).catch(e=>{if(!c.signal.aborted)warn(e.message)})
  return ()=>c.abort()
 },[period,version,today])
 async function send(body,form){
  if(busy)return
  wait(true);warn('');say('')
  try{
   await api(body.action==='in'||body.action==='out'?'workspace/people/clock':'workspace/hr',{method:'POST',body})
   form?.reset()
   say(body.action==='issue'?'Payslip issued.':'Saved successfully.')
   reload(n=>n+1)
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 function step(n){
  const d=new Date(period+'-01T00:00Z');d.setUTCMonth(d.getUTCMonth()+n)
  const next=d.toISOString().slice(0,7)
  if(next.startsWith('20'))choose(next)
 }
 const refresh=()=>{reload(v=>v+1);say('');warn('')}
 if(!data||data.period!==period)return error?<div className="hr"><p role="alert">{error}</p><button onClick={refresh}>Retry</button></div>:<div className="hr-loading" role="status">Loading HR center…</div>
 const {members,id,role,shifts,requests,reviews,payroll,slips,rates,currency}=data
 const admin=role==='Admin',me=members.find(m=>m.id===id),team=members.filter(m=>m.id!==id)
 const name=id=>members.find(m=>m.id===id)?.fullname||'Former employee'
 const open=shifts.find(s=>s.owner===id&&!s.departure)
 const record=shifts.find(s=>s.owner===id&&s.workday===today)
 const selected=Number(owner)||id
 const viewDate=day.startsWith(period)?day:''
 const entries=shifts.filter(s=>(!owner||s.owner===selected)&&s.workday.startsWith(viewDate||period))
 const count=new Date(Date.UTC(+period.slice(0,4),+period.slice(5),0)).getUTCDate()
 const dates=Array.from({length:count},(_,i)=>period+'-'+String(i+1).padStart(2,'0'))
 const roster=members.filter(m=>!owner||m.id===selected)
 const dayStatus=(m,d)=>{
  const shift=shifts.find(s=>s.workday===d&&s.owner===m.id)
  if(shift)return shift.departure?'Completed':'Working'
  if(new Date(d).getUTCDay()%6===0)return 'Weekend'
  if(requests.some(r=>r.owner===m.id&&r.kind!=='Correction'&&r.status==='Approved'&&d>=r.first&&d<=r.last))return 'On leave'
  return d>today?'Upcoming':'No shift'
 }

 const hours=entries.reduce((n,r)=>n+duration(r),0)
 const rate=rates.find(r=>r.owner===selected)
 const pending=requests.filter(r=>r.status==='Pending')
 const corrections=tab==='Attendance'
 const queue=requests.filter(r=>(r.kind==='Correction')===corrections).sort((a,b)=>Number(b.status==='Pending')-Number(a.status==='Pending'))
 const working=shifts.filter(s=>!s.departure&&(!owner||s.owner===selected)).length
 const picker=<select aria-label="Employee" value={owner} onChange={e=>pick(e.target.value)}>
 <option value="">{tab==='Payroll'?me.fullname+' (me)':'All visible employees'}</option>
 {members.map(m=><option key={m.id} value={m.id}>{m.fullname} · #{m.id}</option>)}</select>
 const requestForm=<Card title={corrections?'Correct a shift':'Request time off'}>
 <form onSubmit={e=>{
  e.preventDefault()
  const f=e.currentTarget,v=Object.fromEntries(new FormData(f))
  if(corrections){
   v.kind='Correction';v.first=v.arrival.slice(0,10);v.last=v.first
   v.arrival=new Date(v.arrival).toISOString();v.departure=new Date(v.departure).toISOString()
  }
  send({...v,action:'request'},f)
 }}>
 {corrections?<><p>Enter both times in your local timezone. Approval replaces that day’s shift.</p>
 <label>Start<input required type="datetime-local" name="arrival"/></label><label>End<input required type="datetime-local" name="departure"/></label></>:<>
 <label>Leave type<select name="kind"><option>Paid</option><option>Unpaid</option></select></label>
 <label>From<input required type="date" name="first" defaultValue={today}/></label><label>Through<input type="date" name="last" required defaultValue={today}/></label>
 <p>Full weekdays only. Pending paid requests reserve days. Unpaid leave reduces monthly pay.</p></>}
 <label>Reason<textarea required maxLength={500} name="reason" placeholder="Add context for your reviewer"/></label>
 <button className="hr-primary">Submit request</button>
 </form></Card>
 const inbox=<Card title={corrections?'Shift corrections':'Leave requests'} extra={<small>{queue.filter(r=>r.status==='Pending').length} pending</small>}>
 <p>All pending requests and decisions for {period}. Your manager or another admin can approve.</p>
 {queue.length?queue.map(r=><Request key={r.id} r={r} me={id} send={send}/>):<Empty>Nothing awaiting review.</Empty>}</Card>
 function exportHours(){
  const csv=['Employee ID,Date,Start UTC,End UTC,Hours',...entries.map(s=>[s.owner,s.workday,s.arrival,s.departure,duration(s).toFixed(2)].join(','))].join('\r\n')
  download(new Blob([csv],{type:'text/csv'}),'attendance-'+period+'.csv')
 }
 return <div className="hr">
 <header className="hr-header"><div><span>{role} workspace</span><h1>HR center</h1></div>
 <div className="hr-month">{tab!=='Reviews'&&<><button aria-label="Previous month" onClick={()=>step(-1)}><ChevronLeft/></button>
 <input type="month" aria-label="Reporting month" min="2000-01" max="2099-12" value={period} onChange={e=>{if(/^20\d\d-\d\d$/.test(e.target.value))choose(e.target.value)}}/>
 <button aria-label="Next month" onClick={()=>step(1)}><ChevronRight/></button></>}<button aria-label="Refresh" onClick={refresh}><RefreshCw/></button></div></header>
 <nav>{tabs.map(([label,Icon])=><button key={label} aria-pressed={tab===label} onClick={()=>{change({tab:label});pick('');warn('');say('')}}><Icon/>{label}</button>)}</nav>
 {(error||note||busy)&&<div className="hr-status" role={error?'alert':'status'}>{error||note||'Saving…'}<button onClick={()=>{warn('');say('')}}>×</button></div>}
 <fieldset disabled={busy} key={tab} className="hr-columns">
 {tab==='Attendance'&&<>
 <div><section className="hr-hero">
 <span>My shift · {open?.workday||today}</span>
 <strong>{open?Math.max(0,Math.floor((now-Date.parse(open.arrival))/3600000))+'h '+Math.max(0,Math.floor((now-Date.parse(open.arrival))/60000)%60)+'m':record?duration(record).toFixed(2)+' hours':'Ready to start?'}</strong>
 <p>{open?'Started at '+time(open.arrival):record?'Checked out at '+time(record.departure):'One shift per day · local time'}</p>
 {(!record||open)&&<button onClick={()=>send({action:open?'out':'in',date:open?.workday||today})}>{open?'Check out':'Check in'}</button>}</section>
 {requestForm}</div>
 <div><Card title="Time log" extra={<button disabled={!entries.length} onClick={exportHours}><ArrowDownToLine/> CSV</button>}>
 {team.length>0&&picker}
 <div className="hr-calendar">
 {['M','T','W','T','F','S','S'].map((label,i)=><span key={i}>{label}</span>)}
 {dates.map((d,i)=>{
  const recorded=roster.filter(m=>['Completed','Working'].includes(dayStatus(m,d))).length
  return <button key={d} style={i===0?{gridColumnStart:(new Date(d).getUTCDay()+6)%7+1}:{}} aria-pressed={d===viewDate} title={d+' · '+recorded+' shifts'} data-active={recorded>0} onClick={()=>selectDay(viewDate===d?'':d)}>{i+1}</button>
 })}
 </div>
 <p>Highlighted dates have shifts. Select a day to view attendance.</p>
 {viewDate&&<><button onClick={()=>selectDay('')}>Show whole month</button>{roster.map(m=><header className="hr-row" key={m.id}><b>{m.fullname}</b><small>{dayStatus(m,viewDate)}</small></header>)}</>}

 <div className="hr-summary"><span><b>{hours.toFixed(1)}h</b>Completed</span><span><b>{entries.length}</b>Shifts</span><span><b>{working}</b>Open now</span></div>
 {entries.length?entries.map(r=><article className="hr-row" key={r.owner+r.workday}><header><b>{name(r.owner)}</b><small>{r.departure?duration(r).toFixed(2)+' h':'Working'}</small></header><p>{r.workday} · {time(r.arrival)} – {r.departure?time(r.departure):'Now'}</p></article>):<Empty>No shifts recorded for {viewDate||period}.</Empty>}
 </Card>{inbox}</div></>}
 {tab==='Leave'&&<><div><section className="hr-hero"><span>My paid leave</span><strong>{me.balance==null?'Not assigned':Number(me.balance)+' days'}</strong><p>{pending.filter(r=>r.owner===id&&r.kind==='Paid').reduce((s,r)=>s+r.days,0)} days reserved in pending requests</p>{admin&&<Link to="/dashboard">Manage balances in People →</Link>}</section>{requestForm}</div><div>{inbox}</div></>}

 {tab==='Payroll'&&<>
 <div><section className="hr-hero"><span>{admin?'Company payroll':'My payroll'} · {period}</span>
 <strong>{slips.length} issued</strong>
 <p>{[...new Set(slips.map(s=>s.currency))].map(c=>money(slips.filter(s=>s.currency===c).reduce((n,s)=>n+Number(s.amount),0),c)).join(' + ')||'No payments recorded'}</p></section>
 {admin&&<Card title="Monthly compensation">
 {currency?<><p>Applies from {period} until a newer rate takes effect. Use the month selector to change the start date.</p>{picker}
 <form key={period+selected} onSubmit={e=>{e.preventDefault();send({action:'rate',owner:selected,effective:period,...Object.fromEntries(new FormData(e.currentTarget))})}}>
 {['salary','allowance','deduction'].map((key,i)=><label key={key}>{['Base salary','Recurring allowance','Recurring deductions'][i]} · {currency}
 <input required type="number" name={key} step=".01" min={i?0:.01} defaultValue={rate?.[key]??0}/></label>)}
 <button className="hr-primary">Save compensation</button></form></>:<Link to="/dashboard">Set a payroll currency in Company settings →</Link>}
 </Card>}</div>
 <div>{admin&&<Card title="Payroll preview" extra={<small>{period}</small>}>
 <p>Monthly base + allowance − deductions − unpaid weekdays × daily base rate. No automatic tax withholding. Resolve pending requests and open shifts before issuing.</p>
 {payroll.length===0&&<Empty>No unissued salaries. Save compensation to add a preview.</Empty>}
 {payroll.map(p=><article key={p.owner} className="hr-row"><header><b>{p.fullname} · #{p.owner}</b><strong>{money(p.net,p.currency)}</strong></header>
 <p>{p.working} weekdays · {p.unpaid} unpaid · {money(p.loss,p.currency)} leave deduction</p>
 <p>Base {p.salary} + {p.allowance} − {p.deduction} − {p.loss}</p>
 {p.block?<small>{p.block}</small>:period>=new Date(Date.now()-43200000).toISOString().slice(0,7)?<small>Preview until month closes</small>:
 <button onClick={()=>{if(confirm('Finalize '+period+' for '+p.fullname+' at '+money(p.net,p.currency)+'? This locks attendance and leave for the month and issues a PDF.'))send({action:'issue',period,owner:p.owner,version:p.version})}}>Issue payslip</button>}
 </article>)}</Card>}
 <Card title="Issued payslips">
 {slips.length?slips.map(s=><article className="hr-row" key={s.id}><header><b>{s.fullname}</b><strong>{money(s.amount,s.currency)}</strong></header>
 <button onClick={async()=>{try{download(await api('workspace/people/documents/'+s.id,{blob:true}),'Payslip-'+period+'-'+s.owner+'.pdf')}catch(e){warn(e.message)}}}><ArrowDownToLine/> Download PDF</button></article>):<Empty>No payslips issued for this month.</Empty>}</Card></div>
 </>}
 {tab==='Reviews'&&<><div><section className="hr-hero"><span>Performance</span><strong>{reviews.filter(r=>r.acknowledged).length} / {reviews.length}</strong><p>Reviews acknowledged across all cycles</p></section>
 {team.length>0?<Card title="Set goals"><form onSubmit={e=>{e.preventDefault();const f=e.currentTarget;send({action:'goals',owner:Number(f.owner.value),cycle:f.cycle.value,goals:f.goals.value},f)}}>
 <label>Employee<select name="owner">{team.map(m=><option key={m.id} value={m.id}>{m.fullname} · #{m.id}</option>)}</select></label>
 <label>Review cycle<input name="cycle" required maxLength={60} placeholder="e.g. Q1 2027"/></label>
 <label>Goals and measures<textarea required name="goals" maxLength={1500}/></label><button className="hr-primary">Share goals</button>
 </form></Card>:<Card title="How reviews work"><p>Your manager sets goals. Share progress and a self-assessment, then acknowledge their final feedback.</p></Card>}</div>
 <div><Card title="Review cycles">{reviews.length?reviews.map(r=><Review key={r.id} r={r} me={id} send={send}/>):<Empty>No goals assigned yet.</Empty>}</Card></div></>}
 </fieldset>
 </div>
}
