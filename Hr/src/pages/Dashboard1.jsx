import {useState,useEffect,lazy,Suspense} from 'react'
import {Link} from 'react-router-dom'
import {api} from '../services/api'
const Company=lazy(()=>import('./Company'))
const keys=['tasks','agenda','team','recognition','analytics']
export default function Dashboard(){
 const [data,set]=useState(null),[msg,notify]=useState(''),[rev,refresh]=useState(0)
 const date=new Date().toLocaleDateString('sv-SE')
 useEffect(()=>{
  const c=new AbortController()
  api('workspace/today?date='+date,{signal:c.signal}).then(set).catch(e=>{if(!c.signal.aborted)notify(e.message)})
  return ()=>c.abort()
 },[rev,date])
 async function act(path,body,method='PUT'){
  try{await api(path,{method,body});notify('');refresh(n=>n+1);window.dispatchEvent(new Event('tasks-updated'));return true}
  catch(e){notify(e.message)}
 }
 if(!data)return <p role="status">{msg||'Loading workspace…'}</p>
 const me=JSON.parse(localStorage.user),admin=data.role==='Admin',lead=data.role==='Manager'
 const pending=data.tasks.filter(t=>t.status!=='completed')
 const schedule=[...data.meetings,...data.personal.filter(i=>i.time)].sort((a,b)=>(a.time||'').localeCompare(b.time))
 const {order=keys,hidden=[]}=data.dashboard
 const panels={
 tasks:<><h2>Open assignments · {pending.length}</h2>
 {!pending.length&&<p>No outstanding tasks.</p>}
 {pending.slice(0,8).map(t=><div key={t.id} className="line-item"><span>{t.title}<small>{t.assignee} · {t.due_date||'No deadline'}</small></span>
 {(admin||t.assigned_to===me.id)?<button onClick={()=>act('tasks/'+t.id,{status:'completed',percent_completed:100})}>Complete</button>:<Link to={'/chat?userId='+t.assigned_to}>Message</Link>}</div>)}
 {lead&&data.team.length>0&&<form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await act('tasks',Object.fromEntries(new FormData(f)),'POST'))f.reset()}}>
 <input name="title" placeholder="Task title" required/><select required name="assigned_to"><option value="">Choose teammate</option>{data.team.map(p=><option value={p.id} key={p.id}>{p.fullname}</option>)}</select><input type="date" name="due_date"/><button>Assign</button></form>}
 <Link to={admin?'/admin/tasks':'/profile/tasks'}>View tasks</Link></>,
 agenda:<><h2>Today’s schedule</h2>{!schedule.length&&<p>No events planned today.</p>}{schedule.map((i,n)=><div className="line-item" key={n}><strong>{i.time}</strong>{i.title}</div>)}<Link to="/home">{data.personal.filter(i=>!i.done&&!i.time).length} personal tasks · Open planner</Link></>,
 team:(admin||lead)&&<><h2>Workload · {data.team.length} people</h2>{!data.team.length&&<p>No direct reports assigned.</p>}{data.team.slice(0,8).map(p=><Link className="line-item" key={p.id} to={'/profile/'+p.id}><span>{p.fullname}<small>{p.department||p.job_title}</small></span>{p.pending} open</Link>)}{admin&&<Link to="/access">Manage access</Link>}</>,
 recognition:<><h2>Your recognition</h2>{!data.notes.length&&<p>Appreciations from your team will appear here.</p>}{data.notes.map(p=><div className="line-item" key={p.id}><span>{p.message}<small>{p.sender} · {p.category}</small></span></div>)}<Link to="/recognition">Appreciate a colleague</Link></>,
 analytics:admin&&<Suspense fallback="Loading analytics…"><Company/></Suspense>
 }
 return <>
 <details className="df-options"><summary>Customize dashboard</summary>
 {order.filter(k=>panels[k]).map(k=><div className="line-item" key={k}><span>{k}</span>
 <button onClick={()=>act('workspace/preferences',{order:[k,...order.filter(x=>x!==k)],hidden})}>Move first</button>
 {k!=='tasks'&&<button onClick={()=>act('workspace/preferences',{order,hidden:hidden.includes(k)?hidden.filter(x=>x!==k):[...hidden,k]})}>{hidden.includes(k)?'Show':'Hide'}</button>}</div>)}</details>
 <p role="status">{msg}</p>
 <div className="df-grid">{order.filter(k=>panels[k]&&!hidden.includes(k)).map(k=><section key={k} className={k==='analytics'?'df-wide':'df-card'}>{panels[k]}</section>)}</div>
 </>
}
