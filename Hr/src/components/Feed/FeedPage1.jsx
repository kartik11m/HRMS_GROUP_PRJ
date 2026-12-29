import {useState,useEffect,useCallback,useRef} from 'react'
import {Link} from 'react-router-dom'
import {ArrowLeft,ArrowUpRight,Send,Star,Gift,RefreshCw,CheckCircle2} from 'lucide-react'
import {api} from '../../services/api'
import {Post} from './FeedPage2'
import './rewards.css'

const badges=[
 ['🤝','Teamwork','Team Collaboration','Thanks for helping the team with…'],
 ['💡','Bright idea','Innovation','Your idea made a difference because…'],
 ['🚀','Impact','Outstanding Performance','Your work changed the outcome by…'],
 ['🌟','Extra mile','Dedication','I noticed the extra effort you put into…']
]
function Present(){
 return <svg viewBox="0 0 190 175" className="df-letter rw-present" aria-hidden="true">
 <defs><linearGradient id="rwBox" x2="1" y2="1"><stop stopColor="#fff2b6"/><stop offset="1" stopColor="#ff9b49"/></linearGradient></defs>
 <g transform="rotate(12 94 90)">
 <path fill="url(#rwBox)" d="M42 76h108v65q0 10-10 10H52q-10 0-10-10Z"/>
 <path fill="#df6e34" d="M42 85h108v12H42z"/>
 <path fill="#ff5985" d="M85 86h22v65H85z"/>
 <g className="rw-lid"><path d="M96 60C7 58 75-20 96 60C120-22 182 57 96 60" fill="none" stroke="#ff89aa" strokeWidth="13"/>
 <rect x="33" y="57" width="126" height="31" rx="7" fill="url(#rwBox)"/><path fill="#ff5985" d="M83 57h26v31H83z"/></g></g>
 <path fill="#fff4be" d="M23 19q0 16 14 16-14 0-14 16 0-16-14-16 14 0 14-16M164 94q0 20 18 20-18 0-18 20 0-20-18-20 18 0 18-20"/>
 </svg>
}
export default function FeedPage1({onNavigateBack}){
 const me=JSON.parse(localStorage.user),admin=me.role==='Admin'
 const [people,setPeople]=useState(null),[balance,setBalance]=useState(null),[posts,setPosts]=useState(null)
 const [id,pick]=useState(''),[badge,select]=useState(0),[amount,setAmount]=useState('25'),[note,write]=useState('')
 const [filter,show]=useState('All'),[limit,more]=useState(5),[busy,wait]=useState(false),[error,warn]=useState(''),[success,say]=useState(''),[failed,fail]=useState(false)
 const seq=useRef(0)
 const reload=useCallback(async()=>{
  const n=++seq.current
  const [users,account,feed]=await Promise.allSettled([api('users'),api('workspace/me'),api('appreciations')])
  if(n!==seq.current)return
  const list=users.value?.users,data=feed.value?.data
  setPeople(list?.filter(u=>u.id!==me.id&&!['INACTIVE','RESIGNED'].includes(String(u.raw_status||u.status).toUpperCase())))
  setBalance(account.value?.points??null)
  setPosts(data?.filter(p=>Number(p.points)>0))
  fail(!list||!data||!account.value)
 },[me.id])
 useEffect(()=>{
  reload()
  window.addEventListener('focus',reload)
  return ()=>{window.removeEventListener('focus',reload)}
 },[reload])
 const person=people?.find(u=>String(u.id)===id),points=Number(amount)
 const [emoji,title,category,hint]=badges[badge]
 const low=!admin&&(balance==null||points>Number(balance))
 const ready=person&&Number.isSafeInteger(points)&&points>0&&!low&&note.trim()&&!busy
 const entries=posts?.filter(p=>filter==='All'||(filter==='Sent'?p.sender_id:p.recipient_id)===me.id)
 async function send(e){
  e.preventDefault()
  if(!ready)return
  wait(true);warn('');say('')
  try{
   await api('appreciations',{method:'POST',body:{recipient_id:person.id,title,category,emoji,message:note.trim(),points,source:'feed'}})
   say(points+' points sent to '+person.fullname+'.');write('');pick('');show('All')
  }catch(err){warn(err.message+' Check recent activity before retrying.')}
  finally{await reload();wait(false)}
 }
 return <main className="fd-wrap rw">
 <header><button onClick={onNavigateBack} disabled={busy}><ArrowLeft/>Team feed</button>
 <h1>Give points</h1><p>Thank a teammate for something that made a difference.</p></header>
 {failed&&<div role="alert">Some details couldn’t load. <button onClick={reload}><RefreshCw/>Retry</button></div>}
 <div className="rw-grid">
 <form className="fd-panel" onSubmit={send} onChange={()=>say('')}>
 <h2>Send appreciation</h2>
 <fieldset disabled={busy}>
 <label>Who made your day?
 <select required value={id} onChange={e=>pick(e.target.value)}>
 <option value="">{!people?'Loading teammates…':people.length?'Choose a teammate':'No other active teammates'}</option>
 {people?.map(u=><option key={u.id} value={u.id}>{u.fullname} · {u.email}</option>)}</select></label>
 {people?.length===0&&admin&&<Link to="/access">Invite a teammate <ArrowUpRight/></Link>}
 <div>Choose a badge
 <div className="rw-badges">{badges.map(([icon,label],i)=><button key={label} type="button" aria-pressed={i===badge} onClick={()=>{select(i);say('')}}><span>{icon}</span>{label}</button>)}</div></div>
 <div>Reward points<div className="rw-amount">
 {[10,25,50,100].map(n=><button type="button" aria-pressed={points===n} key={n} onClick={()=>{setAmount(String(n));say('')}}>{n}</button>)}
 <input type="number" min="1" required aria-label="Custom points" placeholder="Custom" value={amount} onChange={e=>setAmount(e.target.value)}/></div>
 <small>{admin?'Admin grants leave your personal balance unchanged.':low?'Check your balance or choose fewer points.':'Balance after sending · '+(balance-points)+' pts'}</small></div>
 <label>Personal message<textarea required rows="3" placeholder={hint} value={note} maxLength={1000} onChange={e=>write(e.target.value)}/></label>
 </fieldset>
 {error&&<p role="alert">{error}</p>}
 {success&&<div role="status"><CheckCircle2/>{success}</div>}
 <div className="fd-row"><small>Visible on your team feed</small><button className="fd-action" disabled={!ready}><Send/>{busy?'Sending…':'Send '+(points>0?points+' points':'points')}</button></div>
 </form>
 <div className="rw-side">
 <section className="rw-wallet"><Present/><h2>My balance</h2><strong>{balance==null?'—':Number(balance).toLocaleString()}</strong> pts
 <Link to="/redemption">Explore rewards <ArrowUpRight/></Link></section>
 <section className="fd-panel rw-preview"><h2>Live preview</h2>
 <div className="rw-note" key={badge}><span>{emoji}</span><b><Star fill="currentColor"/> +{points>0?points:0} pts</b>
 <h3>{title}</h3><strong>To {person?.fullname||'your teammate'}</strong><p>{note.trim()||hint}</p></div></section>
 </div></div>
 <div className="fd-row rw-history"><h2>Points activity</h2><div>{['All','Sent','Received'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{show(f);more(5)}}>{f}</button>)}</div></div>
 {!entries?<p>{failed?'Activity unavailable.':'Loading activity…'}</p>:!entries.length?<div className="fd-panel rw-empty"><Gift/>{filter==='All'?'Team point awards will appear here.':'No points '+filter.toLowerCase()+' yet.'}</div>:entries.slice(0,limit).map(p=><Post key={p.id} post={p} reload={reload} me={me}/>)}
 {entries?.length>limit&&<button onClick={()=>more(limit+5)}>Show more</button>}
 </main>
}
