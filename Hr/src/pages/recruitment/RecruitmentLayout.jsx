import {useEffect,useState} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {api} from '../../services/api'
import {ArrowUpRight,Copy,Plus,Search,Download,GripVertical,RefreshCw} from 'lucide-react'
import {Job,Apply,Modal,Progress} from './Shared'

const stages=['APPLIED','REVIEW','INTERVIEW','OFFER','ACCEPTED','HIRED','REJECTED','DECLINED']
const labels=['Applied','Review','Interview','Offer','Accepted','Hired','Rejected','Declined']
const label=s=>labels[stages.indexOf(s)]||s
const terminal=a=>['HIRED','DECLINED'].includes(a.status)
const targets=a=>terminal(a)?[]:a.status==='ACCEPTED'?['HIRED']:['APPLIED','REVIEW','INTERVIEW','OFFER','REJECTED'].filter(s=>s!==a.status||s==='INTERVIEW')
function Fields({stage}){
 if(stage==='INTERVIEW')return <>
 <label>Local date and time<input required type="datetime-local" name="date"/></label>
 <label>Interviewer<input required name="interviewer" maxLength={100}/></label>
 <label>Meeting link or address<input name="location" required maxLength={300}/></label></>
 if(stage==='OFFER')return <>
 <label>Compensation including currency and period<input name="salary" required maxLength={100}/></label>
 <label>Start date<input name="start" type="date" required/></label>
 <label>Offer terms<textarea required rows="5" name="terms" maxLength={2500}/></label></>
 return null
}
function Visibility({value,change}){
 return <select name="visibility" aria-label="Job visibility" value={value} onChange={change}>{['Internal','Public','Closed'].map(s=><option key={s}>{s}</option>)}</select>
}
function RoleForm(){
 return <>
 <label>Job title<input required maxLength={100} name="title"/></label>
 <label>Location<input required name="location" maxLength={100}/></label>
 <label>Experience<input name="experience" maxLength={50}/></label>
 <label>Salary range<input name="salary" maxLength={50}/></label>
 <label>Description<textarea rows="5" required name="description" maxLength={5000}/></label>
 <label>Visibility<Visibility/></label><small>Public roles and pay ranges can be seen by anyone with the careers link.</small></>
}
export default function RecruitmentLayout(){
 const me=JSON.parse(localStorage.user),admin=me.role==='Admin'
 const path=useLocation().pathname.split('/').pop()
 const [tab,select]=useState(admin?({applications:'Pipeline',interviews:'Interviews',offers:'Offers'})[path]||'Jobs':'Jobs')
 const [data,set]=useState(null),[busy,wait]=useState(false),[error,warn]=useState(''),[notice,tell]=useState('')
 const [dialog,open]=useState(null),[query,search]=useState(''),[role,pick]=useState('')
 async function load(){
  try{set(await api('hiring'))}catch(e){warn(e.message)}
 }
 useEffect(()=>{load()},[])
 const {org,jobs=[],people=[]}=data||{},url=location.origin+'/careers/'+org?.slug
 const match=s=>s.toLowerCase().includes(query.toLowerCase().trim())
 const filtered=people.filter(a=>(!role||String(a.job_id)===role)&&match([a.name,a.title,a.email,a.hiring?.source].join(' ')))
 const a=dialog?.a,stage=dialog?.stage
 function show(value){warn('');tell('');open(value)}
 function move(person,target){
  if(!person||!targets(person).includes(target))return
  show({title:target===person.status?'Reschedule interview':'Move to '+label(target),a:person,stage:target})
 }
 async function copy(text){
  try{await navigator.clipboard.writeText(text);tell('Link copied.')}catch{show({title:'Copy this link',text})}
 }
 async function save(path,body,method='POST'){
  if(busy)return
  wait(true);warn('');tell('')
  try{
   const result=await api(path,{body,method})
   open(null)
   tell(result.sent===false?'Saved, but email failed. Open the candidate to retry.':path==='enroll/invite'?'Employee invitation sent. Valid for 24 hours.':result.sent?'Saved and email sent.':'Changes saved.')
   await load()
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 async function download(letter=false){
  try{
   const blob=await api(letter?'offers/'+a.legacyLetter+'/download':'hiring/resume/'+a.id,{blob:true})
   const link=document.createElement('a')
   link.href=URL.createObjectURL(blob);link.download=(letter?'offer-':'resume-')+a.id+'.pdf';link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  }catch(e){warn(e.message)}
 }
 function submit(e){
  e.preventDefault()
  const fields=Object.fromEntries(new FormData(e.currentTarget))
  if(!stage)return save('hiring/jobs',fields)
  if(fields.date)fields.date=new Date(fields.date).toISOString()
  save('hiring/candidates/'+a.id,{...fields,stage,previous:a.status},'PATCH')
 }
 const card=p=><button className="hire-card" key={p.id} draggable={!terminal(p)} onDragStart={e=>e.dataTransfer.setData('text/plain',String(p.id))} onClick={()=>show({title:p.name,a:p})}>
 <strong><GripVertical/>{p.name}</strong><small>{p.title} · {p.hiring.source||'Direct'}</small>
 {p.status==='INTERVIEW'&&p.hiring.meeting&&<small>{new Date(p.hiring.meeting.date).toLocaleString()}</small>}</button>
 const meeting=p=>p.hiring.meeting||p.legacyMeeting
 const interviews=filtered.filter(meeting).sort((x,y)=>Date.parse(meeting(x).date)-Date.parse(meeting(y).date))
 const offers=filtered.filter(p=>p.hiring.offer||p.legacyOffer)
 const results=jobs.filter(j=>match(j.title+' '+j.location))
 return <main className="hire">
 <div className="hire-row"><div className="hire-actions"><a href={url} target="_blank" rel="noreferrer">Careers site <ArrowUpRight/></a>
 <button onClick={()=>copy(url)}><Copy/>Share site</button><button aria-label="Refresh recruitment" onClick={()=>{warn('');load()}}><RefreshCw/></button></div>
 {admin&&<button className="hire-main" onClick={()=>show({title:'Create opening'})}><Plus/>New job</button>}</div>
 {!dialog&&error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {data&&<>
 {admin&&<div className="hire-stats">{[['Open jobs',jobs.filter(j=>j.visibility!=='Closed').length],['Applications',people.length],['Interviews',people.filter(p=>p.status==='INTERVIEW').length],['Offers pending',people.filter(p=>p.status==='OFFER').length],['Hired',people.filter(p=>p.status==='HIRED').length]].map(([name,n])=><article key={name}><small>{name}</small><h2>{n}</h2></article>)}</div>}
 <div className="hire-row"><div className="hire-actions">{(admin?['Jobs','Pipeline','Interviews','Offers','Insights']:['Jobs']).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{select(t);search('');pick('');tell('')}}>{t}</button>)}</div>
 <div className="hire-actions">{tab!=='Jobs'&&<select aria-label="Filter by role" value={role} onChange={e=>pick(e.target.value)}><option value="">All jobs</option>{jobs.map(j=><option value={j.id} key={j.id}>{j.title}</option>)}</select>}
 <label className="hire-search"><Search/><input type="search" value={query} onChange={e=>search(e.target.value)} placeholder={tab==='Jobs'?'Search openings':'Search candidates'} aria-label="Search"/></label></div></div>
 {tab==='Insights'?<section className="hire-jobs">
 <article className="hire-stack"><h2>Where applicants came from</h2>{['Careers','Referral','Internal','Direct'].map(source=>{
 const rows=filtered.filter(p=>(p.hiring.source||'Direct')===source)
 return <div key={source}><div className="hire-row"><strong>{source}</strong><small>{rows.length} applied · {rows.filter(p=>p.status==='HIRED').length} hired</small></div>
 <progress aria-label={source} value={rows.length} max={filtered.length||1}/></div>
 })}</article>
 <article className="hire-stack"><h2>Hiring outcomes</h2>
 <div className="hire-row">Application to hire<strong>{filtered.length?Math.round(100*filtered.filter(p=>p.status==='HIRED').length/filtered.length)+'%':'—'}</strong></div>
 <div className="hire-row">Offers accepted<strong>{offers.filter(p=>['ACCEPTED','HIRED'].includes(p.status)).length} of {offers.length}</strong></div>
 <div className="hire-row">Awaiting initial review<strong>{filtered.filter(p=>p.status==='APPLIED').length}</strong></div>
 <small>Based on the selected role and search results.</small></article></section>:tab==='Jobs'?<>
 {!admin&&<p>Apply with your employee account or copy a personal referral link for a public role. Referral links last 30 days.</p>}
 {!results.length&&<article>{query?'No matching roles.':admin?'Create an opening to start hiring. Publish it to receive external applications.':'No openings right now.'}</article>}
 <section className="hire-jobs">{results.map(j=>{
 const link=url+'/'+j.id,own=people.find(p=>p.job_id===j.id&&(!admin||p.hiring.owner===me.id))
 return <Job key={j.id} job={j}>
 <div className="hire-actions">{admin?<><Visibility value={j.visibility} change={e=>{const visibility=e.target.value;if(confirm('Change '+j.title+' to '+visibility+'? '+(visibility==='Public'?'Anyone can view and apply.':'')))save('hiring/jobs/'+j.id,{visibility},'PATCH')}}/>
 <button onClick={()=>{pick(String(j.id));search('');select('Pipeline')}}>{people.filter(p=>p.job_id===j.id).length} applicants</button></>:<small>{j.visibility}</small>}
 {j.referral&&<>{admin&&<button onClick={()=>copy(link)}><Copy/>Job link</button>}<button onClick={()=>copy(link+'?ref='+encodeURIComponent(j.referral))}>Refer someone</button></>}
 {own?<strong>{label(own.status)}</strong>:j.visibility!=='Closed'&&<button className="hire-main" onClick={()=>show({title:j.title,job:j})}>Apply internally</button>}</div></Job>
 })}</section></>:tab==='Pipeline'?<>
 <small>Drag to change stages or open a candidate for actions. Only candidates can accept or decline offers.</small>
 <section className="hire-board">{[...stages,...new Set(filtered.map(p=>p.status).filter(s=>!stages.includes(s)))].map(s=>{
 const group=filtered.filter(p=>p.status===s)
 return <section key={s} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(filtered.find(p=>p.id===Number(e.dataTransfer.getData('text/plain'))),s)}}>
 <h3>{label(s)} · {group.length}</h3>{group.map(card)}{!group.length&&<small>No candidates</small>}</section>
 })}</section></>:<>
 {(tab==='Interviews'?interviews:offers).map(p=><article className="hire-row" key={p.id}><div><h2>{p.name}</h2><p>{p.title} · {tab==='Interviews'?new Date(meeting(p).date).toLocaleString()+' · '+label(p.status):label(p.status)}</p></div><button onClick={()=>show({title:p.name,a:p})}>View candidate <ArrowUpRight/></button></article>)}
 {!(tab==='Interviews'?interviews:offers).length&&<article>Move a candidate in the pipeline to {tab==='Interviews'?'schedule an interview.':'send an offer.'}</article>}</>}
 </>}
 {dialog&&<Modal title={dialog.title} busy={busy} error={error} close={()=>show(null)}>
 {dialog.text?<input readOnly value={dialog.text} onFocus={e=>e.target.select()}/>:dialog.job?<><p>Applying as {me.fullname} · {me.email}</p><Apply internal busy={busy} submit={body=>save('hiring/apply/'+dialog.job.id,body)}/></>:stage||!a?
 <form onSubmit={submit}>{stage?<><strong>{a.name} · {a.title}</strong><Fields stage={stage}/><small>This updates the candidate portal and emails {a.email}. {stage==='HIRED'&&!a.hiring.owner&&'Open the hired profile to send the employee invitation separately.'}</small></>:<RoleForm/>}
 <button className="hire-main" disabled={busy}>{busy?'Saving…':stage?'Confirm and email':'Create job'}</button></form>:<>
 <p>{a.email} · {a.hiring.source||'Direct'} {a.hiring.referrer&&'via '+a.hiring.referrer}</p>
 <Progress a={{...a,meeting:meeting(a),offer:a.hiring.offer||a.legacyOffer}}/><p>{a.hiring.letter}</p>
 <div className="hire-actions">{a.legacyLetter&&<button onClick={()=>download(true)}>Previous offer PDF</button>}{a.pdf&&<button onClick={()=>download()}><Download/>Résumé</button>}
 <button disabled={busy} onClick={()=>save('hiring/candidates/'+a.id,{resend:true},'PATCH')}>Resend tracking link</button>
 {a.status==='HIRED'&&!a.hiring.owner&&<button className="hire-main" disabled={busy} onClick={()=>{if(confirm('Invite '+a.email+' to join the employee workspace?'))save('enroll/invite',{email:a.email})}}>Invite as employee</button>}</div>
 <details><summary>Private screening notes</summary><form onSubmit={e=>{e.preventDefault();save('hiring/notes/'+a.id,{notes:e.currentTarget.notes.value},'PUT')}}><textarea name="notes" aria-label="Private screening notes" maxLength={3000} defaultValue={a.hiring.notes} rows="4"/><button disabled={busy}>Save notes</button></form></details>
 {!terminal(a)&&<><h3>Next step</h3><div className="hire-actions">{targets(a).map(s=><button disabled={busy} key={s} onClick={()=>move(a,s)}>{s===a.status?'Reschedule':label(s)}</button>)}</div></>}</>}
 </Modal>}</main>
}
