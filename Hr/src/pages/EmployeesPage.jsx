import {useEffect,useState,useRef} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {Archive,ArrowUpRight,Download,LayoutGrid,List,MessageSquare,MoreHorizontal,Plus,Search,X,UserPlus,ChevronLeft,ChevronRight} from 'lucide-react'
import {api} from '../services/api'
import AddEmployeeModal from '../components/Employee/AddEmployeeModal'
import {Avatar,CopyEmail,TeamArt} from '../components/Profile/People'
import {disabled,job,presence} from '../components/Profile/person'

function download(rows){
 const cell=value=>{
  const text=String(value??'')
  return '"'+(/^\s*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"'
 }
 const table=[['ID','Full name','Email','Title','Department','Account','Presence','Points','Joined'],...rows.map(u=>[u.id,u.fullname,u.email,job(u),u.department,u.raw_status,presence(u),u.points,u.date_of_joining?.slice(0,10)])]
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF'+table.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='dayflow-employees.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
export default function EmployeesPage(){
 const me=JSON.parse(localStorage.user),admin=me.role==='Admin'
 const [people,set]=useState(null),[error,warn]=useState(''),[rev,reload]=useState(0)
 const [adding,add]=useState(false),[chosen,choose]=useState(null),[busy,wait]=useState(false)
 const [params,change]=useSearchParams()
 const menu=useRef(null)
 const grid=params.get('view')!=='list'
 const q=params.get('q')||'',dept=params.get('department')||'',status=params.get('status')||''
 function update(key,value){
  const p=new URLSearchParams(params)
  value?p.set(key,value):p.delete(key)
  if(key!=='page')p.delete('page')
  change(p,{replace:true})
 }
 useEffect(()=>{
  const refresh=()=>reload(n=>n+1)
  const online=({detail:d})=>set(rows=>rows?.map(u=>String(u.id)===String(d.userId)&&!disabled(u)?{...u,status:d.status}:u)??null)
  const events=['activity:updated','tasks-updated','focus']
  events.forEach(e=>window.addEventListener(e,refresh))
  window.addEventListener('presence:update',online)
  return ()=>{events.forEach(e=>window.removeEventListener(e,refresh));window.removeEventListener('presence:update',online)}
 },[])
 useEffect(()=>{
  const c=new AbortController(),opts={signal:c.signal}
  Promise.all([api('users',opts),api('tasks/summary',opts).catch(()=>null)]).then(([r,t])=>{
   if(c.signal.aborted)return
   const tasks=new Map(t?.data?.map(v=>[String(v.user_id),v]))
   set(r.users.map(u=>({...u,task:tasks.get(String(u.id)),status:u.id===me.id?'ACTIVE':u.status})))
   warn('')
  }).catch(e=>{if(!c.signal.aborted)warn(e.message)})
  return ()=>c.abort()
 },[rev,me.id])
 async function manage(action){
  const u=chosen
  const message={delete:'Permanently delete this employee?',Resigned:'Archive this employee and remove their account?',ACTIVE:'Enable account access?',INACTIVE:'Disable account access?'}
  if(!confirm(u.fullname+' · '+message[action]))return
  const reason=action==='Resigned'?prompt('Reason for resignation (optional)'):''
  if(reason===null)return
  wait(true)
  try{
   await api('users/'+u.id,action==='delete'?{method:'DELETE'}:{method:'PUT',body:{status:action,...(reason?{resignation_reason:reason}:{})}})
   reload(n=>n+1)
  }catch(e){warn(e.message)}finally{wait(false);menu.current.close()}
 }
 const rows=people||[]
 const departments=[...new Set(rows.map(u=>u.department).filter(Boolean))].sort()
 const filtered=rows.filter(u=>(!dept||dept===u.department)&&(!status||status===presence(u))&&[u.fullname,u.email,u.employee_id,u.department,u.designation,u.job_title,u.role].join(' ').toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>a.fullname.localeCompare(b.fullname))
 const pages=Math.max(1,Math.ceil(filtered.length/12)),page=Math.max(1,Math.min(pages,parseInt(params.get('page'))||1))
 const visible=filtered.slice((page-1)*12,page*12)
 return <div className="pp">
 <header><h1>Employees</h1>
 {admin&&<Link to="/archived-users"><Archive/>Archive</Link>}
 <button disabled={!filtered.length} onClick={()=>download(filtered)}><Download/>Export</button>
 {admin&&<button className="pp-main" onClick={()=>add(true)}><Plus/>Add employee</button>}</header>
 <section className="pp-banner"><TeamArt/><div><h2>Team directory</h2>
 <p>{people?rows.length+' '+(rows.length===1?'person':'people')+' · '+departments.length+' '+(departments.length===1?'department':'departments'):'Loading directory…'}</p>
 <div className="pp-flex"><button aria-pressed={status==='Online'} onClick={()=>update('status',status==='Online'?'':'Online')}><i/>{rows.filter(u=>presence(u)==='Online').length} online</button>
 {admin&&<Link to="/access"><UserPlus/>Invite team</Link>}</div></div></section>
 <div className="pp-toolbar"><label><Search/><input type="search" aria-label="Search employees" placeholder="Search name, email or role" value={q} onChange={e=>update('q',e.target.value)}/></label>
 <select aria-label="Department" value={dept} onChange={e=>update('department',e.target.value)}><option value="">All departments</option>{departments.map(d=><option key={d}>{d}</option>)}</select>
 <select aria-label="Presence" value={status} onChange={e=>update('status',e.target.value)}><option value="">All statuses</option>{['Online','Away','Offline','Disabled'].map(v=><option key={v}>{v}</option>)}</select>
 <div className="pp-toggle"><button aria-label="Card view" aria-pressed={grid} onClick={()=>update('view','')}><LayoutGrid/></button><button aria-label="List view" aria-pressed={!grid} onClick={()=>update('view','list')}><List/></button></div></div>
 {error&&<p role="alert">{error} <button onClick={()=>reload(n=>n+1)}>Retry</button></p>}
 {people&&<div className="pp-flex pp-result"><span aria-live="polite">{filtered.length} {filtered.length===1?'employee':'employees'}</span>{(dept||status||q)&&<button onClick={()=>change(grid?{}:{view:'list'},{replace:true})}>Clear filters <X/></button>}</div>}
 {people&&!filtered.length&&<section className="pp-card">No matches. Try another name or clear your filters.</section>}
 <div className={grid?'pp-grid':'pp-list'} key={String(grid)+page}>
 {visible.map((u,index)=>{
 const self=u.id===me.id,profile='/profile/'+u.id
 return <article className="pp-card pp-person-card" key={u.id} style={{'--delay':Math.min(index,5)*45+'ms'}}>
 <div className="pp-state"><small data-state={presence(u)}><i/>{presence(u)}</small>
 {admin&&!self&&<button aria-label={'Manage '+u.fullname} onClick={()=>{choose(u);menu.current.showModal()}}><MoreHorizontal/></button>}</div>
 <Link className="pp-bio" to={profile} state={{directory:'?'+params.toString()}}><Avatar user={u}/><div><h3>{u.fullname}{self&&<em>You</em>}</h3><p>{job(u)}{u.department&&' · '+u.department}</p></div></Link>
 <div className="pp-email"><a href={'mailto:'+u.email}>{u.email}</a><CopyEmail email={u.email}/></div>
 <div className="pp-bottom">{u.task?<span>{u.task.completed}/{u.task.total} tasks done</span>:<span>{u.points||0} pts</span>}
 {!self&&!disabled(u)&&<Link aria-label={'Message '+u.fullname} to={'/chat?userId='+u.id}><MessageSquare/></Link>}
 <Link to={profile} state={{directory:'?'+params.toString()}}>Profile <ArrowUpRight/></Link></div></article>
 })}
 </div>
 {pages>1&&<footer><button disabled={page===1} onClick={()=>update('page',page-1)}><ChevronLeft/>Previous</button>{page} / {pages}<button disabled={page===pages} onClick={()=>update('page',page+1)}>Next<ChevronRight/></button></footer>}
 <dialog ref={menu} className="pp-card" onClose={()=>choose(null)} aria-label="Manage employee">
 {chosen&&<><header><h2>{chosen.fullname}</h2><button disabled={busy} aria-label="Close" onClick={()=>menu.current.close()}><X/></button></header>
 <Link to="/access">Manage role and reporting line <ArrowUpRight/></Link>
 <button disabled={busy} onClick={()=>manage(disabled(chosen)?'ACTIVE':'INACTIVE')}>{disabled(chosen)?'Enable':'Disable'} account</button>
 <button disabled={busy} onClick={()=>manage('Resigned')}>Mark resigned</button>
 <button className="pp-danger" disabled={busy} onClick={()=>manage('delete')}>Delete employee</button></>}
 </dialog>
 {adding&&<AddEmployeeModal isOpen onClose={()=>add(false)} onUserAdded={()=>reload(n=>n+1)}/>}
 </div>
}
