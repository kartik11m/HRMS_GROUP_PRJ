import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {Sparkles,Check,Plus,ArrowRight,Trash2} from 'lucide-react'
import {api} from '../services/api'
import './copilot.css'

const modes={morning:'Morning plan',evening:'Evening recap',task:'Quick task',notes:'Meeting notes'}
const endpoint='workspace/intelligence'
export default function Copilot({initial,compact=false}){
 const [team,people]=useState([])
 const [mode,pick]=useState(initial||(new Date().getHours()>=17?'evening':'morning'))
 const [result,set]=useState(null),[text,input]=useState(''),[cloud,enable]=useState(false),[consent,allow]=useState(false)
 const [error,warn]=useState(''),[busy,wait]=useState(false),[saved,tell]=useState('')
 const day=new Date().toLocaleDateString('sv-SE')
 const custom=['notes','task'].includes(mode)
 useEffect(()=>{
  const c=new AbortController()
  api(endpoint,{signal:c.signal}).then(r=>{enable(r.provider);people(r.team)}).catch(()=>{})
  return ()=>c.abort()
 },[])
 function reset(){set(null);warn('');tell('');allow(false)}
 async function generate(ev){
  ev.preventDefault();wait(true);warn('');tell('')
  try{
   const r=await api(endpoint,{method:'POST',body:{mode,day,text:custom?text:'',cloud:consent,provider:cloud}})
   set({...r,items:r.items.map(t=>({...t,keep:true}))})
  }catch(e){warn(e.message)}
  finally{wait(false)}
 }
 function update(i,value){
  set({...result,items:result.items.map((t,n)=>i===n?{...t,...value}:t)})
 }
 async function assign(t,i){
  if(!t.title.trim()||!t.date||!t.owner||!confirm('Assign “'+t.title+'” to '+team.find(p=>p.id===Number(t.owner))?.fullname+'?'))return
  wait(true);warn('')
  try{
   await api('tasks',{method:'POST',body:{title:t.title.trim(),due_date:t.date,assigned_to:Number(t.owner)}})
   update(i,{assigned:true,keep:false})
   window.dispatchEvent(new Event('tasks-updated'))
   window.dispatchEvent(new Event('dayflow-plan'))
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 async function save(){
  wait(true);warn('')
  try{
   const {items,version}=await api('planner')
   const known=new Set(items.map(i=>i.date+'|'+i.title.trim().toLowerCase()))
   const next=[]
   for(const item of result.items.filter(i=>i.keep)){
    const title=item.title.trim(),key=item.date+'|'+title.toLowerCase()
    if(!title||!item.date)throw Error('Enter a title and date for every selected item.')
    if(!known.has(key))next.push({id:crypto.randomUUID(),title,date:item.date,time:'',tag:'Medium',done:false})
    known.add(key)
   }
   if(next.length)await api('planner',{method:'PUT',body:{version,items:[...items,...next]}})
   tell(next.length?next.length+' added to your planner.':'These items are already in your planner.')
   window.dispatchEvent(new Event('dayflow-plan'))
  }catch(e){warn(e.message)}
  finally{wait(false)}
 }
 return <details className={'ai-studio'+(compact?' ai-compact':'')} open={!compact}>
 <summary><Sparkles size={18}/> {initial==='notes'?'Summarize meeting notes':'Dayflow AI studio'}<ArrowRight size={16}/></summary>
 <fieldset disabled={busy}>
 <div className="ai-tabs">{Object.entries(modes).map(([k,name])=><button key={k} aria-pressed={k===mode} onClick={()=>{reset();input('');pick(k)}}>{name}</button>)}</div>
 <form onSubmit={generate}>
 {custom?<label>{mode==='task'?'Describe what you need to do':'Paste meeting notes or a transcript'}<textarea maxLength={12000} rows={mode==='notes'?6:2} required value={text} onChange={e=>{input(e.target.value);set(null);tell('')}} placeholder={mode==='notes'?'Decision: Launch on Monday. Priya will send the update tomorrow.':'Remind me to review the report on Friday'}/></label>:<p>{mode==='morning'?'Plan today around your deadlines, personal planner and meetings.':'Review completed work and choose what to carry into tomorrow.'}</p>}
 {cloud?<label className="ai-opt"><input type="checkbox" checked={consent} onChange={e=>allow(e.target.checked)}/>Send {custom?'this text':'my assignments, planner entries and meeting titles'} to {cloud} for this draft. Only share authorized information.</label>:<small>Local mode · Uses Dayflow data and text rules. Cloud generation is not configured.</small>}
 <button className="ai-primary">{busy?'Working…':consent?'Generate with '+cloud:'Create local draft'}<Sparkles size={16}/></button>
 </form>
 {error&&<p role="alert">{error}</p>}
 {result&&<div className="ai-result"><small>{result.source} · Review before saving</small><p>{result.summary}</p>
 {result.items.map((t,i)=>t.assigned?<p key={i}>✓ Assigned · {t.title}</p>:<div key={i} className="ai-task">
 <input type="checkbox" aria-label={'Include item '+(i+1)} disabled={!!t.owner} checked={t.keep} onChange={e=>update(i,{keep:e.target.checked})}/>
 <input aria-label="Task title" value={t.title} maxLength={300} onChange={e=>update(i,{title:e.target.value})}/>
 <input type="date" aria-label="Task date" value={t.date} onChange={e=>update(i,{date:e.target.value})}/>
 <button aria-label="Remove" onClick={()=>set({...result,items:result.items.filter((_,n)=>n!==i)})}><Trash2 size={16}/></button>
 {team.length>0&&<div className="ai-assign"><select aria-label="Task destination" value={t.owner||''} onChange={e=>update(i,{owner:e.target.value,keep:!e.target.value})}><option value="">My planner</option>{team.map(p=><option key={p.id} value={p.id}>{p.fullname} · #{p.id}</option>)}</select>
 {t.owner&&<button disabled={!t.title.trim()||!t.date} onClick={()=>assign(t,i)}>Assign task</button>}</div>}</div>)}
 <div className="ai-tabs"><button onClick={()=>{tell('');set({...result,items:[...result.items,{title:'',date:day,keep:true}]})}}><Plus size={15}/>Add task</button>
 <button className="ai-primary" disabled={!result.items.some(t=>t.keep)} onClick={save}><Check size={16}/>Save selected to my planner</button></div>
 {saved&&<p role="status">{saved} <Link to="/home">Open planner ↗</Link></p>}</div>}
 </fieldset></details>
}
