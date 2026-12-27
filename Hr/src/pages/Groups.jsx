import {useEffect,useRef,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {ArrowLeft,Hash,MessagesSquare,Plus,Send,Reply,Pencil,Trash2,X} from 'lucide-react'
import {useLive,send} from '../services/connect'

export default function Groups(){
 const [params,change]=useSearchParams()
 const room=Number(params.get('room'))||0
 const user=JSON.parse(localStorage.user)
 const [draft,write]=useState(''),[query,search]=useState(''),[limit,more]=useState(60)
 const [busy,wait]=useState(false),[error,warn]=useState(''),[reply,quote]=useState(null),[edit,revise]=useState(null)
 const [data,problem]=useLive('groups?'+new URLSearchParams({room,q:query,limit}))
 const rooms=data?.rooms||[],active=rooms.find(r=>r.id===room)
 const posts=(data?.posts||[]).filter(p=>p.room===room)
 const box=useRef(null),modal=useRef(null),input=useRef(null)
 const last=posts.at(-1)?.id
 const reset=()=>{write('');quote(null);revise(null)}
 useEffect(()=>{reset();search('');more(60);warn('')},[room])
 useEffect(()=>{
  if(!query&&box.current)box.current.scrollTop=box.current.scrollHeight
 },[last,room,query])
 useEffect(()=>{
  if(!active?.unread||query)return
  function mark(){if(!document.hidden)send('readRoom',{id:room}).catch(e=>warn(e.message))}
  mark();document.addEventListener('visibilitychange',mark)
  return ()=>document.removeEventListener('visibilitychange',mark)
 },[room,active?.unread,query,last])
 async function act(action,body,done){
  if(busy)return
  wait(true);warn('')
  try{const r=await send(action,{room,...body});done?.(r)}catch(e){warn(e.message)}finally{wait(false)}
 }
 function create(e){
  e.preventDefault()
  const f=e.currentTarget,v=new FormData(f)
  act('create',{name:v.get('name'),members:v.getAll('members').map(Number)},r=>{f.reset();modal.current.close();change({room:r.room})})
 }
 function submit(e){
  e.preventDefault()
  if(!draft.trim())return
  act(edit?'edit':'post',{id:edit,body:draft,reply:reply?.id},()=>{reset();search('');input.current?.focus()})
 }
 const people=data?.people||[]
 return <div className="dc"><header className="dc-top"><div><span>Team conversations</span><h1>Groups</h1></div>
 <Link className="dc-chip" to="/chat">Direct messages</Link>
 <button className="dc-primary" onClick={()=>{warn('');modal.current.showModal()}}><Plus/>New group</button></header>
 {(error||problem)&&<p role="alert">{error||problem} <button onClick={()=>change({})}>Back to groups</button></p>}
 <div className={'dc-chat dc-card '+(room?'has-room':'')}>
 <aside><h2><MessagesSquare/>Your groups</h2>
 {rooms.length===0&&<p>Create a private space for a project or team.</p>}
 {rooms.map(r=><button key={r.id} aria-pressed={room===r.id} onClick={()=>change({room:r.id})}><Hash/><span>{r.name}<small>{r.members.length} members</small></span>{r.unread>0&&<em>{r.unread}</em>}</button>)}</aside>
 {active?<section className="dc-thread">
 <header><button className="dc-back" aria-label="All groups" onClick={()=>change({})}><ArrowLeft/></button><b>{active.name}</b>
 <details><summary>Members · {active.members.length}</summary><div>{people.filter(p=>active.members.includes(p.id)).map(p=><p key={p.id}>{p.fullname}</p>)}
 <button onClick={()=>confirm('Leave this private group? You will lose access to its history.')&&act('leave',{},()=>change({}))}>Leave group</button></div></details></header>
 <input type="search" aria-label="Search group" placeholder="Search this conversation" value={query} onChange={e=>search(e.target.value)}/>
 <div className="dc-log" ref={box}>
 {posts.length===limit&&limit<500&&<button onClick={()=>more(Math.min(500,limit+60))}>Earlier messages</button>}
 {posts.length===0&&<div className="dc-empty">{query?'No matching messages.':'Send the first message to your group.'}</div>}
 {posts.map(p=>{
  const own=p.author===user.id
  return <article key={p.id} className={own?'dc-mine':''}>
   <small>{own?'You':p.fullname||'Former colleague'} · {new Date(p.created).toLocaleString()} {p.edited&&!p.removed?'· edited':''}</small>
   {p.quoted&&!p.removed&&<blockquote>{p.quoted}</blockquote>}
   <div>{p.removed?'Message removed':p.body}</div>
   {!p.removed&&<footer>
    {['Thanks','Agree','Love'].map((r,i)=>{
     const matches=p.reactions?.filter(x=>x.reaction===r)||[]
     return <button key={r} title={r} aria-pressed={matches.some(x=>x.owner===user.id)} onClick={()=>act('react',{id:p.id,reaction:r})}>{['👏','👍','❤️'][i]}{matches.length||''}</button>
    })}
    <button title="Reply" onClick={()=>{quote(p);revise(null);input.current.focus()}}><Reply/></button>
    {own&&<><button title="Edit" onClick={()=>{revise(p.id);quote(null);write(p.body);input.current.focus()}}><Pencil/></button>
    <button title="Remove" onClick={()=>confirm('Remove this message?')&&act('remove',{id:p.id})}><Trash2/></button></>}
   </footer>}
  </article>
 })}
 </div>
 <form className="dc-compose" onSubmit={submit}>
 {(reply||edit)&&<small>{edit?'Editing message':'Replying to '+reply.fullname+' · '+reply.body.slice(0,60)} <button type="button" onClick={reset}><X/></button></small>}
 <textarea ref={input} value={draft} maxLength={4000} rows={2} onChange={e=>write(e.target.value)} placeholder="Write a message · Shift + Enter for a new line" onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit()}}}/>
 <button className="dc-primary" disabled={!draft.trim()||busy} aria-label="Send"><Send/></button>
 </form></section>:<div className="dc-empty"><MessagesSquare/><b>Choose a group</b><p>Only invited members can view the conversation.</p></div>}
 </div>
 <dialog className="dc-card" ref={modal}><form onSubmit={create}>
 <h2>Create private group<button type="button" aria-label="Close" onClick={()=>modal.current.close()}><X/></button></h2>
 <input name="name" placeholder="Group name" required maxLength={60}/>
 <p>Select teammates. Only selected people and you will have access.</p>
 {people.filter(p=>p.id!==user.id).map(p=><label key={p.id}><input name="members" value={p.id} type="checkbox"/> {p.fullname} · #{p.id}</label>)}
 {error&&<p role="alert">{error}</p>}
 <button className="dc-primary" disabled={busy||people.length<2}>Create group</button>
 </form></dialog></div>
}
