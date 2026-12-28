import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {apiBase} from '../services/api'
import Valley from './Valley'

async function post(action,body){
 const response=await fetch(apiBase+'/api/enroll/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await response.json()
 if(!response.ok)throw Error(data.message||'Please try again.')
 return data
}
export default function SignUp(){
 const [mode,choose]=useState('join')
 const [token,setToken]=useState(()=>window.location.hash.slice(1))
 const [details,review]=useState(null)
 const [message,notify]=useState('')
 const [error,warn]=useState('')
 const [busy,wait]=useState(false)
 useEffect(()=>{
  if(!token)return
  let active=true
  post('inspect',{token}).then(data=>{if(active)review(data)}).catch(e=>{
   if(active){warn(e.message);setToken('')}
  })
  return ()=>{active=false}
 },[token])
 async function submit(event){
  event.preventDefault()
  const fields=Object.fromEntries(new FormData(event.currentTarget))
  warn('')
  if(mode==='invite'&&!details){
   const key=fields.link.trim().split('#').pop()
   if(!/^[a-f0-9]{64}$/.test(key))return warn('Paste the complete link from your email.')
   setToken(key)
   return
  }
  wait(true)
  try{
   await post(details?'complete':'request',details?{...fields,token}:{...fields,mode})
   notify(details?'Your account is ready. Sign in with '+details.email+'.':'Open the verification link sent to '+fields.email+' within 24 hours to set your password.')
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 return <main className="account"><div className="account-card">
  <div className="account-art"><Valley/></div>
  <Link className="wordmark" to="/"><img src="/day.svg" width="34" alt=""/>Dayflow</Link>
  <h1>{message?(details?'Welcome to Dayflow':'Check your inbox'):details?'Finish registration':'Get started'}</h1>
  {message?<p role="status">{message}</p>:token&&!details?<p role="status">Checking your link...</p>:
  <form onSubmit={submit}>
   {details?<>
    <p className="mb-4">{details.email} will join <strong>{details.company}</strong> as {details.creator?'administrator':'an employee'}.</p>
    <label>Full name<input name="fullname" required autoComplete="name" maxLength={100}/></label>
    <label>Password<input type="password" name="password" required minLength={10} maxLength={72} placeholder="At least 10 characters" autoComplete="new-password"/></label>
   </>:<>
    <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-1 bg-stone-100 rounded-xl p-1 mt-4 mb-5">
     {Object.entries({join:'Join with code',create:'Create company',invite:'Accept invite'}).map(([id,label])=>
      <button type="button" disabled={busy} key={id} aria-pressed={mode===id} onClick={()=>{choose(id);warn('')}} className={'rounded-lg min-h-11 px-1 py-2 text-sm leading-tight font-medium '+(mode===id?'bg-white shadow-sm text-violet-700':'text-stone-600')}>{label}</button>)}
    </div>
    {mode==='invite'?<label>Invitation link<input required name="link" placeholder="Paste the link from your email"/></label>:<>
     {mode==='create'?<label>Company name<input required name="company" maxLength={80} placeholder="You will be the administrator"/></label>:<label>Company code<input required name="code" placeholder="Ask your administrator"/></label>}
     <label>Work email<input required type="email" name="email" autoComplete="email" placeholder="you@company.com"/></label>
    </>}
   </>}
   {error&&<p role="alert">{error}</p>}
   <button type="submit" disabled={busy}>{busy?'Please wait...':details?'Create account':mode==='invite'?'Review invitation':'Send verification link'}</button>
  </form>}
  <p><Link to="/login" state={message&&details?.creator?{destination:"/subscription"}:null}>{message&&details?.creator?"Sign in to set up your workspace":"Back to sign in"}</Link></p>
 </div></main>
}
