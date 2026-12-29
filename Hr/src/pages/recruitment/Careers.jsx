import {useState,useEffect} from 'react'
import {Link,useParams,useLocation} from 'react-router-dom'
import {ArrowUpRight,ArrowLeft,Search} from 'lucide-react'
import {apiBase} from '../../services/api'
import {Apply,Job,Progress,Modal} from './Shared'

async function request(path,body){
 const file=body instanceof FormData
 const res=await fetch(apiBase+'/api/careers/'+path,body?{method:'POST',headers:file?{}:{'Content-Type':'application/json'},body:file?body:JSON.stringify(body)}:{})
 const data=await res.json()
 if(!res.ok)throw Error(data.message||'Please retry.')
 return data
}
export default function Careers(){
 const {slug,job}=useParams(),{hash,search}=useLocation(),token=hash.slice(1)
 const [data,set]=useState(null),[status,track]=useState(null),[query,filter]=useState('')
 const [busy,wait]=useState(false),[error,warn]=useState(''),[notice,tell]=useState(''),[link,ask]=useState(false)
 const base='/careers/'+slug
 useEffect(()=>{
  let active=true
  request(slug).then(v=>{if(active)set(v)}).catch(e=>{if(active)warn(e.message)})
  if(token)request(slug+'/status',{token}).then(v=>{if(active)track(v)}).catch(e=>{if(active)warn(e.message)})
  return ()=>{active=false}
 },[slug,token])
 async function send(route,body){
  wait(true);warn('')
  try{
   const result=await request(slug+'/'+route,body)
   if(route==='status')track(result)
   else if(route==='link'){ask(false);tell('If we have an application for that address, we’ll email a private link.')}
   else tell(result.sent?'Application received. Check your email for a tracking link.':'Application saved. Email delivery failed. Request a tracking link later.')
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 const org=data?.org,jobs=data?.jobs||[],current=jobs.find(j=>String(j.id)===job)
 const results=jobs.filter(j=>(j.title+' '+j.location).toLowerCase().includes(query.toLowerCase()))
 const color=({Ocean:'#1455ac',Forest:'#13634b',Berry:'#9a2561',Clay:'#9d4524'})[org?.palette]||'#6041d4'
 return <main className="hire hire-public" style={{'--hue':color}}><div className="hire-shell">
 <nav className="hire-row"><Link to={base} onClick={()=>{tell('');warn('');filter('')}}>{org?.logo&&<img src={org.logo} alt=""/>}{org?.name||'Careers'}</Link>
 <button onClick={()=>{ask(true);warn('')}}>Track application</button></nav>
 <header className="hire-hero"><small>{org?.name} · Careers</small><h1>{token?'Your application':job?current?.title||'Position details':'Work with us'}</h1><p>{org?.tagline||'Explore open roles and find your next opportunity.'}</p></header>
 {(token||job)&&<Link to={base} onClick={()=>{tell('');warn('')}}><ArrowLeft/>All openings</Link>}
 {!link&&error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {token?status&&<article><Progress a={status}/>{status.status==='OFFER'&&status.offer&&<div className="hire-actions">{['Accept','Decline'].map(v=><button key={v} disabled={busy} onClick={()=>{if(confirm(v+' this offer?'))send('status',{token,choice:v==='Accept'?'ACCEPTED':'DECLINED'})}}>{v} offer</button>)}</div>}</article>
 :!data?!error&&'Loading openings…':job?current?<div className="hire-pair"><Job job={current} expanded/>{!notice&&<article><h2>Apply for this role</h2><Apply busy={busy} submit={body=>{
  const ref=new URLSearchParams(search).get('ref')
  if(ref)body.set('referral',ref)
  send('apply/'+job,body)
 }}/></article>}</div>:<p>This opening is no longer available.</p>:<>
 <div className="hire-row"><h2>Open positions · {jobs.length}</h2><label className="hire-search"><Search/><input type="search" placeholder="Role or location" aria-label="Search roles" value={query} onChange={e=>filter(e.target.value)}/></label></div>
 {results.map(j=><Job job={j} key={j.id}><Link className="hire-main" to={base+'/'+j.id} onClick={()=>{tell('');warn('')}}>View &amp; apply <ArrowUpRight/></Link></Job>)}
 {!!jobs.length&&!results.length&&<p>No matching roles.</p>}{!jobs.length&&<p>No openings right now. Check back soon.</p>}</>}
 <small>Careers powered by Dayflow</small>
 {link&&<Modal title="Track your application" close={()=>{ask(false);warn('')}} busy={busy} error={error}><form onSubmit={e=>{e.preventDefault();send('link',{email:e.currentTarget.email.value})}}><label>Application email<input required type="email" name="email"/></label><button className="hire-main" disabled={busy}>Email tracking links</button></form></Modal>}
 </div></main>
}
