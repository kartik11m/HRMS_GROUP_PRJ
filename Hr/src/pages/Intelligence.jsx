import {useEffect,useState,createElement} from 'react'
import {Link} from 'react-router-dom'
import {Sparkles,ArrowUpRight,Workflow,CalendarDays,UserPlus,ClipboardCheck,DoorOpen,Bell,Plus,Pause,Play,Trash2,Check,ChevronRight,X,RefreshCw} from 'lucide-react'
import {api} from '../services/api'
import './intelligence.css'

const short=day=>new Date(day+'T12:00').toLocaleDateString(undefined,{weekday:'short',day:'numeric'})
const endpoint='workspace/flows'
export function Focus({data,date,act}){
 const [team,view]=useState(false),[busy,wait]=useState(false)
 const b=data.intelligence
 if(!b)return <p>Daily briefing unavailable. Your dashboard is still available below.</p>
 const admin=data.role==='Admin',personal=data.personal.filter(t=>!t.done).length
 const peak=b.coverage.reduce((best,d)=>!best||d.away>best.away?d:best,null)
 const urgent=b.overdue+b.today
 const summary=urgent?b.overdue+' overdue · '+b.today+' due today. Start with '+b.priorities[0].title+'.':b.total?'No deadlines today. Make progress on '+b.priorities[0].title+'.':'No open assignments. '+(personal?'Check your personal plan.':'Your task list is clear.')
 return <section className="dfi focus">
 <div className="fi-line"><h3><Sparkles size={19}/> Dayflow Intelligence</h3><div className="fi-tabs">
 <button aria-pressed={!team} onClick={()=>view(false)}>My day</button>
 {data.role!=='Employee'&&<button aria-pressed={team} onClick={()=>view(true)}>Coverage</button>}
 {admin&&<Link to="/automations"><Workflow size={16}/>Automations</Link>}</div></div>
 {!team?<div className="fi-focus" key="personal"><div>
 <small>{short(date)} · Daily briefing</small><h2>{summary}</h2>
 <p>{b.total} open assignments · {personal} planner items · {data.meetings.length} scheduled meetings</p>
 {b.calls[0]&&<Link to="/meetings">Next call · {b.calls[0].title} · {new Date(b.calls[0].starts).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'})}<ArrowUpRight size={16}/></Link>}
 <details><summary>How priorities work</summary><p>Deadlines, approved leave and work in progress determine the order. {b.model?'A local model also flags titles similar to tasks last edited after their deadline. Last edit is an estimate of completion.':'Personalized pattern detection starts after 15 completed tasks with deadlines, including at least three early or on-time and three late examples.'}</p></details>
 </div><div>{b.priorities.map((p,i)=><div className="fi-priority" key={p.id}><b>0{i+1}</b><Link to={'/dashboard?task='+p.id}>{p.title}<small>{p.reason} {p.deadline&&' · '+short(p.deadline)}</small></Link>
 <button aria-label={'Complete '+p.title} disabled={busy} onClick={async()=>{wait(true);try{await act('tasks/'+p.id,{status:'completed',percent_completed:100})}finally{wait(false)}}}><Check size={17}/></button></div>)}
 {!b.total&&<Link className="fi-primary" to="/home">Plan your day <ArrowUpRight size={16}/></Link>}
 {peak?.away>0&&<button onClick={()=>view(true)}>{peak.away} of {peak.total} away on {short(peak.day)} <ChevronRight size={16}/></button>}</div></div>:
 <div key="team"><p>People available after approved leave · next seven calendar days</p>
 <div className="fi-week">{b.coverage.map(d=><div key={d.day}><small>{short(d.day)}</small><strong>{d.total-d.away}/{d.total}</strong><i><b style={{width:100*(d.total-d.away)/d.total+'%'}}/></i></div>)}</div>
 {!b.warnings.length&&<p>No immediate workload or leave conflicts found.</p>}
 {b.warnings.map(w=><div className="fi-priority" key={w.id}><div><strong>{w.name} · {w.advice}</strong><small>{w.count} open · {w.urgent} overdue or due within two days · {w.clash} during leave {w.absence&&' · Away '+short(w.absence.starts)+' – '+short(w.absence.ends)}</small></div>
 <Link to={admin?'/admin/tasks':'/chat?userId='+w.id}>{admin?'Review tasks':'Message'} <ArrowUpRight size={15}/></Link></div>)}</div>}
 </section>
}

const events={
 join:['Employee joins',UserPlus,'Complete onboarding checklist for {name}','task','member',0],
 leave:['Leave approved',CalendarDays,'Plan team coverage for {name}','notify','manager',0],
 probation:['Probation ending',ClipboardCheck,'Review probation goals with {name}','review','admin',90],
 exit:['Exit approved',DoorOpen,'Collect equipment and coordinate handover for {name}','task','admin',0],
 deadline:['Deadline approaching',Bell,'Check upcoming assignment for {name}','notify','member',2]
}
const actions={task:'Create a task',notify:'Send an inbox alert',review:'Open a performance review'}
const targets={member:'Employee',manager:'Reporting manager',admin:'Administrator'}
function template(event){
 const [,,label,action,target,days]=events[event]
 return {event,label,action,target,days,due:3,department:''}
}
function describe(d){
 return events[d.event][0]+(d.department?' in '+d.department:'')+' → '+actions[d.action]+' · '+targets[d.target]
}
export default function Automations(){
 const [data,set]=useState({rules:[],history:[]}),[draft,edit]=useState(null),[history,show]=useState(false)
 const [error,warn]=useState(''),[msg,tell]=useState(''),[busy,wait]=useState(false),[rev,reload]=useState(0)
 const admin=JSON.parse(localStorage.user)?.role==='Admin'
 useEffect(()=>{
  if(!admin)return
  const c=new AbortController()
  api(endpoint,{signal:c.signal}).then(r=>{if(!c.signal.aborted)set(r)}).catch(e=>{if(!c.signal.aborted)warn(e.message)})
  return ()=>c.abort()
 },[rev,admin])
 async function save(path='',method='POST',body){
  wait(true);warn('');tell('')
  try{
   const result=await api(endpoint+path,{method,body})
   if(!path){edit(null);show(false)}
   tell(path==='/check'?result.processed+' eligible events processed.':method==='DELETE'?'Workflow removed. Existing work was kept.':'Workflow saved.')
   reload(x=>x+1)
  }catch(e){warn(e.message)}
  finally{wait(false)}
 }
 if(!admin)return <div className="dfi flows">Only administrators can manage automations.</div>
 const update=fields=>edit({...draft,...fields})
 return <div className="dfi flows">
 <header><div><small><Sparkles size={16}/> Dayflow Intelligence</small><h1>Automations</h1>
 <p>{data.rules.filter(r=>r.enabled).length} active workflows · Checked every minute while Dayflow runs</p>
 <button onClick={()=>edit(template('join'))}><Plus size={17}/>New workflow</button></div><Workflow className="fi-art"/></header>
 <h2>Start with a trigger</h2>
 <div className="fi-templates">{Object.entries(events).map(([key,[label,Icon]])=><button key={key} aria-pressed={draft?.event===key} onClick={()=>edit(template(key))}>{createElement(Icon,{size:23})}{label}</button>)}</div>
 {draft&&<form onSubmit={ev=>{ev.preventDefault();save('','POST',draft)}}>
 <div className="fi-line"><h3>{draft.id?'Edit workflow':'Build a workflow'}</h3><button type="button" aria-label="Close editor" onClick={()=>edit(null)}><X size={18}/></button></div>
 <div className="fi-fields">
 <label>When<select disabled={!!draft.id} value={draft.event} onChange={ev=>edit(template(ev.target.value))}>{Object.entries(events).map(([k,[name]])=><option key={k} value={k}>{name}</option>)}</select></label>
 <label>Department (optional)<input maxLength={100} placeholder="All departments" value={draft.department} onChange={ev=>update({department:ev.target.value})}/></label>
 {['probation','deadline'].includes(draft.event)&&<label>{draft.event==='deadline'?'Days before deadline':'Probation length in days'}<input required type="number" min={draft.event==='deadline'?0:1} max={draft.event==='deadline'?30:365} value={draft.days} onChange={ev=>update({days:Number(ev.target.value)})}/></label>}
 <label>Then<select value={draft.action} onChange={ev=>update({action:ev.target.value,...(ev.target.value==='review'?{target:'admin'}:{})})}>{Object.entries(actions).filter(([k])=>draft.event==='deadline'?k==='notify':k!=='review'||draft.event==='probation').map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>
 <label>Recipient<select disabled={draft.action==='review'||draft.event==='exit'} value={draft.target} onChange={ev=>update({target:ev.target.value})}>{Object.entries(targets).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>
 {draft.action==='task'&&<label>Days to complete<input type="number" required min="0" max="90" value={draft.due} onChange={ev=>update({due:Number(ev.target.value)})}/></label>}
 </div>
 <label>{draft.action==='review'?'Review goals':draft.action==='notify'?'Inbox message':'Task title'}<input required maxLength={150} value={draft.label} onChange={ev=>update({label:ev.target.value})}/></label>
 <p>Use {'{name}'} for the employee’s name. {draft.target==='manager'&&'If no manager is available, admins receive the work.'} {draft.target!=='member'&&'Admin alerts go to all active admins. Tasks and reviews go to the first active admin when assigned to admins.'}</p>
 <div className="fi-preview"><small>Preview · {describe(draft)}</small><strong>{draft.label.replaceAll('{name}','Alex')}</strong>
 <p>{draft.event==='probation'?'Runs once within seven days before the calculated end date, including existing staff.':draft.event==='deadline'?'Includes existing open assignments in the selected window.':'Applies to new events after activation.'}</p></div>
 <button className="fi-primary" disabled={busy||!draft.label.trim()}>{draft.id?'Save changes':'Activate workflow'} <ArrowUpRight size={16}/></button></form>}
 {error&&<p role="alert">{error}</p>}{msg&&<p role="status">{msg}</p>}
 <div className="fi-line"><div className="fi-tabs"><button aria-pressed={!history} onClick={()=>show(false)}>Workflows · {data.rules.length}</button><button aria-pressed={history} onClick={()=>{show(true);reload(x=>x+1)}}>Run history</button></div>
 <button disabled={busy} onClick={()=>save('/check')}><RefreshCw size={16}/>Run eligible now</button></div>
 {history?data.history.length?data.history.map(h=><article key={h.id}><strong>{h.label}</strong><small>{h.result} · {new Date(h.ran).toLocaleString()}</small></article>):<p>No runs yet. Completed actions appear here.</p>:
 data.rules.length?data.rules.map(r=><article key={r.id} className="fi-line"><div><small>{r.enabled?'Active':'Paused'} · {r.runs} runs</small><strong>{r.label}</strong><p>{describe(r)}</p></div>
 <div className="fi-tabs"><button disabled={busy} onClick={()=>{edit(r);window.scrollTo({top:0})}}>Edit</button><button disabled={busy} onClick={()=>save('/'+r.id,'PUT',{enabled:!r.enabled})}>{r.enabled?<Pause size={16}/>:<Play size={16}/>}{r.enabled?'Pause':'Resume'}</button><button disabled={busy} aria-label={'Remove '+r.label} onClick={()=>confirm('Delete this workflow? Existing tasks and reviews will stay.')&&save('/'+r.id,'DELETE')}><Trash2 size={16}/></button></div></article>):<p>Choose a trigger above to create your first workflow.</p>}
 </div>
}
