import {useEffect,useRef,useState} from 'react'
import {Link,useLocation,useParams} from 'react-router-dom'
import {ArrowLeft,ArrowUpRight,BriefcaseBusiness,CalendarDays,Check,ClipboardCheck,FileText,Mail,MapPin,Video,MessageSquare,Pencil,Phone,Settings,Star,X} from 'lucide-react'
import {api} from '../../services/api'
import {logout} from '../../services/auth.service'
import {Avatar,CopyEmail} from './People'
import {job} from './person'

const links=[['Feed','feed'],['Uploads','uploads'],['Referrals','referrals'],['Languages','languages'],['Location','location'],['Display','display'],['Recently deleted','deleted'],['Clear history','clear-history'],['Exit','exit']]
function Editor({user,close,saved}){
 const dialog=useRef(null)
 const [busy,wait]=useState(false),[error,warn]=useState('')
 useEffect(()=>{const d=dialog.current;d.showModal();return ()=>d.close()},[])
 async function submit(e){
  e.preventDefault()
  const body=new FormData(e.currentTarget)
  const file=body.get('profile_picture')
  if(!body.get('fullname').trim())return warn('Enter your name.')
  if(!file.size)body.delete('profile_picture')
  if(body.has('remove')){
   if(file.size)return warn('Choose a new photo or remove the current one.')
   body.delete('remove');body.set('profile_picture','')
  }
  wait(true)
  try{
   const r=await api('users/'+user.id,{method:'PUT',body})
   localStorage.user=JSON.stringify({...JSON.parse(localStorage.user),...r.user})
   window.dispatchEvent(new Event('user-updated'))
   saved(r.user)
  }catch(e){warn(e.message);wait(false)}
 }
 return <dialog className="pp-card" aria-label="Edit profile" ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)close()}}>
 <header><h2>Edit profile</h2><button disabled={busy} aria-label="Close" onClick={close}><X/></button></header>
 <form onSubmit={submit}>
 <label>Full name<input name="fullname" required maxLength={100} defaultValue={user.fullname}/></label>
 <label>Phone<input name="phone" type="tel" maxLength={30} defaultValue={user.phone}/></label>
 {user.role==='Admin'&&<label>Designation<input name="designation" defaultValue={user.designation} maxLength={100}/></label>}
 <label>Gender<input name="gender" maxLength={20} defaultValue={user.gender}/></label>
 <label>Profile photo<input name="profile_picture" type="file" accept="image/png,image/jpeg,image/webp"/></label>
 {user.profile_picture&&<label><input type="checkbox" name="remove"/> Remove current photo</label>}
 {error&&<p role="alert">{error}</p>}
 <button className="pp-main" disabled={busy}><Check/>{busy?'Saving…':'Save changes'}</button></form></dialog>
}

function Records({id,self,admin}){
 const [user,set]=useState(null),[tasks,list]=useState(null),[error,warn]=useState('')
 const [edit,show]=useState(false),[busy,wait]=useState(false),[rev,reload]=useState(0),[tab,pick]=useState('Open')
 const {state}=useLocation()
 const back='/employees'+(typeof state?.directory==='string'&&state.directory.startsWith('?')?state.directory:'')
 const canSee=self||admin
 useEffect(()=>{
  const c=new AbortController()
  api('users/'+id,{signal:c.signal}).then(r=>{if(!c.signal.aborted){set(r.user);warn('')}}).catch(e=>{if(!c.signal.aborted)warn(e.message)})
  if(canSee)api('tasks?assignedTo='+id,{signal:c.signal}).then(r=>{if(!c.signal.aborted)list(r.data.filter(t=>String(t.assigned_to)===id))}).catch(()=>{if(!c.signal.aborted)list(false)})
  const sync=()=>reload(n=>n+1)
  window.addEventListener('tasks-updated',sync)
  return ()=>{c.abort();window.removeEventListener('tasks-updated',sync)}
 },[id,canSee,rev])
 async function complete(t){
  wait(true)
  try{
   await api('tasks/'+t.id,{method:'PUT',body:{status:'completed',percent_completed:100}})
   window.dispatchEvent(new Event('tasks-updated'))
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 async function resign(){
  if(!confirm('Resigning will archive your record, delete your account and sign you out. Continue?'))return
  const reason=prompt('Reason for resignation (optional)')
  if(reason===null)return
  wait(true)
  try{await api('users/'+id,{method:'PUT',body:{status:'Resigned',resignation_reason:reason}});await logout()}
  catch(e){warn(e.message);wait(false)}
 }
 const done=tasks?tasks.filter(t=>t.status==='completed').length:0
 const visible=tasks?tasks.filter(t=>(t.status==='completed')===(tab==='Completed')):[]
 const location=[user?.location_city,user?.location_country].filter(Boolean).join(', ')
 return <div className="pp">
 <header><Link to={back}><ArrowLeft/>Employees</Link><h1>{self?'My profile':'Employee profile'}</h1>
 {user&&(self?<button className="pp-main" onClick={()=>show(true)}><Pencil/>Edit profile</button>:<><Link className="pp-main" to={'/meetings?new=1&userId='+id}><Video/>Meet</Link><Link className="pp-main" to={'/chat?userId='+id}><MessageSquare/>Message</Link></>)}</header>
 {error&&<p role="alert">{error} <button onClick={()=>reload(n=>n+1)}>Retry</button></p>}
 {!user&&!error&&<p role="status">Loading profile…</p>}
 {user&&<>
 <section className="pp-cover"><Avatar user={user}/><div><small>{user.role}</small><h2>{user.fullname}</h2><p>{job(user)}{user.department&&' · '+user.department}</p></div>
 <div className="pp-stars"><Star fill="currentColor"/><strong>{user.points??0}</strong><span>Reward points</span></div></section>
 <div className="pp-columns"><div>
 <section className="pp-card pp-contact"><h3>Contact & work</h3>
 <div><Mail/><span>Work email<a href={'mailto:'+user.email}>{user.email}</a></span><CopyEmail email={user.email}/></div>
 {user.phone&&<div><Phone/><span>Phone<a href={'tel:'+user.phone}>{user.phone}</a></span></div>}
 <div><BriefcaseBusiness/><span>Department<b>{user.department||'Not assigned'}</b></span></div>
 {user.employee_id&&<div><FileText/><span>Employee ID<b>{user.employee_id}</b></span></div>}
 {location&&<div><MapPin/><span>Location<b>{location}</b></span></div>}
 {user.date_of_joining&&<div><CalendarDays/><span>Joined<b>{user.date_of_joining.slice(0,10)}</b></span></div>}
 </section>
 {self&&<section className="pp-card"><h3>My workspace</h3><div className="pp-flex"><Link to="/profile/files"><FileText/>Documents</Link><Link to="/settings"><Settings/>Settings</Link></div>
 <details><summary>More actions</summary><div className="pp-flex">{links.map(([label,path])=><Link key={path} to={'/profile/'+path}>{label}</Link>)}<button onClick={logout}>Sign out</button><button className="pp-danger" disabled={busy} onClick={resign}>Resign</button></div></details></section>}
 </div>
 <div>
 {canSee&&<section className="pp-card pp-tasks"><header><h3><ClipboardCheck/>Assignments</h3>
 <Link to={admin?'/admin/tasks':'/profile/tasks'}>View tasks <ArrowUpRight/></Link></header>
 {tasks===null?<p>Loading tasks…</p>:tasks===false?<button onClick={()=>reload(n=>n+1)}>Retry loading tasks</button>:<>
 <p>{done} of {tasks.length} completed</p><progress max={tasks.length||1} value={done}/>
 <div className="pp-toggle">{['Open','Completed'].map(v=><button key={v} aria-pressed={tab===v} onClick={()=>pick(v)}>{v}</button>)}</div>
 {!visible.length&&<p>No {tab.toLowerCase()} assignments.</p>}
 {visible.map(t=><div className="pp-task" key={t.id}><span>{t.title}<small>{t.due_date?.slice(0,10)||'No deadline'} · {t.percent_completed||0}%</small></span>
 {tab==='Open'&&<button disabled={busy} onClick={()=>complete(t)}><Check/>{admin?'Certify':'Complete'}</button>}</div>)}</>}</section>}
 <section className="pp-card pp-note"><h3>{self?'Celebrate your team':'Send a thank-you'}</h3><p>Recognize a teammate’s contribution in the team feed.</p><Link to="/feed">Team feed <ArrowUpRight/></Link></section>
 </div></div>
 {edit&&<Editor user={user} close={()=>show(false)} saved={u=>{show(false);set({...user,...u});reload(n=>n+1)}}/>}
 </>}
 </div>
}
export default function ProfilePage(){
 const me=JSON.parse(localStorage.user)
 const id=useParams().id||String(me.id)
 return <Records key={id} id={id} self={id===String(me.id)} admin={me.role==='Admin'}/>
}
