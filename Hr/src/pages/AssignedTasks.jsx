import {createElement,useState,useEffect,useRef} from 'react'
import {Link} from 'react-router-dom'
import {Plus,List,Columns3,CalendarDays,Clock3,CheckCircle2,Search,ArrowUpRight,Layers,BadgeCheck,X,Trash2,ClipboardCheck} from 'lucide-react'
import {api} from '../services/api'
import './assigned.css'

const stages={pending:'To do',in_progress:'In progress',completed:'Completed'}
const today=()=>new Date().toLocaleDateString('sv-SE')
const done=t=>t.status==='completed'
const progress=t=>done(t)?100:Number(t.percent_completed||0)
const owner=t=>t.assigned_to_name||'Unassigned'
function change(status,t){
 return {status,percent_completed:status==='completed'?100:status==='pending'||done(t)?0:progress(t)}
}

export default function AssignedTasks(){
 const me=JSON.parse(localStorage.user),admin=me.role==='Admin',lead=me.role==='Manager'
 const [tasks,set]=useState(null),[people,team]=useState([]),[day,date]=useState(today)
 const [revision,reload]=useState(0),[busy,working]=useState(false),[error,fail]=useState(''),[notice,tell]=useState('')
 const [query,search]=useState(''),[filter,choose]=useState('All'),[person,select]=useState('')
 const [board,view]=useState(()=>localStorage.taskView==='board'),[draft,edit]=useState(null)
 const dialog=useRef(null)
 useEffect(()=>{
  const refresh=()=>reload(r=>r+1)
  const timer=setInterval(()=>date(today()),60000)
  window.addEventListener('dayflow-updates',refresh)
  window.addEventListener('focus',refresh)
  return ()=>{clearInterval(timer);window.removeEventListener('dayflow-updates',refresh);window.removeEventListener('focus',refresh)}
 },[])
 useEffect(()=>{
  const c=new AbortController(),signal=c.signal
  api('tasks',{signal}).then(r=>{if(!signal.aborted){set(r.data);fail('')}}).catch(e=>{if(!signal.aborted)fail(e.message)})
  return ()=>c.abort()
 },[revision,day])
 useEffect(()=>{
  if(!admin&&!lead)return
  const c=new AbortController()
  api(admin?'users':'workspace/today?date='+day,{signal:c.signal}).then(r=>team(admin?r.users||r.data?.users||[]:r.team)).catch(()=>{if(!c.signal.aborted)team(null)})
  return ()=>c.abort()
 },[admin,lead,day,revision])
 useEffect(()=>{if(notice){const id=setTimeout(()=>tell(''),3200);return ()=>clearTimeout(id)}},[notice])
 function open(t){
  fail('')
  edit({...t,percent_completed:progress(t)})
  dialog.current.showModal()
 }
 async function save(id,body,message){
  if(busy)return
  working(true);fail('')
  try{
   await api(id?'tasks/'+id:'tasks',{method:!id?'POST':body?'PUT':'DELETE',body})
   dialog.current.close();edit(null);tell(message)
   reload(r=>r+1);window.dispatchEvent(new Event('tasks-updated'))
  }catch(e){fail(e.message)}
  finally{working(false)}
 }
 function submit(e){
  e.preventDefault()
  const {id,title,description,assigned_to,deadline,status,percent_completed}=draft
  const body={}
  if(admin||!id){
   const current=tasks?.find(t=>t.id===id)
   const fields={title:title.trim(),description:description||'',assigned_to:Number(assigned_to)||null,due_date:deadline||null}
   for(const [key,value] of Object.entries(fields)){
    if(!current||value!==(key==='due_date'?current.deadline:current[key]))body[key]=value
   }
  }
  if(id&&(!admin||status!==tasks.find(t=>t.id===id)?.status||status!=='completed'))Object.assign(body,{status,percent_completed})
  save(id,body,id?'Changes saved':lead?'Assigned to your direct report':'Task created')
 }
 const late=t=>!done(t)&&t.deadline&&t.deadline<day
 const filters=[
  ['All',Layers,()=>true],['Due today',CalendarDays,t=>!done(t)&&t.deadline===day],
  ['Overdue',Clock3,late],['Completed',CheckCircle2,done]
 ]
 if(admin)filters.push(['To review',BadgeCheck,t=>done(t)&&!t.certified_at])
 const rows=tasks||[]
 const visible=rows.filter(filters.find(f=>f[0]===filter)[2]).filter(t=>
  (!person||String(t.assigned_to)===person)&&[t.title,t.description,owner(t),t.created_by_name].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 function move(t,s){
  if(s!==t.status)save(t.id,change(s,t),s==='completed'?'Task completed':'Moved to '+stages[s])
 }
 function card(t){
  const due=t.deadline
  return <article key={t.id} draggable={!busy} onDragStart={e=>e.dataTransfer.setData('application/dayflow',String(t.id))}>
   <button className="at-title" onClick={()=>open(t)}>
    <strong>{t.title}</strong><span>{admin?owner(t):'From '+(t.created_by_name||'Team')}{t.certified_at?' · Verified':''}</span>
   </button>
   <span className={late(t)?'at-late':''}><CalendarDays size={15}/>{!due?'No deadline':due===day?'Today':new Date(due+'T12:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:due.slice(0,4)!==day.slice(0,4)?'numeric':undefined})}</span>
   <button className="at-meter" onClick={()=>open(t)} aria-label={'Update progress for '+t.title}><i><b style={{width:progress(t)+'%'}}/></i>{progress(t)}%</button>
   <div className="at-actions">
    <select aria-label={'Status of '+t.title} value={t.status} disabled={busy} onChange={e=>move(t,e.target.value)}>{Object.entries(stages).map(([s,v])=><option key={s} value={s}>{v}</option>)}</select>
    {admin&&done(t)&&!t.certified_at?<button disabled={busy} onClick={()=>save(t.id,{status:'completed'},'Completion verified')}>Verify</button>:<button aria-label={'Open '+t.title} onClick={()=>open(t)}><ArrowUpRight size={18}/></button>}
   </div>
  </article>
 }
 return <div className="at">
 <header>
  <div><h1>Assigned tasks</h1><p>{admin?'Plan team work, track deadlines and verify results.':'Track your deadlines and share your progress.'}</p>
  {admin||lead?<button className="at-primary" onClick={()=>open({title:'',status:'pending'})}><Plus size={18}/>Assign task</button>:<Link to="/home">Daily planner <ArrowUpRight size={17}/></Link>}</div>
  <div className="at-art" aria-hidden="true"><div>{[1,2,3].map(n=><i key={n}><CheckCircle2 size={22}/></i>)}</div><BadgeCheck/></div>
 </header>
 <div className="at-stats">{filters.map(([name,Icon,test])=><button key={name} aria-pressed={name===filter} onClick={()=>choose(name)}>{createElement(Icon,{size:19})}{name}<strong>{tasks?rows.filter(test).length:'–'}</strong></button>)}</div>
 <div className="at-tools">
  <label><Search size={18}/><input type="search" aria-label="Search assignments" placeholder="Search tasks or people" value={query} onChange={e=>search(e.target.value)}/></label>
  {admin&&<select aria-label="Filter by teammate" value={person} onChange={e=>select(e.target.value)}><option value="">Everyone</option>{Array.from(new Map(rows.map(t=>[String(t.assigned_to),owner(t)])),([id,name])=><option key={id} value={id}>{name}</option>)}</select>}
  <div>{[List,Columns3].map((Icon,i)=><button key={i} aria-pressed={board===!!i} onClick={()=>{view(!!i);localStorage.taskView=i?'board':'list'}}>{createElement(Icon,{size:17})}{i?'Board':'List'}</button>)}</div>
 </div>
 {!draft&&error&&<p role="alert">{error} <button onClick={()=>reload(r=>r+1)}>Retry</button></p>}
 {notice&&<div role="status">{notice}</div>}
 {!tasks?!error&&<p>Loading assignments…</p>:!visible.length?<section className="at-empty"><ClipboardCheck size={40}/><h2>{rows.length?'No matching tasks':'No assignments yet'}</h2>
 {rows.length?<button onClick={()=>{choose('All');search('');select('')}}>Clear filters</button>:admin?'Assign a task above to get started.':'Work assigned to you will appear here.'}</section>:
 board?<div className="at-board">{Object.entries(stages).map(([s,label])=>{
  const group=visible.filter(t=>t.status===s)
  return <section key={s} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const t=visible.find(t=>String(t.id)===e.dataTransfer.getData('application/dayflow'));if(t)move(t,s)}}>
  <h2>{label} · {group.length}</h2>{group.map(card)}{!group.length&&<p>Drop a task here</p>}</section>
 })}</div>:<div>{visible.map(card)}</div>}
 <dialog ref={dialog} aria-label="Task details" onCancel={e=>{if(busy)e.preventDefault()}} onClose={()=>{edit(null);fail('')}}>
 {draft&&<form onSubmit={submit}>
 <div className="at-actions"><h2>{draft.id?'Task details':'Assign task'}</h2><button type="button" disabled={busy} aria-label="Close" onClick={()=>dialog.current.close()}><X/></button></div>
 {admin||!draft.id?<><label>Title<input required maxLength={200} value={draft.title} onChange={e=>edit({...draft,title:e.target.value})}/></label>
 <label>Description<textarea rows={3} value={draft.description||''} onChange={e=>edit({...draft,description:e.target.value})}/></label>
 <label>Assign to<select required={!admin} value={draft.assigned_to||''} onChange={e=>edit({...draft,assigned_to:e.target.value})}>
 <option value="">{admin?'Unassigned':'Choose direct report'}</option>
 {draft.assigned_to&&!people?.some(p=>String(p.id)===String(draft.assigned_to))&&<option value={draft.assigned_to}>{owner(draft)}</option>}
 {people?.map(p=><option key={p.id} value={p.id}>{p.fullname} {p.email}</option>)}</select></label>
 {!people&&<p>Could not load teammates. <button type="button" onClick={()=>reload(r=>r+1)}>Retry</button></p>}
 {lead&&people?.length===0&&<p>No direct reports available.</p>}
 <label>Due date<input type="date" value={draft.deadline||''} onChange={e=>edit({...draft,deadline:e.target.value})}/></label></>:<><strong>{draft.title}</strong><p style={{whiteSpace:'pre-wrap'}}>{draft.description}</p><p>Due {draft.deadline||'date unset'}</p></>}
 {draft.id&&<><label>Progress · {draft.percent_completed}%<input type="range" value={draft.percent_completed} onChange={e=>{const n=Number(e.target.value);edit({...draft,percent_completed:n,status:n===100?'completed':n?'in_progress':'pending'})}}/></label>
 {draft.certified_at&&<p>Verified {draft.certified_by_name&&'by '+draft.certified_by_name} · {new Date(draft.certified_at).toLocaleDateString()}</p>}
 {(admin?draft.assigned_to:draft.created_by)&&<Link to={'/chat?userId='+(admin?draft.assigned_to:draft.created_by)}>Message {admin?'assignee':'creator'} ↗</Link>}</>}
 {error&&<p role="alert">{error}</p>}
 <div className="at-actions">{admin&&draft.id&&<button type="button" className="at-late" disabled={busy} onClick={()=>{if(confirm('Delete this task permanently?'))save(draft.id,null,'Task deleted')}}><Trash2 size={16}/>Delete</button>}
 <button className="at-primary" disabled={busy||!draft.title.trim()}>{busy?'Saving…':draft.id?'Save changes':'Assign task'}</button></div>
 </form>}
 </dialog>
 </div>
}
