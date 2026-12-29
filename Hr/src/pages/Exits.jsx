import {useEffect,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {Check,ArrowRight,FileText,Plus,RefreshCw,Plane,CalendarDays,ShieldCheck} from 'lucide-react'
import {api} from '../services/api'
import './exits.css'

const money=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
const endpoint='workspace/exits'
function letter(e,type){
 const l=e.letters
 const body=[l.company,type+' letter · #'+e.id,'Issued on '+l.issued,'To whom it may concern,',
  'This confirms that '+l.name+' worked at '+l.company+' as '+l.job+(l.joined?' from '+l.joined:'')+' through '+l.last+'.',
  type==='Relieving'?'The employee has completed handover and is relieved of their duties effective '+l.last+'.':'We appreciate their contribution and wish them success in their future work.',
  l.signer+'\nAdministrator, '+l.company].join('\n\n')
 return <a key={type} download={type+'-'+e.id+'.txt'} href={'data:text/plain;charset=utf-8,'+encodeURIComponent(body)}><FileText size={17}/>{type} letter ↓</a>
}
export default function Exits(){
 const [data,set]=useState(null),[rev,load]=useState(0),[busy,wait]=useState(false),[error,warn]=useState(''),[msg,tell]=useState('')
 const [params,go]=useSearchParams(),[query,search]=useState(''),[filter,choose]=useState('Open')
 useEffect(()=>{
  const c=new AbortController()
  api(endpoint,{signal:c.signal}).then(r=>{if(!c.signal.aborted)set(r)}).catch(e=>{if(!c.signal.aborted)warn(e.message)})
  return ()=>c.abort()
 },[rev])
 const refresh=()=>{warn('');load(n=>n+1)}
 const {rows=[],admin,id,people=[],today}=data||{}
 const creating=params.has('member')
 const open=r=>['Pending','Approved'].includes(r.state)
 const list=rows.filter(r=>(filter==='All'||(filter==='Open'?open(r):r.state===filter))&&(r.fullname+' '+r.kind+' #'+r.id).toLowerCase().includes(query.toLowerCase()))
 const e=creating?null:params.has('case')?rows.find(r=>r.id===Number(params.get('case'))):list[0]
 const reviewer=admin&&e&&e.member!==id
 const settled=e?.settlement
 const ready=e?.assets&&settled&&!e.outstanding&&!e.reports&&today>=e.day
 function show(p){go(p);warn('');tell('')}
 async function act(action,fields={}){
  if(busy)return
  if(action==='Close'&&!confirm('Permanently close access for '+e.fullname+'? Confirm that both letters have been delivered. This cannot be undone.'))return
  wait(true);warn('');tell('')
  try{
   const r=await api(endpoint,{method:'POST',body:{id:e?.id,revision:e?.revision,action,...fields}})
   const fresh=await api(endpoint)
   set(fresh);go({case:String(r.id)});choose('All');search('');tell('Saved · Request #'+r.id)
  }catch(err){warn(err.message)}
  finally{wait(false)}
 }
 function submit(ev){
  ev.preventDefault()
  const action=ev.nativeEvent.submitter?.value
  if(action)act(action,Object.fromEntries(new FormData(ev.currentTarget)))
 }
 const peopleOptions=people.map(p=><option key={p.id} value={p.id}>{p.fullname} · #{p.id}</option>)
 return <div className="exit-page">
 <header><div><small><ShieldCheck size={16}/>Private · Employee & admins</small><h1>{admin?'Employee exits':'My exit'}</h1>
 <p>{admin?'Review requests, transfer work and finalize departures.':'Request a departure and follow each step through your last day.'}</p>
 <button disabled={!data||busy} onClick={()=>show({member:String(id)})}><Plus size={17}/>New request</button></div>
 <div className="exit-flight" aria-hidden="true"><Plane/></div></header>
 <div className="exit-grid">
 <aside><div className="exit-row"><h2>Requests · {rows.length}</h2><button aria-label="Refresh requests" disabled={busy} onClick={refresh}><RefreshCw size={17}/></button></div>
 <input type="search" placeholder="Search name, type or ID" aria-label="Search requests" value={query} onChange={ev=>{search(ev.target.value);show({})}}/>
 <select aria-label="Filter requests" value={filter} onChange={ev=>{choose(ev.target.value);show({})}}>{['Open','Pending','Approved','Rejected','Withdrawn','Closed','All'].map(f=><option key={f}>{f}</option>)}</select>
 {list.map(r=><button key={r.id} className="exit-item" aria-pressed={r===e} onClick={()=>show({case:String(r.id)})}><strong>{admin?r.fullname:r.kind}</strong><span>#{r.id} · {r.state} · {r.day}</span></button>)}
 {data&&!list.length&&<p>No matching requests.</p>}</aside>
 <div className="exit-body" aria-busy={busy}>
 {error&&<div role="alert">{error}<button onClick={refresh}>Refresh</button></div>}
 {msg&&<div role="status"><Check size={16}/>{msg}</div>}
 {!data?(!error&&'Loading…'):creating?<form onSubmit={submit}>
 <h2>New exit request</h2>
 {admin&&<label>Employee<select name="member" required defaultValue={params.get('member')}><option value="">Choose employee</option>{peopleOptions}</select></label>}
 <label>Request type<select name="kind"><option>Resignation</option><option>Account deletion</option></select></label>
 <p>Both options end employment access after review. Account deletion also removes login details and clears contact fields. Archived employment, payroll and audit records remain.</p>
 <label>Proposed last working day<input type="date" name="day" min={today} required/></label>
 <p>Follow your company’s notice policy. An administrator confirms the final date.</p>
 <label>Reason (optional)<textarea name="reason" maxLength={1500}/></label>
 <div className="exit-row"><button type="button" onClick={()=>show({})}>Cancel</button><button disabled={busy} value="Submit">Submit request <ArrowRight size={16}/></button></div>
 </form>:!e?<section className="exit-empty"><CalendarDays size={38}/><h2>{rows.length?'Select a request':'No requests yet'}</h2>
 <p>Start a request to propose a last day. Access stays active during review.</p>
 <ol>{['Request & notice period','Admin review','Equipment & task handover','Final settlement','Letters & account closure'].map(s=><li key={s}>{s}</li>)}</ol></section>:
 <article key={e.id+'-'+e.revision}>
 <small>#{e.id} · {e.kind} · {e.state}</small><h2>{e.fullname}</h2>
 <div className="exit-dates"><span>Submitted<b>{e.start}</b></span><span>Notice<b>{e.days} days</b></span><span>Last day<b>{e.day}</b></span></div>
 {e.reason&&<p>Reason · {e.reason}</p>}{e.decision&&<p>Review · {e.decision}</p>}
 {e.state==='Pending'&&(reviewer?<form onSubmit={submit}><h3>Review request</h3>
 <label>Last working day<input name="day" type="date" required min={today} defaultValue={e.day<today?today:e.day}/></label>
 <label>Decision note (required for rejection)<textarea name="decision" maxLength={1500}/></label>
 <div className="exit-row"><button disabled={busy} value="Reject">Reject</button><button disabled={busy} value="Approve">Approve</button></div></form>:
 <><p>Another administrator must review this request.</p><button disabled={busy} onClick={()=>act('Withdraw')}>Withdraw request</button></>)}
 {['Approved','Closed'].includes(e.state)&&<>
 <section><h3>{e.assets?'✓':'01'} · Handover</h3>
 {e.assets&&<p>{e.assets} · {e.handover}</p>}
 {e.state==='Approved'&&<p>{e.outstanding} open tasks · {e.reports} direct reports</p>}
 {reviewer&&e.state==='Approved'&&<>
 {e.reports>0&&<Link to="/access">Reassign direct reports →</Link>}
 {(!e.assets||e.outstanding>0)&&<form onSubmit={submit}>
 <label>Equipment returned or none issued<input required name="assets" defaultValue={e.assets} maxLength={1500}/></label>
 <label>Handover notes<textarea required name="handover" maxLength={1500} defaultValue={e.handover}/></label>
 {e.outstanding>0&&<label>Transfer all open tasks to<select required name="next"><option value="">Select teammate</option>{people.filter(p=>p.id!==e.member&&p.status.toUpperCase()!=='INACTIVE').map(p=><option key={p.id} value={p.id}>{p.fullname} · #{p.id}</option>)}</select></label>}
 <button disabled={busy} value="Handover">Confirm handover</button></form>}</>}</section>
 <section><h3>{settled?'✓':'02'} · Final settlement</h3>
 {settled?<><p>Pay {money(settled.pay)} + extras {money(settled.extra)} − deductions {money(settled.deductions)}</p><strong>Net {money(settled.net)}</strong><p>{settled.reference} · {settled.by} · {settled.date}</p></>:reviewer?<form onSubmit={submit}>
 <p>Confirm payment outside Dayflow first. This records a settlement in INR and does not transfer money.</p>
 <div className="exit-dates">{['pay','extra','deductions'].map(n=><label key={n}>{n}<input required type="number" min="0" step=".01" name={n} defaultValue={n==='pay'?'':'0'}/></label>)}</div>
 <label>Payment reference or zero balance explanation<input required name="reference" maxLength={1500}/></label>
 <button value="Settle" disabled={busy}>Record settlement</button></form>:'Awaiting payroll confirmation.'}</section>
 <section><h3>{e.letters?'✓':'03'} · Exit documents</h3>
 {e.letters?<><div className="exit-row">{['Experience','Relieving'].map(t=>letter(e,t))}</div><p>Save both letters before access ends.</p></>:<p>Available on or after the last day once handover and settlement are complete.</p>}
 {reviewer&&e.state==='Approved'&&<button disabled={!ready||busy} onClick={()=>act(e.letters?'Close':'Issue letters')}>{e.letters?'Close account permanently':'Issue both letters'}</button>}</section>
 </>}
 <details><summary>Activity · {e.history.length}</summary>{e.history.map((h,i)=><p key={i}>{h.action} · {h.by} · {new Date(h.at).toLocaleString()}</p>)}</details>
 </article>}
 </div></div></div>
}
