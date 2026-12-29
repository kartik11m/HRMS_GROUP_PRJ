import {useCallback,useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {Target,ArrowLeft,ArrowUpRight,Check,Gift,Package,Plus,RefreshCw,Search,Star,X} from 'lucide-react'
import {api} from '../services/api'
import './rewardsCenter.css'

const fmt=n=>Number(n).toLocaleString()
function Art({title}){
 const type=/coffee|cafe|tea\b/i.test(title)?1:/movie|ticket|cinema|book\s*my\s*show/i.test(title)?2:/day off|leave|holiday/i.test(title)?3:/pantaloons|fashion|shop|myntra|apparel|clothing/i.test(title)?4:0
 return <svg className="rc-art" viewBox="0 0 240 146" aria-hidden="true" style={{background:['#eee7ff','#ffebd8','#ffe1e8','#dbf5ef','#c9f3ee'][type]}}>
 <circle cx="120" cy="73" r="64" fill="#fff6"/><ellipse cx="120" cy="128" rx="62" ry="7" fill="#39256d17"/>
 <g fill="#fff"><path d="M44 23q0 15 14 15-14 0-14 15 0-15-14-15 14 0 14-15M195 76q0 14 14 14-14 0-14 14 0-14-14-14 14 0 14-14"/></g>
 <g className="rc-object">
 {type===4?<g transform="rotate(-8 120 73)">
 <path d="M81 43h87l9 77H73Z" fill="#056261"/>
 <path d="M73 43h84l6 77H62Z" fill="#099e95"/>
 <path d="M93 52V38a21 21 0 0 1 42 0v14" fill="none" stroke="#075958" strokeWidth="6" strokeLinecap="round"/>
 <path d="M133 47l25 8 19 31-27 16-19-31Z" fill="#ffca64"/>
 <circle cx="141" cy="58" r="4" fill="#a45726"/>
 <path d="M94 96l22-27" stroke="white" strokeWidth="5" strokeLinecap="round"/>
 <circle cx="95" cy="73" r="5" fill="white"/><circle cx="115" cy="92" r="5" fill="white"/>
 </g>:type===1?<g transform="rotate(8 120 72)"><path fill="#99512e" d="M80 36h80l-10 80q0 10-30 10t-30-10Z"/><path fill="#ffb95b" d="M81 53h78l-6 46H87Z"/><rect x="74" y="25" width="92" height="16" rx="7" fill="#53304b"/><rect x="81" y="17" width="78" height="12" rx="6" fill="#784355"/><path fill="#fff4d6" d="M120 69c15-19 28 4 0 18-28-14-15-37 0-18"/></g>
 :type===2?<g transform="rotate(-13 120 72)"><rect x="51" y="39" width="144" height="81" rx="12" fill="#af3163"/><path fill="#fb6177" d="M48 30h144v29a12 12 0 0 0 0 24v29H48V83a12 12 0 0 0 0-24Z"/><path stroke="white" strokeWidth="4" strokeDasharray="6 5" d="M149 30v82"/><path fill="#ffec9d" d="m98 44 8 17 20 2-15 14 4 19-17-9-17 9 4-19-15-14 20-2Z"/></g>
 :type===3?<g transform="rotate(9 120 72)"><rect x="63" y="28" width="114" height="98" rx="14" fill="#309b97"/><rect x="63" y="22" width="114" height="96" rx="14" fill="white"/><path stroke="#21b4a4" strokeWidth="24" d="M63 45h114"/><path stroke="#234d67" strokeLinecap="round" strokeWidth="9" d="M89 17v20m61-20v20"/><circle cx="120" cy="86" r="19" fill="#ffc351"/></g>
 :<g transform="rotate(-9 120 73)"><rect x="65" y="58" width="110" height="66" rx="10" fill="#7651df"/><path fill="none" stroke="#ffa938" strokeWidth="11" d="M120 53C28 40 104-19 120 53c19-72 88-13 0 0"/><rect x="57" y="46" width="126" height="28" rx="7" fill="#a286ff"/><path fill="#ffcc5d" d="M109 46h22v78h-22z"/></g>}
 </g></svg>
}
function Dialog({action,close,submit,busy,error}){
 const ref=useRef(null),{kind,item:i={},balance}=action
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 return <dialog ref={ref} aria-labelledby="rc-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
 <form onSubmit={submit}><div className="rc-line"><h2 id="rc-title">{kind}</h2><button type="button" aria-label="Close" disabled={busy} onClick={close}><X/></button></div>
 {kind==='Add reward'?<>
 <label>Name<input required name="title" maxLength={100}/></label>
 <label>Description<textarea name="description" maxLength={400} placeholder="What’s included and how to collect it"/></label>
 <label>Point cost<input required type="number" name="cost" min="1" max="2147483647"/></label></>:<strong>{i.title||i.item_title}</strong>}
 {['Update stock','Add reward'].includes(kind)&&<label>Available quantity<input required name="inventory" type="number" min="0" max="2147483647" defaultValue={i.inventory}/></label>}
 {kind==='Redeem reward'&&<><p>{i.description}</p><div className="rc-line">Cost <b>{fmt(i.cost)} pts</b></div><div className="rc-line">Remaining balance <b>{fmt(balance-i.cost)} pts</b></div><p>Points are deducted now. Your organization handles delivery. Track your request in My rewards.</p></>}
 {i.fullname&&<p>{kind==='Refund'?'Return '+fmt(i.cost)+' points and restore one unit of stock for '+i.fullname+'?':'Confirm you already delivered this reward to '+i.fullname+'.'}</p>}
 {error&&<p role="alert">{error}</p>}
 <button className="rc-primary" disabled={busy}>{busy?'Saving…':kind==='Redeem reward'?'Confirm · '+fmt(i.cost)+' pts':kind}</button></form></dialog>
}
export default function Redeem(){
 const me=JSON.parse(localStorage.user),admin=me.role==='Admin'
 const [data,set]=useState(null),[failed,fail]=useState(false),[tab,select]=useState('Catalog')
 const [query,search]=useState(''),[filter,choose]=useState('All rewards'),[action,open]=useState(null)
 const [busy,wait]=useState(false),[error,warn]=useState(''),[notice,tell]=useState('')
 const seq=useRef(0)
 const load=useCallback(async()=>{
  const n=++seq.current
  try{
   const [account,{items},{history},queue]=await Promise.all([api('workspace/me'),api('redeem/items'),api('redeem/user/'+me.id),admin?api('redeem/orders'):null])
   if(n===seq.current){set({points:Number(account.points||0),items,history,orders:queue?.orders||[]});fail(false)}
  }catch{if(n===seq.current)fail(true)}
 },[admin,me.id])
 useEffect(()=>{load();window.addEventListener('focus',load);return ()=>window.removeEventListener('focus',load)},[load])
 const {points,items=[],orders=[],history=[]}=data||{}
 const filtered=items.filter(i=>[i.title,i.description].join(' ').toLowerCase().includes(query.trim().toLowerCase())&&(filter==='All rewards'||(i.inventory>0&&(filter==='In stock'||i.cost<=points))))
 const key='dayflow.rewardGoal.'+me.email+'.'+me.id
 const [goal,track]=useState(()=>Number(localStorage.getItem(key)))
 const selected=items.find(i=>i.id===goal)
 function toggle(i){
  const value=i.id===goal?0:i.id
  track(value)
  localStorage.setItem(key,String(value))
 }
 useEffect(()=>{
  if(!notice)return
  const timer=setTimeout(()=>tell(''),3500)
  return ()=>clearTimeout(timer)
 },[notice])
 const next=selected||items.find(i=>i.inventory>0&&i.cost>points)
 function start(kind,item){warn('');tell('');open({kind,item,balance:points})}
 async function submit(e){
  e.preventDefault()
  if(busy)return
  const {kind,item:i,balance}=action,fields=Object.fromEntries(new FormData(e.currentTarget))
  let path='items',body={...fields,cost:Number(fields.cost),inventory:Number(fields.inventory)},method='POST'
  if(kind==='Redeem reward'){path='purchase';body={item_id:i.id,cost:i.cost,balance}}
  else if(kind==='Update stock'){path+='/'+i.id;method='PATCH';body={inventory:Number(fields.inventory),previous:i.inventory}}
  else if(i?.fullname){path='orders/'+i.id;method='PATCH';body={status:kind==='Refund'?'refunded':'completed'}}
  wait(true);warn('')
  try{
   const result=await api('redeem/'+path,{method,body})
   tell(result.redemption?'Reward reserved · Request #'+result.redemption.id+' is awaiting delivery.':'Changes saved.')
   if(result.redemption)select('My rewards')
   open(null)
  }catch(err){open(null);tell('');warn(err.message)}
  finally{await load();wait(false)}
 }
 const list=tab==='My rewards'?history:orders
 return <main className="rc">
 <Link to="/feed"><ArrowLeft/>Team feed</Link>
 <div className="rc-line rc-heading"><h1>Redemption center</h1><button aria-label="Refresh rewards" onClick={load}><RefreshCw/></button></div>
 <section className="rc-hero"><div><span><Star fill="currentColor"/> Available balance</span><h2>{data?fmt(points):'—'} <small>pts</small></h2>
 </div><div className="rc-goal">{next?<><span><Target/>{selected?"My goal":"Next reward"} · {next.title}</span><progress aria-label={'Progress to '+next.title} value={Math.min(points,next.cost)} max={next.cost}/><p>{!next.inventory?'Currently out of stock':points>=next.cost?'Ready to redeem':fmt(next.cost-points)+' points to go'} · {fmt(next.cost)} pts</p></>:<p>Use your recognition points for team rewards.</p>}</div>
 <div className="rc-coins" aria-hidden="true"><i/><i/><i><Star fill="currentColor"/></i></div></section>
 <div className="rc-line rc-nav"><div>{['Catalog','My rewards',...(admin?['Fulfillment']:[])].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>select(t)}>{t}{t==='Fulfillment'?' ('+orders.length+')':''}</button>)}</div>
 {admin&&tab==='Catalog'&&<button className="rc-primary" disabled={busy||failed} onClick={()=>start('Add reward')}><Plus/>Add reward</button>}</div>
 {notice&&<div role="status"><Check/>{notice}</div>}
 {error&&!action&&<p role="alert">{error}</p>}
 {failed?<p role="alert">Couldn’t refresh rewards. <button onClick={load}>Retry</button></p>:!data?<p>Loading rewards…</p>:tab==='Catalog'?<>
 <div className="rc-line rc-search"><label><Search/><input type="search" placeholder="Search rewards" aria-label="Search rewards" value={query} onChange={e=>search(e.target.value)}/></label>
 <select aria-label="Availability" value={filter} onChange={e=>choose(e.target.value)}><option>All rewards</option><option>In stock</option><option>Within my balance</option></select></div>
 <section className="rc-grid" key={filter}>{filtered.map((i,k)=><article key={i.id} style={{'--delay':Math.min(k,6)*55+'ms'}}>
 <div className="rc-cover"><Art title={i.title}/><button type="button" aria-pressed={goal===i.id} aria-label={(goal===i.id?"Untrack ":"Track ")+i.title} onClick={()=>toggle(i)}><Target/>{goal===i.id?"Tracking":"Set goal"}</button></div><div className="rc-body"><div className="rc-line"><b><Star fill="currentColor"/>{fmt(i.cost)} pts</b><small>{i.inventory?i.inventory+' left':'Sold out'}</small></div>
 <h2>{i.title}</h2><p>{i.description}</p>
 <div className="rc-line rc-actions"><button className="rc-primary" disabled={busy||!i.inventory||i.cost>points} onClick={()=>start('Redeem reward',i)}>{!i.inventory?'Sold out':points<i.cost?fmt(i.cost-points)+' pts to go':<>Redeem <ArrowUpRight/></>}</button>
 {admin&&<button title="Update stock" aria-label={'Update stock for '+i.title} onClick={()=>start('Update stock',i)}><Package/></button>}</div></div></article>)}</section>
 {!filtered.length&&<div className="rc-empty"><Gift/>{items.length?'No matching rewards.':'No rewards in the catalog yet.'}{!!items.length&&<button onClick={()=>{search('');choose('All rewards')}}>Clear filters</button>}</div>}</>:<>
 {!list.length&&<div className="rc-empty"><Gift/>{tab==='My rewards'?'Your redeemed rewards will appear here.':'No deliveries pending.'}</div>}
 {list.map(r=><article className="rc-line rc-record" key={r.id}><div><small>#{r.id} · {new Date(r.created_at).toLocaleDateString()}</small><h2>{r.item_title}</h2><p>{r.fullname?r.fullname+' · '+r.email:r.item_description}</p></div>
 <b>{fmt(r.cost)} pts</b>{tab==='Fulfillment'?<div className="rc-line"><button disabled={busy} onClick={()=>start('Refund',r)}>Refund</button><button disabled={busy} className="rc-primary" onClick={()=>start('Mark delivered',r)}>Mark delivered</button></div>:<span>{r.status==='pending'?'Awaiting delivery':r.status}</span>}</article>)}</>}
 {action&&<Dialog {...{action,busy,error,submit}} close={()=>open(null)}/>}</main>
}
