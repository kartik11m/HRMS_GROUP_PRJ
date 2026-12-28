import Daybreak from './Daybreak'
import {createElement,useState,useEffect,useRef} from 'react'
import {Link} from 'react-router-dom'
import {ArrowUpRight,Check,ChevronRight,Clock3,Download,Users,BriefcaseBusiness,ClipboardCheck,CalendarDays,Wallet,X,Settings2} from 'lucide-react'
import {api} from '../services/api'
import './pulse.css'

const root='workspace/people/'
const clean=value=>[...new Set(value.split(',').map(v=>v.trim()).filter(Boolean))]
const time=value=>new Date(value).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const status=m=>m.departure?'Finished':m.arrival?'Checked in':'No check-in'
const total=docs=>Object.entries(docs.reduce((acc,d)=>{
 acc[d.currency]=(acc[d.currency]||0)+Math.round(Number(d.amount)*100)
 return acc
},{})).map(([currency,amount])=>new Intl.NumberFormat(undefined,{style:'currency',currency}).format(amount/100)).join(' + ')||'No payslips'
const initialMonth=()=>new Date().toLocaleDateString('sv-SE').slice(0,7)
function Metric({icon:Icon,label,value,caption,onClick,to}){
 const content=<><span>{createElement(Icon,{size:17})}{label}<ArrowUpRight size={15}/></span><strong>{value}</strong><small>{caption}</small></>
 return to?<Link to={to}>{content}</Link>:<button onClick={onClick}>{content}</button>
}
export default function WorkspacePulse({data,date,refresh,tagline}){
 const [info,set]=useState(null),[error,warn]=useState(''),[busy,wait]=useState(false)
 const [panel,show]=useState(''),[person,pick]=useState(''),[month,choose]=useState(initialMonth)
 const [version,reload]=useState(0),[note,say]=useState('')
 const dialog=useRef(null)
 useEffect(()=>{
  const sync=()=>reload(v=>v+1)
  window.addEventListener('focus',sync)
  return ()=>window.removeEventListener('focus',sync)
 },[])
 useEffect(()=>{
  const c=new AbortController()
  api(root+'overview?date='+date+'&month='+month,{signal:c.signal}).then(v=>{set(v);warn('')}).catch(e=>{if(!c.signal.aborted)warn(e.message)})
  return ()=>c.abort()
 },[month,date,version,data])
 function open(name){
  warn('');say('');show(name)
  dialog.current.showModal()
 }
 async function save(path,fields,method='PUT'){
  wait(true);warn('');say('')
  try{
   await api(root+path,{body:fields,method})
   if(path==='profile'){
    localStorage.user=JSON.stringify({...JSON.parse(localStorage.user),fullname:fields.fullname})
    window.dispatchEvent(new Event('user-updated'))
   }
   dialog.current.close()
   say(path==='clock'?(fields.action==='in'?'Checked in.':'Checked out.'):'Changes saved.')
   if(['member','profile'].includes(path))refresh()
   else reload(v=>v+1)
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 async function download(d){
  try{
   const url=URL.createObjectURL(await api(root+'documents/'+d.id,{blob:true}))
   const a=document.createElement('a')
   a.href=url;a.download=d.kind+'-'+(d.period||d.owner)+'.pdf';a.click()
   setTimeout(()=>URL.revokeObjectURL(url),5000)
  }catch(e){warn(e.message)}
 }
 if(!info)return error?<p role="alert">{error} <button onClick={()=>reload(v=>v+1)}>Retry</button></p>:<div className="pulse-loading" aria-label="Loading team summary"/>
 const {company,members,documents,role,id,summary}=info
 const admin=role==='Admin',manager=role==='Manager'
 const me=members.find(m=>m.id===id)
 const team=manager?members.filter(m=>m.id!==id):members
 const member=members.find(m=>String(m.id)===person)||me
 const mine=documents.filter(d=>d.owner===id)
 const slips=documents.filter(d=>d.kind==='Payslip'&&d.period===month)
 const papers=documents.filter(d=>d.kind==='Onboarding')
 const active=team.filter(m=>m.arrival&&!m.departure).length
 const complete=data.tasks.filter(t=>t.status==='completed').length
 const profile=[!!me.fullname,!!me.phone,!!me.department,!!me.job_title]
 const steps=[
  ...(admin?[[!!company.currency,'Set up company','Company settings']]:[]),
  [!!me.phone,'Confirm profile','Your profile'],
  ...(admin?[[!!me.department&&!!me.job_title,'Assign your role details','People settings'],[members.length>1||company.invited,'Invite team','/access']]:[
   [mine.some(d=>d.kind==='Onboarding'),'Submit document','Your documents'],
   [me.acknowledged,'Review workspace','Workspace tour']])
 ]
 const done=steps.filter(s=>s[0]).length
 const action=path=>path.startsWith('/')?{to:path}:{onClick:()=>show(path)}
 const list=rows=>rows.length?rows.map(d=><button className="pulse-file" key={d.id} onClick={()=>download(d)}><span>{d.fullname} · {d.kind} {d.period}<small>{d.amount?total([d]):new Date(d.uploaded).toLocaleDateString()}</small></span><Download size={16}/></button>):<p>No documents yet.</p>
 const selectPerson=<label>Team member<select name="owner" value={member.id} onChange={e=>pick(e.target.value)}>{members.map(m=><option value={m.id} key={m.id}>{m.fullname} · #{m.id}</option>)}</select></label>
 const upload=<label>PDF · up to 3 MB<input name="pdf" type="file" accept="application/pdf" required/></label>
 const submit=<button className="pulse-primary" disabled={busy}>{busy?'Saving…':'Save changes'}</button>
 const attendance=<><p>Today · {active} currently checked in</p>{team.length===0&&<p>Your administrator can assign direct reports in Access.</p>}{team.map(m=><div key={m.id} className="line-item"><span>{m.fullname}<small>{m.department||'No department'}</small></span>{status(m)} {m.arrival&&time(m.arrival)} {m.departure&&' – '+time(m.departure)}</div>)}</>
 const forms={
 'Setup checklist':<section className="pulse-guide">
 <div><strong>{admin?'Set up your workspace':'Your first steps'}</strong><span>{done} of {steps.length} complete</span></div>
 <div className="pulse-track"><i style={{width:done/steps.length*100+'%'}}/></div>
 <div>{steps.map(([ok,label,path],i)=>{
  const Tag=path.startsWith('/')?Link:'button'
  return <Tag key={label} {...action(path)} className={ok?'finished':''}><b>{ok?<Check size={14}/>:i+1}</b>{label}<ChevronRight size={14}/></Tag>
 })}</div></section>,

 'Company settings':admin&&<form onSubmit={e=>{
  e.preventDefault()
  const f=Object.fromEntries(new FormData(e.currentTarget))
  save('organization',{...f,departments:clean(f.departments),titles:clean(f.titles)})
 }}>
  <p>Separate departments and job titles with commas. Existing assignments stay in place until you edit them.</p>
  <label>Company name<input required maxLength={80} name="name" defaultValue={company.name}/></label>
  <label>Departments<input name="departments" required placeholder="Design, Operations, Engineering" defaultValue={company.departments?.join(', ')}/></label>
  <label>Job titles<input name="titles" required placeholder="Designer, Team lead, Engineer" defaultValue={company.titles?.join(', ')}/></label>
  <label>Payroll currency<select name="currency" defaultValue={company.currency||'INR'}>{['INR','USD','EUR','GBP','CAD','AUD','AED'].map(c=><option key={c}>{c}</option>)}</select></label>{submit}
 </form>,
 'People settings':admin&&(company.currency?<form onSubmit={e=>{
  e.preventDefault()
  const f=Object.fromEntries(new FormData(e.currentTarget))
  save('member',{id:member.id,department:f.department,title:f.title,leave:f.leave===''?null:Number(f.leave)})
 }}>
  {selectPerson}
  <div key={member.id}>
  <label>Department<select name="department" required defaultValue={member.department||''}><option value="">Choose department</option>{(company.departments||[]).map(d=><option key={d}>{d}</option>)}</select></label>
  <label>Job title<select name="title" required defaultValue={member.job_title||''}><option value="">Choose title</option>{(company.titles||[]).map(d=><option key={d}>{d}</option>)}</select></label>
  <label>Remaining leave days<input name="leave" type="number" min="0" max="366" step="0.5" defaultValue={member.leave_days??''}/></label></div>{submit}
  <Link to="/access">Manage permissions and reporting lines</Link>
 </form>:<button onClick={()=>show('Company settings')}>Set up departments first →</button>),
 'Your profile':<form onSubmit={e=>{e.preventDefault();save('profile',Object.fromEntries(new FormData(e.currentTarget)))}}>
  <p>Profile {profile.filter(Boolean).length*25}% complete. Your administrator assigns your department and title.</p>
  <label>Full name<input name="fullname" required maxLength={100} defaultValue={me.fullname}/></label>
  <label>Phone number<input type="tel" required maxLength={24} name="phone" defaultValue={me.phone}/></label>
  <p>{me.department||'Department pending'} · {me.job_title||'Title pending'}</p>{submit}
 </form>,
 'Workspace tour':<><p>Find your assignments under Tasks. Plan your day in Daily planner, and use Chat to reach teammates. Press Ctrl + K to search from any workspace page.</p><button disabled={busy} className="pulse-primary" onClick={()=>save('acknowledge',{})}>Got it</button></>,
 'Your documents':<><p>Upload the onboarding form requested by your administrator. Only you and your company admins can access it. A new upload replaces the previous form.</p>
 <form onSubmit={e=>{e.preventDefault();save('documents',new FormData(e.currentTarget),'POST')}}>{upload}{submit}</form>
 <h3>My files and payslips</h3>{list(mine)}</>,
 'Submitted forms':admin&&list(papers),
 'Payroll':admin&&<><label>Pay month<input type="month" value={month} onChange={e=>{if(e.target.value)choose(e.target.value)}}/></label>
 <p>{total(slips)} · {slips.length} issued</p>{list(slips)}
 {company.currency?<form onSubmit={e=>{e.preventDefault();save('documents',new FormData(e.currentTarget),'POST')}}>
 <h3>Issue a payslip</h3><p>Check the recipient and month before saving. Each employee can receive one PDF per month.</p>
 {selectPerson}<input type="hidden" name="kind" value="Payslip"/><input type="hidden" name="period" value={month}/>
 <label>Net pay ({company.currency})<input required type="number" name="amount" min="0" step=".01"/></label>{upload}{submit}
 </form>:<button onClick={()=>show('Company settings')}>Choose company currency →</button>}</>,
 'Team attendance':attendance,
 'Task progress':<><p>{complete} of {data.tasks.length} assignments completed.</p>{team.map(m=>{
  const rows=data.tasks.filter(t=>t.assigned_to===m.id)
  return <div key={m.id} className="line-item"><span>{m.fullname}</span>{rows.filter(t=>t.status==='completed').length} / {rows.length} complete</div>
 })}<Link to={admin?'/admin/tasks':'/profile/tasks'}>View assignments</Link></>,
 'My attendance':<><p>{status(me)} {me.arrival&&time(me.arrival)} {me.departure&&' – '+time(me.departure)}</p><p>Remaining leave · {me.leave_days==null?'Awaiting administrator':Number(me.leave_days)+' days'}</p>
 {!me.departure&&<button className="pulse-primary" disabled={busy} onClick={()=>save('clock',{date,action:me.arrival?'out':'in'},'POST')}>{me.arrival?'Check out':'Check in'}</button>}</>
 }
 return <section className="pulse">
 <Daybreak me={{...me,role}} date={date} company={company.name} tagline={tagline} steps={steps} open={open} complete={complete} count={data.tasks.length}/>
 <div className="pulse-head"><strong>Overview</strong><Link className="pulse-hr" to="/hr">HR center ↗</Link>
 <button onClick={()=>open('Your profile')}>Profile · {profile.filter(Boolean).length*25}%</button>
 <button onClick={()=>open('Your documents')}>My files</button>
 {admin&&<><button onClick={()=>open('Company settings')}><Settings2 size={15}/>Company</button><button onClick={()=>open('People settings')}>People</button><button onClick={()=>open('Submitted forms')}>Forms · {papers.length}</button></>}
 </div>
 <div className="pulse-metrics">
 {admin?<>
 <Metric icon={Users} label="Workforce" value={team.length} caption={active+' checked in now'} onClick={()=>open('Team attendance')}/>
 <Metric icon={BriefcaseBusiness} label="Hiring" value={summary.applicants} caption={'Applications · '+summary.jobs+' jobs'} to="/recruitment"/>
 <Metric icon={Wallet} label="Net payroll" value={total(slips)} caption={month+' · '+slips.length+' issued'} onClick={()=>open('Payroll')}/>
 <Metric icon={ClipboardCheck} label="Approvals" value={summary.approvals} caption="Pending promotions" to="/promotion"/>
 </>:<>
 {manager?<Metric icon={Users} label="Team attendance" value={team.length?active+' / '+team.length:'No reports'} caption="Currently checked in" onClick={()=>open('Team attendance')}/>:<Metric icon={CalendarDays} label="Today" value={data.meetings.length} caption="Scheduled meetings" to="/home"/>}
 <Metric icon={ClipboardCheck} label={manager?'Team & my tasks':'My tasks'} value={data.tasks.length-complete} caption={complete+' completed'} onClick={()=>open('Task progress')}/>
 <Metric icon={Clock3} label="Leave balance" value={me.leave_days==null?'Pending':Number(me.leave_days)+' days'} caption="My attendance" onClick={()=>open('My attendance')}/>
 <Metric icon={Wallet} label="Payslips" value={mine.filter(d=>d.kind==='Payslip').length} caption="My secure files" onClick={()=>open('Your documents')}/>
 </>}
 </div>
 <div className="pulse-charts">
 <button onClick={()=>open('Task progress')}><span className="pulse-ring" style={{'--angle':(complete/(data.tasks.length||1))*360+'deg'}}><b>{data.tasks.length?Math.round(complete/data.tasks.length*100)+'%':'—'}</b></span>
 <span>Task completion<small>{data.tasks.length?complete+' of '+data.tasks.length+' completed':'No tasks assigned yet'}</small></span></button>
 {admin||manager?<button onClick={()=>open('Team attendance')}><span>Attendance today<small>{active} working · {team.filter(m=>m.departure).length} finished · {team.filter(m=>!m.arrival).length} yet to arrive</small></span><span className="pulse-bars">{Array.from({length:16},(_,i)=><i key={i} style={{background:i<Math.round(active/(team.length||1)*16)?'var(--accent)':'var(--line)',animationDelay:i*30+'ms'}}/>)}</span></button>:
 <Link to="/profile/tasks"><span>Upcoming deadline<small>{data.tasks.filter(t=>t.due_date&&t.status!=='completed').sort((a,b)=>a.due_date.localeCompare(b.due_date))[0]?.due_date||'No deadlines scheduled'}</small></span><ChevronRight/></Link>}
 </div>
 {(error||note)&&!panel&&<p role="status">{error||note}</p>}
 <dialog ref={dialog} className="pulse-dialog df-card" aria-labelledby="pulse-title" onClose={()=>{show('');pick('');warn('')}}>
 <header><h2 id="pulse-title">{panel}</h2><button aria-label="Close" onClick={()=>dialog.current.close()}><X size={17}/></button></header>
 {forms[panel]}{error&&<p role="alert">{error}</p>}
 </dialog>
 </section>
}
