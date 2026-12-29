import {api} from '../services/api'
import {useEffect} from 'react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { login } from '../services/auth.service'
import Valley from './Valley'

export default function LogPage(){
 const [org,setOrg]=useState(null)
 useEffect(()=>{api('organization').then(setOrg).catch(()=>setOrg(null))},[])
 const navigate=useNavigate()
 const destination=useLocation().state?.destination
 const [visible,toggle]=useState(false)
 const [pending,setPending]=useState(false)
 const [error,setError]=useState('')
 async function submit(e){
  e.preventDefault()
  const input=new FormData(e.currentTarget)
  setPending(true)
  try {
   await login(input.get('email').trim(),input.get('password'))
   navigate(/^\/(?:[a-z][a-z/]*|meetings\?join=[a-f0-9-]{36})$/i.test(destination)?destination:'/dashboard',{replace:true})
  } catch(err) {
   setError(err instanceof TypeError?'Unable to reach the HR server. Try again shortly.':err.message)
  } finally {setPending(false)}
 }
 return <main className="account">
  <div className="account-card">
   <div className="account-art"><Valley/></div>
   <Link className="wordmark" to="/"><img src="/day.svg" width="34" alt=""/>Dayflow</Link>
   <h1>Welcome back</h1><p>Sign in to {org?.name||'your workspace'}.</p>
   <form onSubmit={submit}>
    <label>Email address<input required autoComplete="email" type="email" name="email" placeholder="you@company.com"/></label>
    <label>Password<div className="relative"><input required autoComplete="current-password" type={visible?'text':'password'} name="password"/>
    <button className="password-toggle" type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>toggle(!visible)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></label>
    {error&&<p role="alert">{error}</p>}
    <p className="mb-4 text-right"><Link to="/account/reset">Forgot password?</Link></p>
    <button disabled={pending} type="submit">{pending?'Signing in…':'Sign in'}</button>
   </form>
   {org?.signup&&<p>New to Dayflow? <Link to='/Signup'>Create account</Link></p>}
  </div>
 </main>
}
