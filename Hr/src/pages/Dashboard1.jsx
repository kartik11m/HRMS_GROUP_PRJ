import Copilot from './Copilot'
import {Focus} from './Intelligence'
import MeetingStrip from '../components/MeetingStrip'
import WorkspacePulse from './WorkspacePulse'
import {useState,useEffect,lazy,Suspense} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {api} from '../services/api'
const Company=lazy(()=>import('./Company'))
const keys=['tasks','agenda','team','recognition','analytics']
import {CalendarDays,ClipboardList,Heart,Users,SlidersHorizontal,RefreshCw,ArrowRight} from 'lucide-react'
export default function Dashboard({tagline}){
 const [data,set]=useState(null),[msg,notify]=useState(''),[rev,refresh]=useState(0)
 const [scope,filter]=useState('All')
 const [syncing,sync]=useState(false)
 const [params]=useSearchParams()
 const [date,day]=useState(()=>new Date().toLocaleDateString('sv-SE'))
 useEffect(()=>{
  const timer=setInterval(()=>day(new Date().toLocaleDateString('sv-SE')),60000)
  const update=()=>refresh(n=>n+1)
  window.addEventListener('dayflow-plan',update)
  return ()=>{clearInterval(timer);window.removeEventListener('dayflow-plan',update)}
 },[])
 useEffect(()=>{
  const c=new AbortController()
  api('workspace/today?date='+date,{signal:c.signal}).then(v=>{if(!c.signal.aborted){set(v);notify('')}}).catch(e=>{if(!c.signal.aborted)notify(e.message)}).finally(()=>{if(!c.signal.aborted)sync(false)})
  return ()=>c.abort()
 },[rev,date])
 async function act(path,body,method='PUT'){
  try{await api(path,{method,body});notify('');refresh(n=>n+1);window.dispatchEvent(new Event('tasks-updated'));return true}
  catch(e){notify(e.message)}
 }
 if(!data)return msg?<p role="alert">{msg} <button onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<div className="pulse-loading" role="status" aria-label="Loading dashboard"/>
 const me=JSON.parse(localStorage.user),admin=data.role==='Admin',lead=data.role==='Manager'
 const selected=data.tasks.find(t=>String(t.id)===params.get('task'))
 const pending=data.tasks.filter(t=>t.status!=='completed')
 const filtered=pending.filter(t=>scope==='All'||(scope==='Overdue'?t.due_date&&t.due_date<date:t.due_date===date))
 const schedule=[...data.meetings,...data.personal.filter(i=>i.time)].sort((a,b)=>(a.time||'').localeCompare(b.time))
 const {order=keys,hidden=[]}=data.dashboard
 const panels={
 tasks:<><h2><ClipboardList/>Open assignments <small>{pending.length}</small></h2>
 {pending.length>0&&<div className="db-tabs">{['All','Today','Overdue'].map(v=><button key={v} aria-pressed={scope===v} onClick={()=>filter(v)}>{v}</button>)}</div>}
 {!!pending.length&&!filtered.length&&<p>{scope==='Today'?'Nothing due today.':'No overdue tasks.'}</p>}
 {!pending.length&&<p>No outstanding tasks.</p>}
 {filtered.slice(0,8).map(t=><div key={t.id} className="line-item"><span>{t.title}<small className={t.due_date&&t.due_date<date?'db-late':''}>{t.assignee} · {t.due_date||'No deadline'}</small></span>
 {(admin||t.assigned_to===me.id)?<button onClick={()=>act('tasks/'+t.id,{status:'completed',percent_completed:100})}>Complete</button>:<Link to={'/chat?userId='+t.assigned_to}>Message</Link>}</div>)}
 {lead&&data.team.length>0&&<form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await act('tasks',Object.fromEntries(new FormData(f)),'POST'))f.reset()}}>
 <input name="title" aria-label="Task title" placeholder="Task title" required/><select required name="assigned_to" aria-label="Assign to"><option value="">Choose teammate</option>{data.team.map(p=><option value={p.id} key={p.id}>{p.fullname}</option>)}</select><input type="date" name="due_date" aria-label="Due date"/><button>Assign</button></form>}
 <Link to={admin?'/admin/tasks':'/profile/tasks'}>View tasks <ArrowRight/></Link></>,
 agenda:<><h2><CalendarDays/>Today’s schedule</h2>{!schedule.length&&<p>No events planned today.</p>}{schedule.map((i,n)=><div className="line-item" key={n}><strong>{i.time}</strong>{i.title}</div>)}<Link to="/home">{data.personal.filter(i=>!i.done&&!i.time).length} personal tasks · Open planner</Link></>,
 team:(admin||lead)&&<><h2><Users/>Workload <small>{data.team.length}</small></h2>{!data.team.length&&<p>No direct reports assigned.</p>}{data.team.slice(0,8).map(p=><Link className="line-item" key={p.id} to={'/profile/'+p.id}><span>{p.fullname}<small>{p.department||p.job_title}</small></span>{p.pending} open</Link>)}{admin&&<Link to="/access">Manage access</Link>}</>,
 recognition:<><h2><Heart/>Your recognition</h2>{!data.notes.length&&<p>Appreciations from your team will appear here.</p>}{data.notes.map(p=><div className="line-item" key={p.id}><span>{p.message}<small>{p.sender} · {p.category}</small></span></div>)}<Link to="/recognition">Appreciate a colleague</Link></>,
 analytics:admin&&<Suspense fallback="Loading analytics…"><Company/></Suspense>
 }
 return <>
 {params.has('task')&&<section className="df-card mb-4"><h2>{selected?.title||'Task unavailable'}</h2>
 {selected&&<p>{selected.assignee} · {selected.status} · {selected.due_date||'No deadline'}</p>}
 <Link to="/dashboard" replace>Clear search result</Link></section>}
 <header className="db-header"><h2>Dashboard</h2><Link to="/feed"><Heart size={16}/>Team feed</Link><button disabled={syncing} aria-label="Refresh dashboard" onClick={()=>{sync(true);refresh(v=>v+1)}}><RefreshCw size={17}/></button></header><MeetingStrip/>
 <Focus data={data} date={date} act={act}/>
 <Copilot compact/>
 <WorkspacePulse tagline={tagline} data={data} date={date} refresh={()=>refresh(v=>v+1)}/>
 <details className="df-options"><summary><SlidersHorizontal size={16}/>Customize dashboard</summary>
 {order.filter(k=>panels[k]).map(k=><div className="line-item" key={k}><span>{k}</span>
 <button onClick={()=>act('workspace/preferences',{order:[k,...order.filter(x=>x!==k)],hidden})}>Move first</button>
 {k!=='tasks'&&<button onClick={()=>act('workspace/preferences',{order,hidden:hidden.includes(k)?hidden.filter(x=>x!==k):[...hidden,k]})}>{hidden.includes(k)?'Show':'Hide'}</button>}</div>)}</details>
 {msg&&<p role="alert">{msg}</p>}
 <div className="df-grid">{order.filter(k=>panels[k]&&!hidden.includes(k)).map(k=><section key={k} className={k==='analytics'?'df-wide':'df-card'}>{panels[k]}</section>)}</div>
 </>
}
