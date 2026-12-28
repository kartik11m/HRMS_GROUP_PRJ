import {useEffect,useState} from 'react'
import {useNavigate,useSearchParams} from 'react-router-dom'
import {Archive,ArchiveRestore,Bell,BellOff,CalendarClock,CheckCheck,Inbox as Tray,Mail,MailOpen,Megaphone,MessagesSquare,Pin,Star,Wallet,Users,ClipboardList,X} from 'lucide-react'
import {useLive,send,zone,notify} from '../services/connect'

const types={Chat:MessagesSquare,Company:Megaphone,Tasks:ClipboardList,HR:Users,Payroll:Wallet,Recognition:Star,Reminders:CalendarClock}
const stamp=v=>new Date(v).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
export default function Inbox(){
 const [mode,filter]=useState('All'),[query,search]=useState(''),[limit,more]=useState(40)
 const [params,change]=useSearchParams(),navigate=useNavigate()
 const [busy,wait]=useState(false),[error,warn]=useState('')
 const [badge]=useLive('badge')
 const [data,problem]=useLive('inbox?'+new URLSearchParams({mode,q:query,limit}))
 const admin=JSON.parse(localStorage.user).role==='Admin'
 const selected=Number(params.get('notice'))
 useEffect(()=>{more(40)},[mode,query])
 useEffect(()=>{if(selected&&data)document.getElementById('notice-'+selected)?.scrollIntoView({block:'center'})},[selected,data?.notices?.length])
 async function act(action,body={},after){
  if(busy)return
  wait(true);warn('')
  try{await send(action,body);after?.()}catch(e){warn(e.message)}finally{wait(false)}
 }
 function submit(e,action){
  e.preventDefault()
  const form=e.currentTarget,body=Object.fromEntries(new FormData(form))
  if(body.due)body.due=new Date(body.due).toISOString()
  if(action==='announce'){
   if(!confirm('Publish this announcement to everyone in your organization?'))return
   body.pinned=!!body.pinned
  }
  act(action,body,()=>{form.reset();form.parentElement.open=false})
 }
 return <div className="dc">
 <header className="dc-top"><div><span>Workspace updates</span><h1>Inbox <em>{badge?.count||0}</em></h1></div>
 <button onClick={()=>act('preferences',{muted:!badge?.muted,zone:zone()})}>{badge?.muted?<BellOff/>:<Bell/>}{badge?.muted?'Enable previews':'Mute previews'}</button>
 <button className="dc-primary" disabled={!badge?.count||busy} onClick={()=>act('readAll')}><CheckCheck/>Mark all read</button></header>
 {(problem||error)&&<p role="alert">{problem||error} <button onClick={notify}>Retry</button></p>}
 <div className="dc-grid">
 <section className="dc-card">
 <div className="dc-tools"><input placeholder="Search notifications" aria-label="Search notifications" value={query} onChange={e=>search(e.target.value)}/>
 <select aria-label="Filter inbox" value={mode} onChange={e=>filter(e.target.value)}>{['All','Unread',...Object.keys(types),'Archived'].map(m=><option key={m}>{m}</option>)}</select></div>
 {!data?<div className="dc-empty">Loading updates…</div>:data.items.length===0?<div className="dc-empty"><Tray/><b>{query?'No matches':'You’re caught up'}</b><p>{query?'Try another search.':'Updates for this view will appear here.'}</p></div>:
 data.items.map(n=>{
  const Icon=types[n.category]||Bell
  return <article className={'dc-item '+(!n.seen?'fresh':'')} key={n.id}>
   <button className="dc-open" onClick={()=>act('read',{id:n.id},()=>navigate(n.link))}><i><Icon/></i><span><small>{n.category} · {stamp(n.created)}</small>{n.title}</span></button>
   {!n.archived&&<button title={n.seen?'Mark unread':'Mark read'} onClick={()=>act(n.seen?'unread':'read',{id:n.id})}>{n.seen?<Mail/>:<MailOpen/>}</button>}
   <button title={n.archived?'Restore':'Archive'} onClick={()=>act(n.archived?'restore':'archive',{id:n.id})}>{n.archived?<ArchiveRestore/>:<Archive/>}</button>
  </article>
 })}
 {data?.items.length===limit&&limit<500&&<button onClick={()=>more(Math.min(limit+40,500))}>Show more</button>}
 </section>
 <aside>
 <section className="dc-card dc-notices">
 <h2><Megaphone/>Company board</h2>
 {admin&&<details><summary>+ New announcement</summary>
 <form onSubmit={e=>submit(e,'announce')}><input name="title" aria-label="Announcement headline" placeholder="Headline" required maxLength={120}/><textarea required name="body" maxLength={4000} aria-label="Announcement text" placeholder="Write an update for everyone…"/><label><input type="checkbox" name="pinned"/> Pin to top</label><button disabled={busy} className="dc-primary">Publish</button></form></details>}
 {!data?.notices.length&&<p>No company announcements yet.</p>}
 {[...(data?.notices||[])].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)).map(n=><article key={n.id} id={'notice-'+n.id} className={selected===n.id?'chosen':''}>
 <small>{n.pinned&&<Pin/>}{n.fullname||'Admin'} · {stamp(n.created)}</small><h3>{n.title}</h3><p>{n.body}</p>
 {admin&&<><button onClick={()=>act('pin',{id:n.id})}>{n.pinned?'Unpin':'Pin'}</button> <button onClick={()=>confirm('Remove this announcement and its inbox entries?')&&act('withdraw',{id:n.id},()=>change({}))}>Remove</button></>}
 </article>)}
 </section>
 <section className="dc-card"><h2><CalendarClock/>Reminders</h2>
 <p>Task deadlines, meetings and weekly review prompts appear here automatically in {zone()} time.</p>
 <details><summary>+ Personal reminder</summary>
 <form onSubmit={e=>submit(e,'remind')}><input name="title" required aria-label="Personal reminder" placeholder="Remind me to…" maxLength={180}/><input type="datetime-local" required name="due" aria-label="Reminder time"/><button disabled={busy} className="dc-primary">Schedule</button></form></details>
 {data?.reminders.map(r=><article className="dc-item" key={r.id}><span><small>{stamp(r.due)}</small>{r.title}</span><button aria-label="Cancel reminder" onClick={()=>act('cancel',{id:r.id})}><X/></button></article>)}
 </section></aside>
 </div></div>
}
