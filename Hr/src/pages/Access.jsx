import {useState,useEffect} from 'react'
import {api} from '../services/api'
export default function Access(){
 const [data,set]=useState(null),[msg,notify]=useState('')
 function load(){api('workspace/access').then(set).catch(e=>notify(e.message))}
 useEffect(()=>{load()},[])
 async function save(e,id){
  e.preventDefault()
  const {role,manager}=Object.fromEntries(new FormData(e.currentTarget))
  try{await api('workspace/access/'+id,{method:'PUT',body:{role,manager:role==='Employee'&&manager?Number(manager):null}});notify('Saved. This member must sign in again.');load()}catch(err){notify(err.message)}
 }
 return <div className="df-inner"><Invitations/><section className="df-card"><h2>Roles and reporting lines</h2>
 <p>Managers assign work to direct reports. Administrators manage hiring and access.</p>
 <p role="status">{msg}</p>
 {data?.members.map(m=><form key={m.id+m.role+String(m.manager_id)} className="line-item" onSubmit={e=>save(e,m.id)}>
 <span>{m.fullname}<small>{m.email}</small></span>
 {m.id===JSON.parse(localStorage.user).id?'You · Admin':<>
 <select aria-label="Role" name="role" defaultValue={m.role}><option>Employee</option><option>Manager</option><option>Admin</option></select>
 <select aria-label="Reports to" name="manager" defaultValue={m.manager_id||''}><option value="">No manager</option>{data.members.filter(u=>u.role==='Manager'&&u.id!==m.id).map(u=><option key={u.id} value={u.id}>{u.fullname}</option>)}</select>
 <button>Save</button></>}</form>)}</section>
 <section className="df-card"><h2>Recent activity</h2>{data?.events.map(e=><div className="line-item" key={e.id}><span>{e.actor} · {e.action} {e.subject} {e.details.role}<small>{new Date(e.occurred_at).toLocaleString()}</small></span></div>)}</section></div>
}

function Invitations(){
 const [org,setOrg]=useState(null),[status,say]=useState(''),[busy,wait]=useState(false)
 useEffect(()=>{api('enroll/company').then(setOrg).catch(e=>say(e.message))},[])
 async function action(event){
  event.preventDefault()
  const form=event.currentTarget
  const email=form.elements.email.value.trim()
  wait(true)
  try{
   await api('enroll/invite',{method:'POST',body:{email}})
   form.reset()
   say('Invitation sent to '+email+'. The link expires in 24 hours.')
  }catch(e){say(e.message)}finally{wait(false)}
 }
 async function rotate(){
  if(!window.confirm('Replace your company code? The old code will stop working.'))return
  try{
   const {code}=await api('enroll/rotate',{method:'POST',body:{}})
   setOrg({...org,code})
   say('Company code replaced.')
  }catch(e){say(e.message)}
 }
 return <section className="df-card">
  <h2>Invite employees{org?' to '+org.name:''}</h2>
  <form onSubmit={action} className="line-item flex-wrap">
   <input type="email" name="email" required aria-label="Employee email" placeholder="employee@company.com"/>
   <button disabled={busy}>{busy?'Sending...':'Send invitation'}</button>
  </form>
  {org?.code&&<>
   <p>Anyone with this code and a verified email can join as an employee. Share it privately.</p>
   <div className="line-item flex-wrap"><code className="break-all">{org.code}</code>
    <button onClick={()=>navigator.clipboard.writeText(org.code).then(()=>say('Code copied.')).catch(()=>say('Select and copy the code above.'))}>Copy code</button>
    <button onClick={rotate}>Replace code</button>
   </div>
  </>}
  <p role="status">{status}</p>
 </section>
}
