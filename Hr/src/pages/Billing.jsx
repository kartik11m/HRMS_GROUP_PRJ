import {useState} from 'react'
import {Link} from 'react-router-dom'
import {ArrowUpRight,Check,ReceiptText,RefreshCw} from 'lucide-react'
import {api} from '../services/api'

const amount=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
export default function Billing({data,refresh}){
 const {billing:{setup,contract:c,offers,invoices,test},subscription:s,tiers}=data
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const steps=[['Create workspace',true],['Add branding',setup.branded,'/branding'],['Invite teammates',s.seats>1,'/access'],['Review plan',setup.reviewed||s.active_tier!=='Starter']]
 const count=steps.filter(step=>step[1]).length
 async function run(action,tier){
  if(busy)return
  if(action==='stop'&&!confirm('Stop this Razorpay subscription? Future charges will stop once Razorpay confirms. Paid access continues through the current term.'))return
  setBusy(true);setError('')
  try{
   const result=await api('workspace/subscriptions/billing',{method:'POST',body:{action,tier,revision:s.revision}})
   refresh()
   if(result.checkout)window.location.assign(result.checkout)
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 return <>
 {count<4&&<section className="pl-card launch">
 <h2>Set up your workspace <em>{count} of 4</em></h2>
 <div>{steps.map(([label,done,to],i)=>done?<span key={label}><Check/>{label}</span>:to?<Link key={label} to={to}>{label}<ArrowUpRight/></Link>:<button key={i} disabled={busy} onClick={()=>run('review')}>Keep Starter <Check/></button>)}</div>
 </section>}
 {error&&<p role="alert">{error}</p>}
 <div className="pl-columns cycle">
 <section className="pl-card"><h2><RefreshCw/> Monthly billing {test&&<em>Test mode</em>}</h2>
 {c?<><p><b>{c.tier} · {amount(c.amount)}/month</b><br/>{c.stopping?'Cancellation requested':c.checkout?'Awaiting authorization':c.status} · Razorpay</p>
 <div className="cycle-actions">{c.checkout&&<a className="pl-primary" href={c.checkout}>Resume checkout <ArrowUpRight/></a>}
 {!c.stopping&&<button disabled={busy} onClick={()=>run('stop')}>{c.checkout?'Cancel checkout':'Stop renewal'}</button>}</div></>:
 offers.length&&s.active_tier==='Starter'&&!s.requested?<><p>Review the price and authorize up to 12 monthly payments on Razorpay. Return here after payment to see your invoice.</p>
 <div className="cycle-actions">{offers.map(name=><button className="pl-primary" key={name} disabled={busy||s.seats>tiers[name]} onClick={()=>run('start',name)}>{name} · {tiers[name]} seats <ArrowUpRight/></button>)}</div></>:
 <p>{s.requested?'Your plan request is under review.':s.active_tier==='Starter'?'Online checkout is unavailable. Select a plan below to request a quote.':'Your current term is managed by the platform owner.'} No automatic payments are scheduled.</p>}
 </section>
 <section className="pl-card"><h2><ReceiptText/> Paid invoices <em>{invoices.length}</em></h2>
 {!invoices.length&&<p>After your first verified Razorpay payment, you can open the invoice here.</p>}
 <div className="bill-list">{invoices.map(i=><a key={i.invoice} href={i.url} target="_blank" rel="noreferrer"><span>{i.tier}<small>{new Date(i.paid).toLocaleDateString()} · {i.invoice}</small></span>{amount(i.amount)}<ArrowUpRight/></a>)}</div>
 </section></div>
 </>
}
