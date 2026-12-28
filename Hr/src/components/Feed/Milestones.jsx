import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {ArrowLeft,ArrowUpRight,Plus,Search,TrendingUp,Trophy,X,MessageCircle} from 'lucide-react'
import {api} from '../../services/api'
import {Avatar} from '../Profile/People'
import {disabled,job} from '../Profile/person'
import './milestones.css'

const month=m=>/^\d{4}-\d\d$/.test(m)?new Date(m+'-01T12:00').toLocaleDateString(undefined,{month:'long',year:'numeric'}):m
const stage=r=>({accepted:'Approved',published:'Pending',pending:'Pending',rejected:'Declined',cancelled:'Cancelled'})[r.status]||r.status

function Editor({item,award,people,close,save}){
 const ref=useRef(null)
 const [busy,wait]=useState(false),[error,warn]=useState(''),[team,setTeam]=useState([]),[id,pick]=useState('')
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 const person=people.find(u=>u.id===Number(id||item.user_id))
 const now=new Date(),current=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')
 async function submit(e){
  e.preventDefault()
  const fields=Object.fromEntries(new FormData(e.currentTarget))
  wait(true);warn('')
  try{await save({...fields,userId:Number(id),team,status:e.nativeEvent.submitter?.value})}
  catch(err){warn(err.message);wait(false)}
 }
 const options=people.filter(u=>!disabled(u)).map(u=><option key={u.id} value={u.id}>{u.fullname} · {u.employee_id||u.email}</option>)
 return <dialog ref={ref} aria-labelledby="ms-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
 <form onSubmit={submit}><div className="ms-row"><h2 id="ms-title">{item.id?award?'Remove award?':'Review promotion':award?'Recognize a teammate':'Propose a promotion'}</h2><button type="button" aria-label="Close" disabled={busy} onClick={close}><X/></button></div>
 {item.id?<><strong>{item.fullname} · {award?month(item.month):item.new_role}</strong>
 {award?<p>This permanently removes the award and its team credits.</p>:<>
 <p>{item.reason}</p><small>Salary note · {item.salary||'None'}</small>
 <p>Approval updates the job title and shares it with your organization. Payroll and permissions stay unchanged.</p></>}</>:<>
 <label>Employee<select required value={id} onChange={e=>pick(e.target.value)}><option value="">Choose a teammate</option>{options}</select></label>
 {person&&<small>{job(person)} · {person.department||'No department'}</small>}
 {award?<label>Award month<input type="month" name="month" defaultValue={current} max={current} required/></label>:<>
 <label>New job title<input name="title" required maxLength={100} placeholder="Senior product designer"/></label>
 <label>Salary note (optional)<input name="salary" maxLength={100} placeholder="Admin only · does not change payroll"/></label></>}
 <label>{award?'What made their work stand out?':'Why are they ready? (admin only)'}<textarea name={award?'description':'reason'} required maxLength={1200} rows={4} placeholder="Describe a specific contribution and its impact."/></label>
 {award&&<>{team.map((m,i)=><div className="ms-row" key={i}>
 <select aria-label="Teammate" required value={m.id||''} onChange={e=>setTeam(team.map((v,j)=>i===j?{...v,id:Number(e.target.value)}:v))}><option value="">Teammate</option>{options}</select>
 <input required aria-label="Contribution" placeholder="Contribution" maxLength={100} value={m.role} onChange={e=>setTeam(team.map((v,j)=>i===j?{...v,role:e.target.value}:v))}/>
 <button type="button" aria-label="Remove teammate" onClick={()=>setTeam(team.filter((_,j)=>j!==i))}><X/></button></div>)}
 {team.length<20&&<button type="button" onClick={()=>setTeam([...team,{role:''}])}><Plus/>Credit a teammate</button>}</>}
 </>}
 {error&&<p role="alert">{error}</p>}
 <div className="ms-row">{item.id&&!award&&<button disabled={busy} value="rejected">Decline</button>}
 <button className="ms-main" disabled={busy} value="accepted">{busy?'Saving…':item.id?award?'Remove award':'Approve promotion':award?'Publish award':'Submit for review'}</button></div>
 </form></dialog>
}
export default function Milestones({award=false,back}){
 const me=JSON.parse(localStorage.user),admin=me.role==='Admin'
 const endpoint=award?'employee-of-month/history':'promotions/board'
 const [people,setPeople]=useState([]),[rows,setRows]=useState(null),[error,warn]=useState(''),[version,reload]=useState(0)
 const [query,search]=useState(''),[filter,choose]=useState('All'),[item,edit]=useState(null),[notice,tell]=useState('')
 useEffect(()=>{
  const controller=new AbortController(),opts={signal:controller.signal}
  Promise.all([api(endpoint,opts),api('users',opts)]).then(([data,users])=>{
   setPeople(users.users||users);setRows(award?data.sort((a,b)=>b.month.localeCompare(a.month)):data)
  }).catch(e=>{if(!controller.signal.aborted)warn(e.message)})
  return ()=>controller.abort()
 },[endpoint,version,award])
 const refresh=()=>{warn('');setRows(null);reload(v=>v+1)}
 async function save(body){
  if(!item.id)await api(endpoint,{method:'POST',body})
  else if(award)await api('employee-of-month/'+item.id,{method:'DELETE'})
  else await api(endpoint+'/'+item.id,{method:'PATCH',body})
  tell(award?item.id?'Award removed.':'Award published.':item.id?body.status==='accepted'?'Promotion approved.':'Proposal declined.':'Proposal submitted for review.')
  edit(null);choose('All');search('');refresh()
 }
 const group=r=>award?r.month.slice(0,4):stage(r)
 const all=rows||[],filters=['All',...new Set(all.map(group))]
 const visible=all.filter(r=>(filter==='All'||group(r)===filter)&&[r.fullname,r.department,r.new_role,r.description,award&&month(r.month),...(r.team||[]).map(t=>t.name)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const Icon=award?Trophy:TrendingUp
 return <main className={'ms '+(award?'':'ms-growth')}>
 <button onClick={back}><ArrowLeft/>Back to feed</button>
 <header><div><small><Icon/> {award?'Team recognition':'Career growth'}</small>
 <h1>{award?'Employee of the Month':'Promotions'}</h1>
 <p>{award?'Celebrate the people behind the work and the teammates who helped.':admin?'Review proposed moves and publish new job titles.':'Discover who’s stepping into a new role.'}</p>
 {admin&&<button disabled={!rows} onClick={()=>edit({})}><Plus/>{award?'Give an award':'Propose promotion'}</button>}</div>
 <div className="ms-art" aria-hidden="true"><Icon/></div></header>
 {notice&&<p role="status">{notice}</p>}
 {error?<p role="alert">{error} <button onClick={refresh}>Retry</button></p>:!rows?<p role="status">Loading milestones…</p>:<>
 <div className="ms-tools"><h2>{award?'Hall of fame':admin?'Promotion reviews':'New roles'} <small>{visible.length}</small></h2>
 <label><Search/><input type="search" aria-label="Search milestones" value={query} placeholder={award?'Search people or contributions':'Search people or titles'} onChange={e=>search(e.target.value)}/></label>
 <select aria-label={award?'Award year':'Review status'} value={filter} onChange={e=>choose(e.target.value)}>{filters.map(f=><option value={f} key={f}>{f==='All'?award?'All years':'All statuses':f} ({all.filter(r=>f==='All'||group(r)===f).length})</option>)}</select></div>
 {!visible.length&&<article className="ms-empty"><Icon/><h2>{rows.length?'No matching milestones':award?'No awards yet':'No promotions yet'}</h2>
 {rows.length?<button onClick={()=>{choose('All');search('')}}>Clear filters</button>:<p>{admin?award?'Choose a winner above and share what they achieved.':'Propose a new title above to start a review.':'Published milestones will appear here.'}</p>}</article>}
 <section key={filter}>{visible.map((r,i)=>{
 const u=people.find(v=>v.id===r.user_id)||{id:r.user_id,fullname:r.fullname}
 const pending=stage(r)==='Pending'
 return <article key={r.id} style={{'--delay':Math.min(i,6)*45+'ms'}}>
 <div className="ms-row"><small className="ms-tag" data-status={stage(r)}><Icon/>{award?month(r.month):stage(r)}</small>{!award&&<small>{new Date(r.decided||r.created_at).toLocaleDateString()}</small>}</div>
 <Link className="ms-person" to={'/profile/'+r.user_id}><Avatar user={u}/><div><h3>{r.fullname}</h3><p>{award?job(u):r.new_role}{r.department&&' · '+r.department}</p></div><ArrowUpRight/></Link>
 {award?<><p>{r.description}</p>{r.team.length>0&&<details><summary>Team credits ({r.team.length})</summary>{r.team.map(t=><p key={t.id}>{t.name} · {t.role}</p>)}</details>}</>:admin&&<details><summary>Private review notes</summary><p>{r.reason||'No rationale recorded'}</p><small>Salary note · {r.salary||'None'}</small></details>}
 <footer>{admin&&pending?<button className="ms-main" onClick={()=>edit(r)}>Review proposal <ArrowUpRight/></button>:me.id!==r.user_id&&(award||stage(r)==='Approved')?<Link to={'/chat?userId='+r.user_id}><MessageCircle/>Congratulate</Link>:<Link to={'/profile/'+r.user_id}>View profile <ArrowUpRight/></Link>}
 {admin&&award&&<button onClick={()=>edit(r)}>Remove</button>}</footer></article>
 })}</section></>}
 {item&&<Editor {...{item,award,people,save}} close={()=>edit(null)}/>}</main>
}
