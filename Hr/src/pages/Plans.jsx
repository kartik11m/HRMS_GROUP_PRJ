import Billing from './Billing'
import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {Activity,ArrowUpRight,Building2,Check,ChevronRight,Clock3,Database,Layers,LockKeyhole,Mail,RefreshCw,Search,ShieldCheck,Users,X} from 'lucide-react'
import {api} from '../services/api'
import './plans.css'

const base='workspace/subscriptions'
const stamp=d=>new Date(d).toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
const day=d=>new Date(d).toISOString().slice(0,10)
const last=d=>day(Date.parse(d)-1)
const money=n=>Number(n).toLocaleString('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2})
const left=s=>Math.max(0,s.seat_limit-s.seats)
const labels={Starter:'Small teams',Team:'Growing companies',Scale:'Larger organizations',Custom:'Negotiated capacity'}
const fee=s=>s.active_tier==='Starter'||s.trial?0:Number(s.monthly_inr)

function History({items}){
 return <section className="pl-card"><h2>Recent activity</h2>
 {items.length===0&&<p>Plan changes and requests will appear here.</p>}
 {items.map(h=><article className="pl-event" key={h.id}>
 <Clock3/><div><b>{h.action}{h.details.tier?' · '+h.details.tier:''}</b>
 <small>{h.name&&h.name+' · '}{h.platform?'Platform':'Company admin'} · {stamp(h.created)}</small>
 {h.details.capacity&&<small>{h.details.capacity} seats · {money(h.details.monthly_inr)}/month {h.details.end?' through '+h.details.end:''}</small>}
 {h.details.note&&<p>{h.details.note}</p>}</div></article>)}</section>
}
function SeatMeter({s}){
 const pct=Math.min(100,Math.round(s.seats/s.seat_limit*100))
 return <div className="pl-seats"><div><b>{s.seats} / {s.seat_limit} seats</b><span>{left(s)} available</span></div>
 <div className="pl-meter" role="meter" aria-label="Seat usage" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{width:pct+'%'}}/></div></div>
}
function Subscription({data,save,busy,refresh}){
 const {subscription:s,tiers,history}=data
 const [choice,pick]=useState('')
 const [note,write]=useState('')
 const update=(action,fields={})=>save({action,revision:s.revision,...fields})
 return <>
 <section className="pl-overview">
 <div><span>{s.name}</span><h2>{s.active_tier} <em>{s.state==='Expired'?'Previous term ended':s.state}</em></h2>
 <p>{s.active_tier==='Starter'?'Free · No end date':money(fee(s))+' per month · Through '+last(s.ends)+' UTC'}</p>
 {!data.billing.contract&&s.active_tier!=='Starter'&&<button onClick={()=>{if(s.cancel||confirm('Return to Starter after this term and withdraw any pending request?'))update(s.cancel?'resume':'cancel')}}>{s.cancel?'Withdraw cancellation':'Cancel at term end'}</button>}</div>
 <div><SeatMeter s={s}/><p>{left(s)?'Each registered account uses one seat. Invitations count when accepted.':'New signups are paused until capacity is available. Existing accounts retain access.'}</p>
 <Link to="/access">Manage team <ArrowUpRight/></Link></div></section>
 <Billing data={data} refresh={refresh}/>
 <div className="pl-columns"><div className="pl-card">
 <h2>Choose capacity</h2><p>All plans include the HR workspace. For manual billing, request pricing and term dates from the platform owner. Close any Razorpay subscription before switching.</p>
 {s.requested&&<div className="pl-alert"><b>{s.requested} requested · {stamp(s.requested_at)}</b><p>{s.request_note||'Waiting for platform review.'}</p><button disabled={busy} onClick={()=>update('withdraw')}>Withdraw request</button></div>}
 {Object.entries(tiers).map(([name,n])=><div className="pl-option" key={name}>
 <Layers/><div><b>{name}</b><small>{labels[name]} · {n?n+' seats':'Flexible seats'}</small></div>
 {name==='Starter'?<span>Free</span>:<button aria-pressed={choice===name} disabled={!!data.billing.contract||!!s.requested||busy||!!(n&&n<s.seats)} onClick={()=>pick(name)}>{s.active_tier===name?'Renew':'Select'}</button>}</div>)}
 {choice&&!data.billing.contract&&!s.requested&&<form onSubmit={async e=>{e.preventDefault();if(await update('request',{tier:choice,note})){pick('');write('')}}}>
 <label>Note to platform owner<textarea placeholder="Desired number of seats or term length" maxLength={320} value={note} onChange={e=>write(e.target.value)}/></label>
 <button disabled={busy} className="pl-primary">Request {choice}</button></form>}
 <p>When a term ends, Starter capacity applies. Over-limit organizations keep their data and existing accounts.</p>
 </div><History items={history}/></div>
 </>
}

function Gate({unlock}){
 const [sent,show]=useState(false),[error,warn]=useState(''),[busy,wait]=useState(false),[code,write]=useState('')
 async function submit(verify){
  wait(true);warn('')
  try{
   const result=await api(base+(verify?'/verify':'/challenge'),{method:'POST',body:verify?{code}:{}})
   if(verify)unlock(result)
   else{show(true);write('')}
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 return <section className="pl-card pl-gate">
 <ShieldCheck/><h2>Verify platform access</h2>
 <p>Only the designated owner can access organization plans and service health. A code sent to your registered email unlocks this tab for 15 minutes.</p>
 {sent&&<form onSubmit={e=>{e.preventDefault();submit(true)}}>
 <label>Eight-digit code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{8}" maxLength={8} required value={code} onChange={e=>write(e.target.value)}/></label>
 <small>Valid for ten minutes. Five attempts per code.</small>
 <button className="pl-primary" disabled={busy}><LockKeyhole/>Unlock platform</button></form>}
 <button className={sent?'':'pl-primary'} disabled={busy} onClick={()=>submit(false)}><Mail/>{sent?'Resend code':'Email me a code'}</button>
 {error&&<p role="alert">{error}</p>}</section>
}
function Terms({company:s,tiers,save,busy,close}){
 const dialog=useRef(null)
 const [tier,choose]=useState(s.requested||s.active_tier)
 const [trial,trialMode]=useState(false)
 const [note,write]=useState('')
 const [error,warn]=useState('')
 const free=tier==='Starter'
 useEffect(()=>{
  const d=dialog.current
  d.showModal()
  return ()=>d.close()
 },[])
 async function change(action,fields={}){
  if(!note.trim())return warn('Include a note explaining the decision.')
  if(!confirm(action==='decline'?'Decline the request for '+s.name+'?':'Apply '+tier+' to '+s.name+' immediately? This replaces the current terms and resolves pending requests. No payment is taken.'))return
  const ok=await save({workspace:s.workspace,revision:s.revision,action,note,...fields},warn)
  if(ok)close()
 }
 return <dialog className="pl-card pl-dialog" ref={dialog} onCancel={close} aria-labelledby="terms-title">
 <header><h2 id="terms-title">{s.name}</h2><button aria-label="Close" onClick={close}><X/></button></header>
 <p>{s.active_tier} · {s.seats} registered members · {s.state}</p>
 {s.requested&&<div className="pl-alert"><b>Request for {s.requested}</b><p>{s.request_note}</p></div>}
 <form onSubmit={e=>{
  e.preventDefault()
  const f=Object.fromEntries(new FormData(e.currentTarget))
  change('assign',{tier,trial,price:f.price||'0',end:f.end,capacity:Number(f.capacity)||tiers[tier]})
 }}>
 <label>Plan<select value={tier} onChange={e=>choose(e.target.value)}>{Object.entries(tiers).map(([key,n])=><option key={key} disabled={!!n&&n<s.seats} value={key}>{key} · {n||'Flexible'} seats</option>)}</select></label>
 {tier==='Custom'&&<label>Seat limit<input type="number" required min={Math.max(1,s.seats)} max={100000} name="capacity" defaultValue={Math.max(s.seats,s.capacity)}/></label>}
 {!free&&<>
 <label className="pl-check"><input type="checkbox" checked={trial} onChange={e=>trialMode(e.target.checked)}/>Complimentary trial</label>
 {!trial&&<label>Agreed monthly fee in INR<input name="price" type="number" step=".01" min="0" required max="999999999.99" defaultValue={s.monthly_inr}/></label>}
 <label>Last day of term (UTC)<input type="date" name="end" min={day(Date.now())} required defaultValue={s.ends&&last(s.ends)>=day(Date.now())?last(s.ends):''}/></label></>}
 <label>Decision note visible to company admins<textarea value={note} onChange={e=>write(e.target.value)} required maxLength={320}/></label>
 <small>Changes take effect immediately. Fees are recorded for manual billing. No funds will move.</small>
 {error&&<p role="alert">{error}</p>}
 <button disabled={busy} className="pl-primary">Apply terms</button>
 {s.requested&&<button type="button" disabled={busy} onClick={()=>change('decline')}>Decline request</button>}
 </form></dialog>
}
function Status({service:s}){
 const backup=s.backup?.verified
 const fresh=backup&&Date.now()-Date.parse(backup)<36*3600000
 const reminders=s.reminders&&Date.now()-Date.parse(s.reminders)<150000&&!s.reminderFailures
 const rows=[
 ['Database',s.dbMs+' ms · '+s.waiting+' waiting',!s.discrepancies&&s.waiting<5],
 ['Seats',s.discrepancies+' mismatched counts',!s.discrepancies],
 ['Reminders',s.reminders?stamp(s.reminders)+' · '+s.reminderFailures+' failures':'Awaiting first run',reminders],
 ['Email',s.mail?'Configured':'Unavailable',s.mail],
 ['Cloud backup',fresh?stamp(backup)+' · '+s.backup.tables+' tables':backup?'Stale · '+stamp(backup):'No verified run recorded',fresh],
 ['HTTP since restart',s.errors+' server errors / '+s.requests+' requests',!s.errors]
 ]
 return <section className="pl-card"><h2>Service health</h2>
 <p>Process uptime · {Math.floor(s.uptime/3600)}h {Math.floor(s.uptime/60)%60}m</p>
 {rows.map(([label,value,ok])=><div className="pl-condition" key={label}><i className={ok?'ok':''}/><span><b>{label}</b><small>{value}</small></span></div>)}
 <small>Backup status reflects local encryption verification. Cloud replication is checked separately.</small>
 </section>
}

function Platform({data,save,busy}){
 const {companies,tiers,history,service}=data
 const [search,find]=useState(''),[filter,show]=useState('All'),[selected,select]=useState(null)
 const [section,tab]=useState('Organizations')
 const matches=companies.filter(c=>(filter==='All'||(filter==='Requests'?c.requested:c.active_tier===filter))&&c.name.toLowerCase().includes(search.trim().toLowerCase()))
 const stats=[
 [Building2,'Organizations',companies.length],[Users,'Registered seats',companies.reduce((sum,c)=>sum+c.seats,0)],
 [Layers,'Plan requests',companies.filter(c=>c.requested).length],[Activity,'Monthly contract value',money(companies.reduce((sum,c)=>sum+fee(c),0))]
 ]
 return <>
 <div className="pl-stats">{stats.map(([Icon,label,value])=><div key={label}><span><Icon/>{label}</span><strong>{value}</strong></div>)}</div>
 <p>Contract value includes current terms until expiry. It excludes trials and does not measure cash received.</p>
 <div className="pl-columns">
 <div>
 <nav>{['Organizations','Activity'].map(t=><button key={t} aria-pressed={section===t} onClick={()=>tab(t)}>{t}</button>)}</nav>
 {section==='Activity'?<History items={history}/>:<section className="pl-card">
 <div className="pl-search"><Search/><input type="search" aria-label="Find organization" placeholder="Find organization" value={search} onChange={e=>find(e.target.value)}/>
 <select aria-label="Filter plans" value={filter} onChange={e=>show(e.target.value)}>{['All','Requests',...Object.keys(tiers)].map(t=><option key={t}>{t}</option>)}</select></div>
 {!matches.length&&<p>No matching organizations.</p>}
 {matches.map(s=><article key={s.workspace} className="pl-org">
 <header><div><h3>{s.name}</h3><small>{s.workspace==='public'?'Original workspace':'ID · '+s.workspace.slice(-8)}</small></div>
 <em>{s.active_tier} · {s.state}</em></header>
 <SeatMeter s={s}/>
 <p>{money(fee(s))} / month {s.ends&&s.state!=='Expired'&&' · Through '+last(s.ends)+' UTC'}</p>
 {s.requested&&<div className="pl-alert"><b>{s.requested} requested</b><p>{s.request_note}</p></div>}
 <button onClick={()=>select(s)}>{s.requested?'Review request':'Manage terms'}<ChevronRight/></button></article>)}
 </section>}
 </div>
 <aside><Status service={service}/><section className="pl-card"><h2>Plan distribution</h2>
 {Object.keys(tiers).map(t=>{
  const count=companies.filter(c=>c.active_tier===t).length
  return <button className="pl-distribution" key={t} onClick={()=>{show(t);tab('Organizations');find('')}}>{t}<b>{count}</b>
   <i style={{width:count/Math.max(companies.length,1)*100+'%'}}/></button>
 })}</section></aside>
 </div>
 {selected&&<Terms company={selected} busy={busy} tiers={tiers} save={save} close={()=>select(null)}/>}
 </>
}
export default function Plans({platform=false}){
 const [session,unlock]=useState(null),[data,set]=useState(null),[error,warn]=useState(''),[busy,wait]=useState(false),[note,say]=useState(''),[version,reload]=useState(0)
 const ticket=session?.ticket
 const path=base+(platform?'/platform':'')
 function clear(){unlock(null);set(null);say('');warn('')}
 useEffect(()=>{
  if(platform&&!ticket)return
  const c=new AbortController()
  let seq=0
  async function load(){
   const n=++seq
   try{
    const result=await api(path,{ticket,signal:c.signal})
    if(!c.signal.aborted&&seq===n){set(result);warn('')}
   }catch(e){
    if(c.signal.aborted||n!==seq)return
    if(platform&&e.status===403)clear()
    warn(e.message)
   }
  }
  load()
  const timer=setInterval(()=>{if(!document.hidden)load()},60000)
  const lock=session?setTimeout(clear,Math.max(0,Date.parse(session.expires)-Date.now())):null
  window.addEventListener('focus',load)
  return ()=>{c.abort();clearInterval(timer);clearTimeout(lock);window.removeEventListener('focus',load)}
 },[path,platform,session,ticket,version])
 async function save(body,onError=warn){
  if(busy)return false
  wait(true);say('');warn('')
  try{
   await api(platform?path:base+'/manage',{method:'POST',ticket,body})
   say('Subscription updated.');reload(n=>n+1)
   window.dispatchEvent(new Event('dayflow-updates'))
   return true
  }catch(e){
   if(platform&&e.status===403)clear()
   onError(e.message);return false
  }finally{wait(false)}
 }
 return <div className="plans">
 <header><h1>{platform?'Platform overview':'Subscription'}</h1>
 {data&&<button aria-label="Refresh" onClick={()=>reload(n=>n+1)}><RefreshCw/></button>}
 {ticket&&<button onClick={()=>{api(base+'/lock',{method:'POST',ticket,body:{}}).catch(()=>{});clear()}}><LockKeyhole/>Lock</button>}</header>
 {error&&<p role="alert">{error} <button onClick={()=>reload(n=>n+1)}>Retry</button></p>}
 {note&&<p role="status"><Check/>{note}</p>}
 {platform&&!ticket?<Gate unlock={unlock}/>:data?(platform?<Platform data={data} save={save} busy={busy}/>:<Subscription refresh={()=>reload(n=>n+1)} data={data} save={save} busy={busy}/>):!error&&<p role="status">Loading plans…</p>}
 </div>
}
