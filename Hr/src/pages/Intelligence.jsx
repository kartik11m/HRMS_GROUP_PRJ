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
 {b.warnings.map(w=><div className="fi-priority" key={w.id}><div><strong>{w.name} · {w.advice}</strong><small>{w.count} open · {w.urgent} overdue or due within two days · {w.clash} during leave {w.absence&&' · Away '+short(w.absence.starts)+' – '+short(w.absence.ends)}</small>
 {w.swap&&<div className="fi-swap">Consider {w.swap.name} ({w.swap.pending} open) for “{w.swap.title}”. Check availability first.
 {admin&&<button disabled={busy} onClick={async()=>{if(!confirm('Reassign '+w.swap.title+' to '+w.swap.name+'?'))return;wait(true);try{await act('tasks/'+w.swap.task,{assigned_to:w.swap.to})}finally{wait(false)}}}>Reassign</button>}</div>}</div>
 <Link to={admin?'/admin/tasks':'/chat?userId='+w.id}>{admin?'Review tasks':'Message'} <ArrowUpRight size={15}/></Link></div>)}</div>}
 </section>
}

const events={
 daily:['Daily',CalendarDays,'Plan your day, {name}','notify','member',0],
 weekly:['Weekly',CalendarDays,'Review weekly priorities, {name}','notify','member',0],
 join:['Employee joins',UserPlus,'Complete onboarding checklist for {name}','task','member',0],
 leave:['Leave approved',CalendarDays,'Plan team coverage for {name}','notify','manager',0],
 probation:['Probation ending',ClipboardCheck,'Review probation goals with {name}','review','admin',90],
 exit:['Exit approved',DoorOpen,'Collect equipment and coordinate handover for {name}','task','admin',0],
 deadline:['Deadline approaching',Bell,'Check upcoming assignment for {name}','notify','member',2]
}
const actions={email:'Send email',task:'Create a task',notify:'Send an inbox alert',review:'Open a performance review'}
const targets={member:'Employee',manager:'Reporting manager',admin:'Administrator'}
function template(event){
 const [,,label,action,target,days]=events[event]
 return {event,label,action,target,days,due:3,department:''}
}
function describe(d){
 return (d.config?.events||[d.event]).map(t=>events[t][0]).join(' or ')+' → '+(d.config?.steps||[d]).map(s=>actions[s.action]+' · '+targets[s.target]).join(' → ')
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

 return <div className="dfi flows">
 <header><div><small><Sparkles size={16}/> Dayflow Intelligence</small><h1>Automations</h1>
 <p>{data.rules.filter(r=>r.enabled).length} active workflows · Checked every minute while Dayflow runs</p>
 <button onClick={()=>edit(template('join'))}><Plus size={17}/>New workflow</button></div><Workflow className="fi-art"/></header>
 <h2>Start with a trigger</h2>
 <div className="fi-templates">{Object.entries(events).map(([key,[label,Icon]])=><button key={key} aria-pressed={draft?.event===key} onClick={()=>edit(template(key))}>{createElement(Icon,{size:23})}{label}</button>)}</div>
 {draft&&<Builder key={draft.id||draft.event} draft={draft} edit={edit} busy={busy} save={save}/>}
 {error&&<p role="alert">{error}</p>}{msg&&<p role="status">{msg}</p>}
 <div className="fi-line"><div className="fi-tabs"><button aria-pressed={!history} onClick={()=>show(false)}>Workflows · {data.rules.length}</button><button aria-pressed={history} onClick={()=>{show(true);reload(x=>x+1)}}>Run history</button></div>
 <button disabled={busy} onClick={()=>save('/check')}><RefreshCw size={16}/>Run eligible now</button></div>
 {history?data.history.length?data.history.map(h=><article key={h.id}><strong>{h.label}</strong><small>{h.result} {h.emails>0&&(" · "+h.sent+"/"+h.emails+" emails sent · "+h.failed+" failed")} · {new Date(h.ran).toLocaleString()}</small></article>):<p>No runs yet. Completed actions appear here.</p>:
 data.rules.length?data.rules.map(r=><article key={r.id} className="fi-line"><div><small>{r.enabled?'Active':'Paused'} · {r.runs} runs</small><strong>{r.label}</strong><p>{describe(r)}</p></div>
 <div className="fi-tabs"><button disabled={busy} onClick={()=>{edit(r);window.scrollTo({top:0})}}>Edit</button><button disabled={busy} onClick={()=>save('/'+r.id,'PUT',{enabled:!r.enabled})}>{r.enabled?<Pause size={16}/>:<Play size={16}/>}{r.enabled?'Pause':'Resume'}</button><button disabled={busy} aria-label={'Remove '+r.label} onClick={()=>confirm('Delete this workflow? Existing tasks and reviews will stay.')&&save('/'+r.id,'DELETE')}><Trash2 size={16}/></button></div></article>):<p>Choose a trigger above to create your first workflow.</p>}
 </div>
}

function Builder({draft,edit,save,busy}){
 const saved=draft.config||{}
 const [triggers,trigger]=useState(saved.events||[draft.event])
 const [steps,change]=useState(saved.steps||[{action:draft.action,target:draft.target,label:draft.label,due:draft.due}])
 const [drag,dragging]=useState(null)
 const [zone,setZone]=useState(saved.zone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC')
 const [days,setDays]=useState(draft.days)
 const deadline=triggers.includes('deadline'),review=triggers.length===1&&triggers[0]==='probation',exit=triggers.includes('exit')
 const scheduled=triggers.some(t=>['daily','weekly'].includes(t))
 function move(i,n){
  if(i===null||i===n||n<0||n>=steps.length)return
  const copy=[...steps]
  copy.splice(n,0,...copy.splice(i,1));change(copy);dragging(null)
 }
 function patch(i,values){change(steps.map((s,j)=>i===j?{...s,...values}:s))}
 function toggle(k){
  const next=triggers.includes(k)?triggers.filter(t=>t!==k):[...triggers,k]
  if(!next.length)return
  if(next.includes('deadline')&&steps.some(s=>s.action==='task')||next.length>1&&steps.some(s=>s.action==='review'))return
  if(next.includes('exit'))change(steps.map(s=>({...s,target:'admin'})))
  if(next.includes('deadline')&&days>30)setDays(7)
  if(next.includes('probation')&&!days)setDays(7)
  trigger(next)
 }
 function submit(ev){
  ev.preventDefault()
  const f=Object.fromEntries(new FormData(ev.currentTarget))
  if(steps.some(s=>s.action==='email')&&!confirm('Activate real email delivery for matching employees? Scheduled workflows run once per matching employee.'))return
  save('','POST',{id:draft.id,event:triggers[0],days:Number(days),department:f.department,config:{steps,events:triggers,role:f.role,minimum:Number(f.minimum),zone:scheduled?zone:'UTC',time:f.time||'09:00',weekday:Number(f.weekday||1)}})
 }
 return <form className="fi-builder" onSubmit={submit}>
 <div className="fi-line"><h3>{draft.id?'Edit workflow':'New workflow'}</h3><button type="button" aria-label="Close builder" onClick={()=>edit(null)}><X size={18}/></button></div>
 <section className="fi-node"><small>01 · WHEN ANY TRIGGER FIRES</small>
 <div className="fi-tabs">{Object.entries(events).map(([key,[label]])=><button type="button" key={key} disabled={(key==='deadline'&&steps.some(s=>s.action==='task'))||(!triggers.includes(key)&&steps.some(s=>s.action==='review'))} aria-pressed={triggers.includes(key)} onClick={()=>toggle(key)}>{label}</button>)}</div>
 {steps.some(s=>s.action==='review')&&<p>Reviews require the probation trigger alone.</p>}
 {steps.some(s=>s.action==='task')&&<p>Deadline triggers cannot create new tasks.</p>}
 <div className="fi-fields">
 {(deadline||triggers.includes('probation'))&&<label>{deadline?'Deadline lookahead':'Probation length'} in days<input type="number" min={triggers.includes('probation')?1:0} max={deadline?30:365} value={days} required onChange={e=>setDays(Number(e.target.value))}/></label>}
 {scheduled&&<><label>Time<input required type="time" name="time" defaultValue={saved.time||'09:00'}/></label>
 <label>Time zone<select value={zone} onChange={e=>setZone(e.target.value)}>{[...new Set([zone,'UTC',...(Intl.supportedValuesOf?.('timeZone')||[])])].map(z=><option key={z}>{z}</option>)}</select></label></>}
 {triggers.includes('weekly')&&<label>Weekday<select name="weekday" defaultValue={saved.weekday||1}>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((d,i)=><option value={i+1} key={d}>{d}</option>)}</select></label>}</div>
 </section>
 <section className="fi-node"><small>02 · IF ALL CONDITIONS MATCH</small>
 <div className="fi-fields"><label>Department<input name="department" placeholder="All departments" maxLength={100} defaultValue={draft.department}/></label>
 <label>Role<select name="role" defaultValue={saved.role||''}><option value="">Any role</option><option>Employee</option><option>Manager</option><option>Admin</option></select></label>
 <label>Minimum open tasks<input type="number" min="0" max="500" required name="minimum" defaultValue={saved.minimum||0}/></label></div></section>
 {steps.map((s,i)=><section className="fi-node fi-step" key={i} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(drag,i)}}>
 <div className="fi-line"><small draggable onDragStart={()=>dragging(i)} onDragEnd={()=>dragging(null)}>⠿ DRAG · ACTION {i+1}</small><div className="fi-tabs">
 <button type="button" aria-label="Move up" disabled={!i} onClick={()=>move(i,i-1)}>↑</button><button type="button" aria-label="Move down" disabled={i===steps.length-1} onClick={()=>move(i,i+1)}>↓</button>
 <button type="button" disabled={steps.length===1} aria-label="Remove action" onClick={()=>change(steps.filter((_,j)=>i!==j))}><Trash2 size={15}/></button></div></div>
 <div className="fi-fields"><label>Action<select value={s.action} onChange={e=>patch(i,{action:e.target.value,...(e.target.value==='review'?{target:'admin'}:{})})}>{Object.entries(actions).filter(([key])=>!(key==='review'&&!review||key==='task'&&deadline)).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
 <label>Recipient<select value={s.target} disabled={exit||s.action==='review'} onChange={e=>patch(i,{target:e.target.value})}>{Object.entries(targets).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
 {s.action==='task'&&<label>Days to complete<input type="number" min={0} max={90} required value={s.due} onChange={e=>patch(i,{due:Number(e.target.value)})}/></label>}</div>
 <label>{s.action==='task'?'Task title':s.action==='review'?'Goals':'Message'}<input required maxLength={150} value={s.label} onChange={e=>patch(i,{label:e.target.value})}/></label>
 <p>{s.label.replaceAll('{name}','Alex')}</p>
 </section>)}
 <button type="button" disabled={steps.length>=6} onClick={()=>change([...steps,{action:'notify',target:exit?'admin':'member',label:'Reminder for {name}',due:0}])}><Plus size={16}/>Add action</button>
 <div className="fi-preview"><strong>{triggers.length} triggers · {steps.length} actions</strong>
 <p>Use {'{name}'} for the employee. Admin alerts and emails reach all active admins. Tasks and reviews go to the first active admin if assigned to admins. Missing managers fall back to admins.</p>
 {scheduled&&<p>Runs once per matching employee for each schedule, including today if the time has passed.</p>}
 {deadline&&<p>Includes current open tasks in the selected window.</p>}
 {triggers.includes('probation')&&<p>Includes employees within seven days of their calculated probation end.</p>}</div>
 <button className="fi-primary" disabled={busy||steps.some(s=>!s.label.trim())}>{draft.id?'Save changes':'Activate workflow'} <ArrowUpRight size={16}/></button>
 </form>
}
