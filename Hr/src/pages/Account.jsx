import {useState} from 'react'
import {Link,useParams} from 'react-router-dom'
import {api} from '../services/api'
import Valley from './Valley'

export default function Account(){
 const {purpose}=useParams()
 const [token]=useState(()=>location.hash.slice(1))
 const [notice,setNotice]=useState('')
 const [busy,setBusy]=useState(false)
 const [done,setDone]=useState(false)
 const verify=purpose==='verify'
 const title=verify?'Verify your email':token?'Choose a password':'Reset password'
 async function submit(e){
  e.preventDefault()
  setBusy(true)
  const values=Object.fromEntries(new FormData(e.currentTarget))
  try{
   const data=await api('account/'+(token?'complete/':'request/')+purpose,{method:'POST',body:{token,...values}})
   if(token)history.replaceState(null,'',location.pathname)
   setNotice(token?(verify?'Email verified.':'Password updated. Sign in again.'):data.local?'Development mode. Check the local mail folder for your link.':'If your email is registered, a link will arrive shortly.')
   setDone(true)
  }catch(err){setNotice(err.message)}
  finally{setBusy(false)}
 }
 return <main className="account"><div className="account-card">
  <div className="account-art"><Valley/></div>
  <Link className="wordmark" to="/"><img width="32" src="/day.svg" alt=""/>Dayflow</Link>
  <h1>{title}</h1><p role="status">{notice}</p>
  {!done&&<form onSubmit={submit}>
   {!verify&&(token?<label>New password<input name="password" type="password" required minLength={8} autoComplete="new-password"/></label>:<label>Work email<input type="email" required name="email" autoComplete="email"/></label>)}
   <button type="submit" disabled={busy}>{token?title:'Request link'}</button>
  </form>}
  <p><Link to={verify?'/settings':'/login'}>{verify?'Back to settings':'Back to sign in'}</Link></p>
 </div></main>
}
