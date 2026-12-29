import MeetingStrip from '../components/MeetingStrip'
import { createElement, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleCheck, LayoutGrid, Plus, Search, X, ArrowUpRight, Clock, Trash2, Sunrise } from 'lucide-react'
import { isAuthenticated } from '../services/auth.service'
import Valley from './Valley'
import './planner.css'

async function plannerRequest(options){
 const response=await fetch((import.meta.env.VITE_API_BASE||'http://localhost:3000')+'/api/planner',{
  ...options, headers:{Authorization:'Bearer '+localStorage.getItem('token'),'Content-Type':'application/json'}
 })
 if(response.status===401) throw Error('Session expired. Please sign in again.')
 if(!response.ok) throw Error(response.status===409?'Changes detected in another window. Reload to continue.':'Planner unavailable. Please try again.')
 return response.json()
}
const dayKey = date => date.toLocaleDateString('sv-SE')
const shift = (date,n) => new Date(date.getFullYear(),date.getMonth(),date.getDate()+n)
const format = (date,options) => date.toLocaleDateString('en-US',options)
const tools = {Dashboard:'dashboard', Employees:'employees', Chat:'chat', Recruitment:'recruitment', Recognition:'recognition', 'Assigned tasks':'profile/tasks', Events:'event', Profile:'profile'}
function samples(date){
 return [
  ['Review onboarding documents','High'],
  ['Prepare weekly team update','Medium'],
  ['Schedule candidate interviews','High'],
  ['Update employee handbook','Low'],
  ['Share meeting notes','Medium','',true],
  ['Team standup','Team','09:30'],
  ['Product designer interview','Hiring','11:00'],
  ['Quarterly planning','Team','14:00'],
  ['One-on-one with Maya','Personal','16:30']
 ].map(([title,tag,time='',done=false],id)=>({title,tag,time,done,id,date,sample:true}))
}
const tabs=[['Today',LayoutGrid],['My tasks',CircleCheck],['Schedule',CalendarDays]]
export default function Home(){
 const [now,setNow]=useState(()=>new Date())
 useEffect(()=>{
  const timer=setInterval(()=>setNow(new Date()),60000)
  return ()=>clearInterval(timer)
 },[])
 const today=dayKey(now)
 const signed=isAuthenticated()
 const key='dayflow.v1.'+(signed? JSON.parse(localStorage.getItem('user')||'null')?.email || 'member':'guest')
 
 const [items,setItems]=useState(()=>signed?[]:JSON.parse(localStorage.getItem(key)||'null')??samples(today))
 const [version,setVersion]=useState(null)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [legacy,setLegacy]=useState(()=>signed?(JSON.parse(localStorage.getItem(key)||'[]')).filter(i=>!i.sample):[])
 useEffect(()=>{
  if(!signed) return
  const controller=new AbortController()
  plannerRequest({signal:controller.signal}).then(data=>{
   setItems(data.items)
   setVersion(data.version)
  }).catch(e=>{if(!controller.signal.aborted)setError(e.message)})
  return ()=>controller.abort()
 },[signed])
 async function importLegacy(){
  const rows=legacy.map(i=>({...i,id:String(i.id)})).filter(i=>!items.some(j=>i.id===j.id))
  if(await save([...items,...rows])){
   localStorage.removeItem(key)
   setLegacy([])
  }
 }
 const [picked,setDate]=useState(null)
 const date=picked??now
 const [view,setView]=useState(0)
 const [filter,setFilter]=useState('All')
 const [query,setQuery]=useState('')
 const [editor,setEditor]=useState(null)
 const dialog=useRef(null)
 const selected=dayKey(date)
 const daily=items.filter(i=>i.date===selected)
 const tasks=daily.filter(i=>!i.time)
 const done=tasks.filter(i=>i.done).length
 const meetings=daily.filter(i=>i.time).sort((a,b)=>a.time.localeCompare(b.time))
 const visible=tasks.filter(i=>filter==='All'||i.done===(filter==='Completed'))
 const matches=s=>s.toLowerCase().includes(query.trim().toLowerCase())
 async function save(next){
  if(busy || (signed && version===null)) return false
  setBusy(true)
  setError('')
  try{
   if(signed){
    const data=await plannerRequest({method:'PUT',body:JSON.stringify({version,items:next})})
    setVersion(data.version)
   }else localStorage.setItem(key,JSON.stringify(next))
   setItems(next)
   dialog.current.close()
   return true
  }catch(e){setError(e.message);return false}
  finally{setBusy(false)}
 }
 function open(item=null){
  setEditor(item)
  setQuery('')
  dialog.current.showModal()
 }
 useEffect(()=>{
  function shortcut(e){
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault()
    if(!dialog.current.open) open()
   }
  }
  window.addEventListener('keydown',shortcut)
  return ()=>window.removeEventListener('keydown',shortcut)
 },[])
 async function submit(e){
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.currentTarget))
  if(!data.title.trim()) return
  const row={...editor,...data,id:editor.id??crypto.randomUUID(),sample:false}
  if(!await save(editor.id==null?[row,...items]:items.map(i=>i.id===editor.id?row:i))) return
  setDate(new Date(row.date+'T12:00'))
  setFilter('All')
  if(view) setView(row.time?2:1)
 }
 const create=event=>open({date:selected,time:event?'09:00':'',tag:event?'Team':'Medium',done:false})
 const start=shift(date,-((date.getDay()+6)%7))
 return <div className="planner">
  <header><div className="shell bar">
   <Link className="brand" to="/"><img width="36" src="/day.svg" alt=""/>Dayflow</Link>
   <nav>{tabs.map(([name,Icon],idx)=><button key={name} className={view===idx?'active':''} onClick={()=>{setView(idx);if(!idx)setDate(null)}}>{createElement(Icon)}{name}</button>)}</nav>
   <button className="search" onClick={()=>open()} aria-label="Search"><Search/><span>Search</span><kbd>Ctrl K</kbd></button>
   <Link className="login" to={signed?'/dashboard':'/login'}>{signed?'Dashboard':'Sign in'}<ArrowUpRight/></Link>
  </div></header>
  <main className="shell">{signed&&<MeetingStrip day={selected}/>}
   {error&&<div className="sync" role="alert">{error} <button onClick={()=>location.reload()}>Reload</button> <Link to="/login">Sign in</Link></div>}
   {signed&&version===null&&!error&&<p className="sync">Loading planner…</p>}
   {legacy.length>0&&version!==null&&<button className="sync" onClick={importLegacy}>Import {legacy.length} previous entries from this browser</button>}
   <div inert={busy||(signed&&version===null)}>
   <section className="scene">
    <Valley/>
    <div className="copy">
     <div className="date"><Sunrise/>{format(date,{weekday:'long',month:'long',day:'numeric'})}</div>
     <h1>{view?tabs[view][0]:today===selected?'Good '+(now.getHours()<12?'morning':now.getHours()<18?'afternoon':'evening')+'!':'Your day'}</h1>
     <p>{tasks.length-done} {tasks.length-done===1?'task':'tasks'} left and {meetings.length} {meetings.length===1?'event':'events'} {today===selected?'today':'scheduled'}.</p>
     <button className="primary" onClick={()=>create(view===2)}><Plus/>{view===2?'Add event':'Add task'}</button>
    </div>
   </section>
   <div className={'panels '+(view?'single':'')} key={view}>
    {view!==2&&<section className="panel">
     <div className="heading"><CircleCheck/><h2>My tasks</h2><small aria-live="polite">{done} of {tasks.length} done</small>
     {view===1&&<input aria-label="Task date" type="date" value={selected} onChange={e=>e.target.value&&setDate(new Date(e.target.value+'T12:00'))}/>}</div>
     <div className="track"><div style={{width:(tasks.length?100*done/tasks.length:0)+'%'}}/></div>
     <div className="filters">{['All','Pending','Completed'].map(f=><button key={f} className={filter===f?'active':''} onClick={()=>setFilter(f)}>{f}</button>)}</div>
     {visible.map(i=><div key={i.id} className="task">
      <button role="checkbox" aria-checked={i.done} aria-label={i.title} className="box" onClick={()=>save(items.map(t=>t===i?{...i,done:!i.done,sample:false}:t))}>{i.done&&<Check/>}</button>
      <button className="row" onClick={()=>open(i)}><span className={i.done?'done':''}>{i.title}</span><b className={i.tag}>{i.tag}</b></button>
     </div>)}
     {!visible.length&&<p className="empty">{filter==='Completed'?'Completed tasks will appear here.':'No tasks here. Add one to plan your day.'}</p>}
    </section>}
    {view!==1&&<section className="panel">
     <div className="heading"><CalendarDays/><h2>Schedule</h2><button className="add" onClick={()=>create(true)} aria-label="Add event"><Plus/></button></div>
     <div className="month"><strong>{format(date,{month:'long',year:'numeric'})}</strong>
      <button aria-label="Previous week" onClick={()=>setDate(shift(date,-7))}><ChevronLeft/></button><button onClick={()=>setDate(null)}>Today</button><button aria-label="Next week" onClick={()=>setDate(shift(date,7))}><ChevronRight/></button></div>
     <div className="week">{Array.from({length:7},(_,n)=>{
      const d=shift(start,n)
      return <button key={n} className={selected===dayKey(d)?'chosen':''} onClick={()=>setDate(d)}>{format(d,{weekday:'short'})}<strong>{d.getDate()}</strong></button>
     })}</div>
     {meetings.map(i=><button key={i.id} className="row event" onClick={()=>open(i)}><time>{new Date(selected+'T'+i.time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}</time><span className={i.tag}>{i.title}</span><Clock/></button>)}
     {!meetings.length&&<button className="empty" onClick={()=>create(true)}>No events scheduled. Add an event</button>}
    </section>}
   </div>
   </div><footer>Personal planner · {signed?(busy?"Saving…":"Account storage"):"Saved in this browser"} {items.some(i=>i.sample)&&<button onClick={()=>save(items.filter(i=>!i.sample))}>Clear sample entries</button>}
   <button onClick={()=>open()}>Explore HR tools <ArrowUpRight/></button></footer>
  </main>
  <dialog ref={dialog} aria-label="Planner" onClose={()=>setEditor(null)}>
   <button className="close" aria-label="Close" onClick={()=>dialog.current.close()}><X/></button>
   {error&&<p role="alert">{error}</p>}
   {editor?<form key={editor.id??'new'} onSubmit={submit}>
    <h2>{editor.id==null?'Add':'Edit'} {editor.time?'event':'task'}</h2>
    <label>Title<input autoFocus required pattern=".*\S.*" maxLength={300} name="title" defaultValue={editor.title}/></label>
    <label>Date<input required type="date" name="date" defaultValue={editor.date}/></label>
    {editor.time&&<label>Start time<input required type="time" name="time" defaultValue={editor.time}/></label>}
    <label>{editor.time?'Category':'Priority'}<select name="tag" defaultValue={editor.tag}>{(editor.time?['Team','Hiring','Personal']:['High','Medium','Low']).map(t=><option key={t}>{t}</option>)}</select></label>
    <button disabled={busy} className="primary">Save {editor.time?'event':'task'}</button>
    {editor.id!=null&&<button type="button" className="delete" onClick={()=>save(items.filter(i=>i!==editor))}><Trash2/>Delete</button>}
   </form>:<div className="results">
    <h2>Search Dayflow</h2>
    <input autoFocus type="search" placeholder="Tasks, events or HR tools" value={query} onChange={e=>setQuery(e.target.value)}/>
    <h3>HR tools {signed?'':'· Sign in required'}</h3>
    {Object.entries(tools).filter(([name])=>matches(name)).map(([name,path])=><Link key={path} to={signed?'/'+path:'/login'} state={{destination:'/'+path}}>{name}<ArrowUpRight/></Link>)}
    <h3>Planner</h3>
    {items.filter(i=>matches(i.title)).map(i=><button key={i.id} onClick={()=>setEditor(i)}>{i.title}<small>{i.date}</small></button>)}
    {!items.some(i=>matches(i.title))&&'No matching entries.'}
   </div>}
  </dialog>
 </div>
}

