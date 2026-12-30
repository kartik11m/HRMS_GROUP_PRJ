import {useEffect,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {ArrowUpRight,Check,CheckCircle2,HeartPulse,LockKeyhole,Plus,RefreshCw,Sprout,Target,Users} from 'lucide-react'
import {api} from '../services/api'
import {Apply} from './recruitment/Shared'
import './development.css'

const endpoint='workspace/development/'
const format=d=>new Date(d+'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
const complete=s=>s.level>=s.aim&&!!s.evidence
function Field({label,name,value='',max=160,area=false,optional=false,type='text'}){
 const props={name,defaultValue:value||'',required:!optional,maxLength:max}
 return <label>{label}{area?<textarea {...props} rows={3}/>:<input {...props} type={type}/>}</label>
}
function Form({action,save,children,label,extra={}}){
 return <form onSubmit={async ev=>{
  ev.preventDefault()
  const form=ev.currentTarget,values=Object.fromEntries(new FormData(form))
  for(const key of ['mentor','handler','level','aim','mood','load','satisfaction'])if(key in values)values[key]=Number(values[key])
  if(action==='offer')values.available=!!values.available
  if(await save({action,...extra,...values}))form.closest('details')?.removeAttribute('open')
 }}>{children}<button className="dev-main">{label}</button></form>
}
function Scale({name,label,value,ends}){
 return <div className="dev-scale"><strong>{label}</strong><div>{[1,2,3,4,5].map(n=><label key={n}><input type="radio" name={name} required defaultChecked={value===n} value={n} aria-label={label+' '+n+' of 5'}/><span>{n}</span></label>)}</div><small>{ends}</small></div>
}
function Step({step:s={},save}){
 return <Form action="step" extra={{id:s.id}} label="Save milestone" save={save}>
 <Field name="skill" label="Skill" value={s.skill} max={80}/>
 <Field name="milestone" label="What will you deliver?" max={300} value={s.milestone}/>
 <Scale name="level" label="Current level" value={s.level||1} ends="1 · Learning to 5 · Expert"/>
 <Scale name="aim" label="Target level" value={s.aim||4} ends="1 · Learning to 5 · Expert"/>
 <Field label="Due date" name="due" type="date" value={s.due}/>
 <Field area optional name="evidence" label="Evidence of progress (optional)" max={800} value={s.evidence}/>
 </Form>
}
function Roadmap({data,save}){
 const {plan,steps}=data
 const done=steps.filter(complete).length
 const percent=steps.length?Math.round(100*done/steps.length):0
 const next=steps.find(s=>!complete(s))
 return <div className="dev-columns"><section>
 <article><div className="dev-row"><h2><Target size={21}/>{plan.goal||'Choose a career goal'}</h2>{plan.target&&<small>By {format(plan.target)}</small>}</div>
 <details open={!plan.goal}><summary>{plan.goal?'Edit career goal':'Start your roadmap'}</summary>
 <Form action="plan" save={save} label="Save goal"><Field label="Target role or outcome" name="goal" value={plan.goal} max={100}/><Field name="target" label="Target date" type="date" value={plan.target}/></Form></details></article>
 <h2>Skill milestones</h2>
 <details className="dev-add"><summary><Plus size={16}/> Add a milestone</summary><Step save={save}/></details>
 {steps.map(s=><article key={s.id}><div className="dev-row"><h3>{s.skill}</h3><small>{complete(s)?'✓ Achieved':format(s.due)}</small></div><p>{s.milestone}</p>
 <progress max={s.aim} value={Math.min(s.level,s.aim)}/><small>Level {s.level} · Target {s.aim}</small>
 {s.evidence&&<p>{s.evidence}</p>}
 <details><summary>Update progress</summary><Step step={s} save={save}/><button onClick={()=>confirm('Remove this milestone?')&&save({action:'remove',id:s.id})}>Remove milestone</button></details></article>)}
 </section><section><article className="dev-readiness"><h3>Promotion preparation</h3><div className="dev-ring" style={{'--progress':percent*3.6+'deg'}}><b>{percent}%</b></div>
 <strong>{done} of {steps.length} milestones evidenced</strong><p>Your private self-assessment. Each milestone counts when you reach the target and add evidence. Promotion decisions stay with your company.</p></article>
 <article><h3>Next step</h3><p>{next?(next.level<next.aim?next.milestone:'Add a concrete example for '+next.skill):steps.length?'Bring your examples to a career conversation.':'Add a skill and a specific deliverable, then choose a target level.'}</p>
 <Link to="/growth?tab=Mentors">Find a mentor <ArrowUpRight size={15}/></Link></article></section></div>
}
function Mentors({data,save}){
 const {plan,mentors,pairs,id}=data
 const available=mentors.filter(m=>!pairs.some(p=>p.mentor===m.id))
 return <div className="dev-columns"><section><h2><Users size={21}/>Mentor matches</h2>
 <p>Shared keywords from your goal, skills and volunteer expertise appear first.</p>
 {available.map(m=><article key={m.id}><h3>{m.fullname} · {m.job_title||'Mentor'}</h3><p>{m.expertise}</p><small>{m.common.join(' · ')}</small>
 <details><summary>Request mentorship</summary><Form action="request" extra={{mentor:m.id}} save={save} label="Send request"><Field name="topic" label="What would you like help with?" max={240}/></Form></details></article>)}
 {!available.length&&<article>No new volunteers yet. You can offer to mentor colleagues here.</article>}</section>
 <section><article><h3>Offer mentorship</h3><Form action="offer" save={save} label="Save preferences">
 <label className="dev-check"><input type="checkbox" defaultChecked={plan.available} name="available"/>List me as a mentor</label>
 <Field name="expertise" value={plan.expertise} max={240} label="Skills to share with colleagues" area optional/></Form></article>
 <h3>Connections · {pairs.length}</h3>
 {pairs.map(p=><article key={p.id}><strong>{p.fullname}</strong><small>{p.mentor===id?'Mentee':'Mentor'} · {p.state}</small><p>{p.topic}</p>
 {p.state==='Accepted'&&<Link to={'/chat?userId='+(p.mentor===id?p.learner:p.mentor)}>Message <ArrowUpRight size={15}/></Link>}
 {(p.state==='Pending'&&p.mentor===id?['Accepted','Declined']:['Ended']).map(state=><button key={state} onClick={()=>save({action:'pair',id:p.id,state})}>{state==='Accepted'?'Accept':state==='Declined'?'Decline':p.state==='Pending'?'Cancel request':'End mentorship'}</button>)}</article>)}</section></div>
}
function Jobs({data,save,busy}){
 const [q,search]=useState('')
 const jobs=data.jobs.filter(j=>[j.title,j.location,j.description].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 return <section><input type="search" placeholder="Search roles, skills or locations" aria-label="Search opportunities" value={q} onChange={e=>search(e.target.value)}/>
 <div className="dev-cards">{jobs.map(j=><article key={j.id}><small>{j.visibility} · {j.location}</small><h2>{j.title}</h2><p>{[j.salary,j.experience].filter(Boolean).join(' · ')}</p>
 {j.common.length>0&&<small>Shared keywords · {j.common.join(', ')}</small>}<p>{j.description}</p>
 {j.applied?<strong>Application · {j.applied}</strong>:<details><summary>Apply internally</summary><Apply internal busy={busy} submit={form=>save(form,'hiring/apply/'+j.id)}/></details>}</article>)}</div>
 {!jobs.length&&<article>No matching openings. Published and internal jobs will appear here.</article>}</section>
}
function Pulse({data,save}){
 const current=data.pulses.find(p=>p.week===data.week),w=data.work
 return <div className="dev-columns"><section><article><h2><HeartPulse size={22}/>Weekly check-in</h2>
 <p>Week of {format(data.week)} · Only you see your individual scores in Dayflow. Admins see averages for completed weeks with five or more responses.</p>
 <Form action="pulse" save={save} label={current?'Update check-in':'Save check-in'}>
 <Scale name="mood" label="How are you feeling?" value={current?.mood} ends="1 · Low to 5 · Great"/>
 <Scale name="load" label="How heavy is your workload?" value={current?.load} ends="1 · Light to 5 · Overwhelming"/>
 <Scale name="satisfaction" label="How satisfied are you at work?" value={current?.satisfaction} ends="1 · Dissatisfied to 5 · Very satisfied"/>
 </Form></article></section><section><article><h3>Workload snapshot</h3>
 <div className="dev-numbers">{[[w.open,'Open'],[w.late,'Overdue'],[w.upcoming,'Due in 7 days']].map(([n,label])=><div key={label}><b>{n}</b>{label}</div>)}</div>
 <p>{current?.load>=4||w.late||w.upcoming>=5?'Consider discussing deadlines and priorities with your manager.':'Review assignments and leave space for focused work.'}</p>
 <Link to={data.admin?'/admin/tasks':'/profile/tasks'}>View tasks <ArrowUpRight size={15}/></Link></article>
 <article><h3>My last eight check-ins</h3>{data.pulses.length?data.pulses.map(p=><div className="dev-entry" key={p.week}><strong>{format(p.week)}</strong><small>Mood {p.mood} · Load {p.load} · Satisfaction {p.satisfaction}</small><progress value={p.satisfaction} max="5"/></div>):<p>Check in to track changes over time.</p>}</article></section></div>
}
function Concerns({data,save}){
 return <div className="dev-columns"><section><article><h2><LockKeyhole size={20}/>Confidential grievance</h2><p>Your name is visible to the administrator you choose. Only you and that administrator can open this conversation in Dayflow.</p>
 {data.handlers.length?<Form action="report" save={save} label="Send privately"><label>Send to<select required name="handler" defaultValue=""><option value="">Select an administrator</option>{data.handlers.map(h=><option key={h.id} value={h.id}>{h.fullname} · #{h.id}</option>)}</select></label>
 <Field name="message" label="What happened and how can we help?" area max={2500}/></Form>:<p>No other active administrator is available. Please use your company’s alternate reporting channel.</p>}</article></section>
 <section><h2>Private conversations</h2>{!data.cases.length&&<p>No conversations yet.</p>}
 {data.cases.map(c=><article key={c.id}><details><summary>{c.contact} · {c.state}</summary>
 {c.thread.map((m,i)=><div className="dev-entry" key={i}><small>{m.from} · {new Date(m.at).toLocaleString()}</small><p>{m.message}</p></div>)}
 <Form action="reply" save={save} label="Send update" extra={{id:c.id}}><Field name="message" label="Message" area max={2500}/><label>Status<select name="state"><option>{c.reporter===data.id?'Open':'In review'}</option><option>Resolved</option></select></label></Form></details></article>)}</section></div>
}
function Insights({data,save}){
 return <div className="dev-columns"><section><h2>Employee satisfaction</h2>
 <p>Organization-wide averages out of five. Completed weeks with fewer than five participants are hidden.</p>
 {!data.trends.length&&<article>No eligible weeks yet.</article>}
 {data.trends.map(t=><article key={t.week}><strong>{format(t.week)} · {t.responses} responses</strong>{['satisfaction','mood','load'].map(k=><div key={k}><small>{k} · {t[k]}</small><progress max="5" value={t[k]}/></div>)}</article>)}</section>
 <section><h2>Anonymous feedback</h2>{!data.notes.length&&<p>No feedback yet.</p>}
 {data.notes.map(n=><article key={n.id}><small>{n.topic}</small><p>{n.message}</p><details><summary>{n.response?'Reviewed · View action':'Record follow-up'}</summary><Form action="review" extra={{id:n.id}} save={save} label="Save action"><Field area name="response" value={n.response} label="Admin-only action note" max={600}/></Form></details></article>)}</section></div>
}
const panels={Roadmap,Mentors,Opportunities:Jobs,'Check-in':Pulse,Confidential:Concerns,Insights}
export default function Development({page}){
 const growth=page==='growth'
 const [params,go]=useSearchParams(),[data,set]=useState(null),[revision,reload]=useState(0),[busy,wait]=useState(false),[error,warn]=useState(''),[msg,tell]=useState('')
 const tabs=growth?['Roadmap','Mentors','Opportunities']:['Check-in','Feedback','Confidential',...(data?.admin?['Insights']:[])]
 const tab=tabs.includes(params.get('tab'))?params.get('tab'):tabs[0],Panel=panels[tab]
 useEffect(()=>{
  const c=new AbortController()
  api(endpoint+page,{signal:c.signal}).then(r=>{if(!c.signal.aborted)set({...r,revision})}).catch(e=>{if(!c.signal.aborted)warn(e.message)})
  return ()=>c.abort()
 },[page,revision])
 async function save(body,path=endpoint+page){
  if(busy)return false
  wait(true);warn('');tell('')
  try{
   const result=await api(path,{method:'POST',body})
   tell(body.action==='feedback'?'Anonymous feedback submitted.':result.sent===false?'Application saved. Email delivery failed.':body instanceof FormData?'Application submitted.':'Saved successfully.')
   reload(v=>v+1)
   return true
  }catch(e){warn(e.message);return false}
  finally{wait(false)}
 }
 return <div className={'dev '+(growth?'career':'well')}>
 <header><div><small>{growth?<Sprout size={18}/>:<HeartPulse size={18}/>} {growth?'Career development':'Employee voice'}</small>
 <h1>{growth?'My growth':'Wellbeing'}</h1><p>{growth?'Build skills, find mentors and explore your next role.':'Check in with yourself and share what could improve.'}</p>
 <Link to={growth?'/wellbeing':'/growth'}>{growth?'Open wellbeing':'Explore growth'}<ArrowUpRight size={16}/></Link></div>
 <div aria-hidden="true" className="dev-art"><i/><i/><i/>{growth?<Sprout/>:<HeartPulse/>}</div></header>
 <div className="dev-row dev-tabs">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{go({tab:t});warn('');tell('')}}>{t}</button>)}
 <button aria-label="Refresh" onClick={()=>{warn('');reload(n=>n+1)}}><RefreshCw size={16}/></button></div>
 {error&&<div role="alert">{error}</div>}{msg&&<div role="status"><Check size={17}/>{msg}</div>}
 {data?<fieldset key={tab+data.revision} disabled={busy||(revision!==data.revision&&!error)}>
 {Panel?<Panel data={data} save={save} busy={busy}/>:<article><h2><CheckCircle2 size={20}/>Anonymous feedback</h2><p>Admins receive the category and message without your name, account ID or a submission time. Leave out identifying details. For a reply, use Confidential.</p>
 <Form action="feedback" save={save} label="Submit anonymously"><label>Category<select name="topic">{['Culture','Leadership','Workload','Other'].map(t=><option key={t}>{t}</option>)}</select></label>
 <Field area name="message" max={1500} label="What would make work better?"/></Form></article>}
 </fieldset>:!error&&<p>Loading…</p>}</div>
}
