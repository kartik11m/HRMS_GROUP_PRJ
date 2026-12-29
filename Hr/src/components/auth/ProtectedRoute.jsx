import {useState,useEffect} from 'react'
import {Navigate,useLocation} from 'react-router-dom'
import {api} from '../../services/api'

export default function ProtectedRoute({children}){
 const {pathname,search}=useLocation()
 const token=localStorage.getItem('token')
 const [session,setSession]=useState(null)
 const [attempt,retry]=useState(0)
 useEffect(()=>{
  if(!token)return
  const controller=new AbortController()
  async function check(){
   try{
    const me=await api('workspace/me',{signal:controller.signal})
    if(controller.signal.aborted||token!==localStorage.getItem('token'))return
    const previous=JSON.parse(localStorage.getItem('user')||'{}')
    localStorage.setItem('user',JSON.stringify({...previous.id===me.id?previous:{},...me}))
    window.dispatchEvent(new Event('user-updated'))
    setSession({token,role:me.role,platform:me.platformEligible})
   }catch{if(!controller.signal.aborted)setSession({error:true})}
  }
  check()
  window.addEventListener('focus',check)
  const timer=setInterval(check,60000)
  return ()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',check)}
 },[token,attempt])
 if(!token)return <Navigate to="/login" state={{destination:pathname+(pathname==='/meetings'?search:'')}} replace/>
 if(session?.error)return <main className="account"><section className="account-card"><h1>Connection lost</h1><button onClick={()=>retry(n=>n+1)}>Try again</button></section></main>
 if(session?.token!==token)return <div className="day-loading" role="status">Opening your workspace…</div>
 if(!session.platform&&/^\/platform/i.test(pathname))return <Navigate to="/dashboard" replace/>
 if(session.role==='Employee'&&/^\/insights/i.test(pathname))return <Navigate to="/dashboard" replace/>
 if(session.role!=='Admin'&&/^\/(admin\/|archived-users|recruitment\/\w|access|branding|subscription)/i.test(pathname))return <Navigate to="/dashboard" replace/>
 return children
}
