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
 return <div className="df-inner"><section className="df-card"><h2>Roles and reporting lines</h2>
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
