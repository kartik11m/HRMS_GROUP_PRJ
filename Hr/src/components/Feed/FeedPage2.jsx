import MeetingStrip from '../MeetingStrip'
import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {ArrowUpRight,ArrowRight,CalendarDays,Gift,Heart,MessageCircle,RefreshCw,Send,Star,Trash2,Trophy,TrendingUp,X,Search,PenLine} from 'lucide-react'
import {getAllAppreciations,createAppreciation,toggleLike,deleteAppreciation,getComments,addComment,getAllUsers} from '../../services/appreciationService'
import {api} from '../../services/api'
import Letter from './Letter'
import './feed.css'

const prompts=[
 ['👏','Great teamwork','Team Collaboration','Thanks for helping the team '],
 ['💡','Bright idea','Innovation','Your idea made a difference because '],
 ['🌟','Above and beyond','Dedication','I noticed the extra effort you put into ']
]
const categories=['Outstanding Performance','Team Collaboration','Innovation','Leadership','Customer Service','Problem Solving','Dedication']
const stamp=value=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})

function Composer({seed,me,close,posted}){
 const dialog=useRef(null)
 const [people,setPeople]=useState(null)
 const [busy,wait]=useState(false)
 const [error,warn]=useState('')
 const [emoji,pick]=useState(seed[0]||'🎉')
 useEffect(()=>{
  const modal=dialog.current
  modal.showModal()
  getAllUsers().then(r=>setPeople((r.users||r.data||[]).filter(u=>u.id!==me.id&&!['INACTIVE','RESIGNED'].includes(String(Object.hasOwn(u,'raw_status')?u.raw_status:u.status).toUpperCase())))).catch(()=>warn('Could not load teammates. Close and try again.'))
  return ()=>modal.close()
 },[me.id])
 async function submit(e){
  e.preventDefault()
  const fields=Object.fromEntries(new FormData(e.currentTarget))
  if(!fields.title.trim()||!fields.message.trim())return warn('Add a title and message.')
  wait(true);warn('')
  try{
   await createAppreciation({...fields,recipient_id:Number(fields.recipient_id),emoji,source:'feed'})
   posted()
  }catch(err){warn(err.message||'Could not post your appreciation. Please retry.');wait(false)}
 }
 return <dialog ref={dialog} className="fd-modal" aria-labelledby="fd-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
 <form onSubmit={submit}>
 <div className="fd-row"><h2 id="fd-title">Share appreciation</h2><button type="button" aria-label="Close" disabled={busy} onClick={close}><X/></button></div>
 <label>Teammate<select required name="recipient_id" defaultValue=""><option disabled value="">{!people?'Loading teammates…':people.length?'Choose a teammate':'No other teammates yet'}</option>
 {people?.map(u=><option key={u.id} value={u.id}>{u.fullname} · {u.email}</option>)}</select></label>
 {people?.length===0&&(me.role==='Admin'?<Link to="/access">Invite your first teammate <ArrowRight/></Link>:<p>Ask your admin to invite more teammates.</p>)}
 <label>Category<select name="category" defaultValue={seed[2]}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <div className="fd-emoji">{['🎉','👏','💡','🌟','🙌','🏆','💪','❤️','✨','🔥'].map(v=><button key={v} type="button" aria-pressed={emoji===v} onClick={()=>pick(v)}>{v}</button>)}</div>
 <label>Title<input name="title" required maxLength={100} placeholder="What stood out?" defaultValue={seed[1]}/></label>
 <label>Message<textarea name="message" required maxLength={2500} rows="4" defaultValue={seed[3]} placeholder="Tell them how they helped…"/></label>
 <p>Visible to everyone in your workspace.</p>
 {error&&<p role="alert">{error}</p>}
 <button className="fd-action" disabled={busy||!people?.length}><Send/>{busy?'Sharing…':'Post to feed'}</button>
 </form></dialog>
}

export function Post({post:p,me,reload}){
 const [open,show]=useState(false),[comments,list]=useState(null),[draft,write]=useState('')
 const [busy,wait]=useState(false),[error,warn]=useState('')
 async function act(fn){
  wait(true);warn('')
  try{await fn()}catch(e){warn(e.message||'Something went wrong. Try again.')}finally{wait(false)}
 }
 const read=async()=>list((await getComments(p.id)).data)
 return <article className="fd-panel fd-post">
 <div className="fd-line"><span className="fd-avatar">{p.recipient_name?.[0]}</span>
 <div><strong>{p.sender_name}</strong> thanked <strong>{p.recipient_name}</strong><small>{stamp(p.created_at)} · {p.category}</small></div>
 {!!Number(p.points)&&<b>+{p.points} pts</b>}</div>
 <h3>{p.emoji} {p.title}</h3><p>{p.message}</p>
 <div className="fd-line fd-tools">
 <button aria-label={'Like · '+p.likes_count} aria-pressed={!!p.user_liked} disabled={busy} onClick={()=>act(async()=>{await toggleLike(p.id);await reload()})}><Heart fill={p.user_liked?'currentColor':'none'}/>{p.likes_count}</button>
 <button aria-expanded={open} aria-label={'Comments · '+p.comments_count} disabled={busy} onClick={()=>{show(!open);if(!open)act(read)}}><MessageCircle/>{p.comments_count}</button>
 {(me.id===p.sender_id||me.role==='Admin')&&<button disabled={busy} aria-label="Delete appreciation" onClick={()=>{if(confirm('Delete this appreciation?'))act(async()=>{await deleteAppreciation(p.id);await reload()})}}><Trash2/></button>}</div>
 {open&&<div className="fd-replies">
 {comments?.map(c=><div key={c.id}><strong>{c.user_name}</strong> · {stamp(c.created_at)}<p>{c.comment}</p></div>)}
 <form className="fd-line" onSubmit={e=>{e.preventDefault();if(!busy&&draft.trim())act(async()=>{await addComment(p.id,draft.trim());write('');await Promise.all([reload(),read()])})}}>
 <input aria-label="Comment" placeholder="Add a comment…" value={draft} disabled={busy} onChange={e=>write(e.target.value)}/><button className="fd-action" aria-label="Send comment" disabled={busy||!draft.trim()}><Send/></button></form></div>}
 {error&&<p role="alert">{error}</p>}</article>
}

function Schedule({meetings,events}){
 const today=new Date().setHours(0,0,0,0)
 const items=[...(meetings||[]),...(events||[])].map(e=>{
  const value=e.meeting_date||e.event_date
  const date=e.starts?new Date(e.starts):new Date(value?.length===10?value+'T00:00':value)
  const [h,m]=(e.start_time||'00:00').split(':')
  if(!e.starts)date.setHours(+h,+m)
  return {...e,date}
 }).filter(e=>e.status!=='Cancelled'&&e.date>=today&&(!e.ends||Date.parse(e.ends)>new Date().getTime())).sort((a,b)=>a.date-b.date).slice(0,4)
 return <section className="fd-panel fd-agenda"><h2><CalendarDays/>Coming up</h2>
 {items.map(e=><div className="fd-line" key={(e.event_date?'e':'m')+e.id}><time>{e.date.toLocaleString(undefined,{month:'short'})}<b>{e.date.getDate()}</b></time><div><strong>{e.event_date?<Link to={'/event?id='+e.id}>{e.title}</Link>:e.title}</strong><small>{e.meeting_date?'Meeting':'Event'}{e.start_time&&' · '+e.date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small></div></div>)}
 {(!meetings||!events)?<p>Some schedule details are unavailable.</p>:!items.length&&<p>No upcoming meetings or events.</p>}
 <Link to="/event">View events <ArrowRight/></Link></section>
}

export default function FeedPage2({onNavigateToPage2,onNavigateToPage3}){
 const me=JSON.parse(localStorage.user)
 const [posts,setPosts]=useState(null),[extras,setExtras]=useState({})
 const [seed,compose]=useState(null),[busy,wait]=useState(true),[error,warn]=useState('')
 const [filter,select]=useState('All'),[query,search]=useState(''),[success,say]=useState(false)
 const sequence=useRef(0)
 async function reload(){
  const n=++sequence.current
  const [feed,user,meetings,events]=await Promise.allSettled([getAllAppreciations('feed'),api('workspace/me'),api('meetings'),api('events')])
  if(n!==sequence.current)return
  if(Array.isArray(feed.value?.data)){warn('');setPosts(feed.value.data)}
  else warn('Could not refresh appreciations. Please retry.')
  const array=v=>Array.isArray(v)?v:undefined
  setExtras({points:user.value?.points,meetings:array(meetings.value?.meetings||meetings.value?.data||meetings.value),events:array(events.value?.events||events.value)})
  wait(false)
 }
 useEffect(()=>{
  const initial=requestAnimationFrame(reload)
  const names=['events:updated','activity:updated']
  names.forEach(name=>window.addEventListener(name,reload))
  return ()=>{cancelAnimationFrame(initial);names.forEach(name=>window.removeEventListener(name,reload))}
 },[])
 const visible=posts?.filter(p=>(filter==='All'||(filter==='Received'?p.recipient_id:p.sender_id)===me.id)&&[p.sender_name,p.recipient_name,p.message,p.title,p.category].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const reset=()=>{select('All');search('')}
 return <div className="fd-wrap">
 <header className="fd-row"><h1>Team feed</h1><button className="fd-refresh" aria-label="Refresh feed" disabled={busy} onClick={()=>{wait(true);reload()}}><RefreshCw/></button></header>
 <div className="fd-grid">
 <section className="fd-hero"><Letter/><div><h2>Make someone’s day</h2><p>Thank a teammate for making a difference.</p>
 <button className="fd-action" onClick={()=>compose([])}><PenLine/>Write appreciation</button></div></section>
 <section className="fd-wallet"><div className="fd-coin"><Star fill="currentColor"/></div><h2>Reward points</h2><strong>{extras.points?.toLocaleString()??'—'}</strong>
 <div className="fd-line"><button onClick={onNavigateToPage2}><Gift/>Give points</button><Link to="/redemption">Redeem <ArrowUpRight/></Link></div></section>
 <section className="fd-stream">
 {success&&<button aria-label="Dismiss confirmation" onClick={()=>say(false)}><span role="status">Appreciation posted</span> <X/></button>}
 {error&&<p role="alert">{error} <button onClick={reload}>Retry</button></p>}
 {posts?.length>0&&<div className="fd-row fd-filter"><div>{['All','Received','Sent'].map(v=><button key={v} aria-pressed={filter===v} onClick={()=>select(v)}>{v}</button>)}</div>
 <label><Search/><input aria-label="Search appreciations" type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Search feed"/></label></div>}
 {posts===null?!error&&<p role="status">Loading appreciations…</p>:!posts.length?<section className="fd-panel fd-prompts">
 <h2>Who deserves a shout-out?</h2><p>Choose a starting point, then add your own words.</p>
 {prompts.map(item=><button key={item[1]} onClick={()=>compose(item)}><span>{item[0]}</span><div><strong>{item[1]}</strong><small>{item[3].trim()}…</small></div><ArrowRight/></button>)}</section>:
 visible.length?visible.map(p=><Post key={p.id} post={p} me={me} reload={reload}/>):<div className="fd-panel">No matching appreciations. <button onClick={reset}>Show all</button></div>}
 </section>
 <aside><MeetingStrip/><section className="fd-panel fd-links"><h2>Team highlights</h2>
 <button onClick={onNavigateToPage3}><Trophy/>Employee of the Month<ArrowUpRight/></button>
 <Link to="/promotion"><TrendingUp/>Promotions<ArrowUpRight/></Link></section>
 {busy&&!extras.meetings?<p role="status">Loading schedule…</p>:<Schedule {...extras}/>}</aside></div>
 {seed&&<Composer seed={seed} me={me} close={()=>compose(null)} posted={()=>{compose(null);reset();say(true);reload()}}/>}
 </div>
}
