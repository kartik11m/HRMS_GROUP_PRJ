import {useState,useRef,useEffect} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {Video,Plus,Search,Send,Reply,Pencil,Trash2,Copy,Smile,ArrowLeft,Hash,Pin,Check,CheckCheck,Users,MessagesSquare,X,ArrowDown,LockKeyhole,UserPlus,ArrowUpRight,RefreshCw} from 'lucide-react'
import {useLive,send,notify} from '../services/connect'
import './conversations.css'

const clock=value=>new Date(value).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
const day=value=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
const today=value=>day(value)===day(Date.now())
const initials=name=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()
function Face({item,group}){
 return <span className="talk-face" data-tone={item.id%5}>{group?<Hash/>:initials(item.name)}{!group&&item.online&&!item.disabled&&<i/>}</span>
}
function Members({active,people,me,close,done}){
 const ref=useRef(null)
 const [error,warn]=useState(''),[busy,wait]=useState(false),[query,find]=useState('')
 const [ids,set]=useState(active?.members.filter(id=>id!==me.id&&people.some(p=>p.id===id))||[])
 const owner=!active||active.creator===me.id||(!active.members.includes(active.creator)&&active.members[0]===me.id)
 const list=people.filter(p=>p.id!==me.id&&(owner||ids.includes(p.id)))
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 async function save(action,name){
  wait(true)
  try{
   const result=await send(action,{room:active?.id,name,members:ids})
   done(action==='leave'?0:result.room||active.id)
  }catch(e){warn(e.message);wait(false)}
 }
 return <dialog ref={ref} aria-labelledby="talk-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
 <div className="talk-row"><h2 id="talk-title">{active?owner?'Manage group':'Group members':'New private group'}</h2><button aria-label="Close" disabled={busy} onClick={close}><X/></button></div>
 <form onSubmit={e=>{e.preventDefault();if(owner&&!busy)save(active?'manage':'create',e.currentTarget.elements.title.value)}}>
 {owner&&<label>Group name<input name="title" placeholder="e.g. Product design" required maxLength={60} defaultValue={active?.name}/></label>}
 <p>{owner?'Selected members can read the full conversation history.':'You’re a member of '+active.name+'.'}</p>
 <input aria-label="Find teammates" type="search" placeholder="Find teammates" value={query} onChange={e=>find(e.target.value)}/>
 <div className="talk-members">{list.filter(p=>p.fullname.toLowerCase().includes(query.toLowerCase())).map(p=><label key={p.id}>
 {owner&&<input type="checkbox" checked={ids.includes(p.id)} onChange={e=>set(e.target.checked?[...ids,p.id]:ids.filter(i=>i!==p.id))}/>}
 <Face item={{name:p.fullname,id:p.id}}/>{p.fullname} · #{p.id}{p.id===active?.creator?' · Owner':''}</label>)}
 {!list.length&&<p>No other active teammates. {me.role==='Admin'&&<Link to="/access">Invite someone</Link>}</p>}</div>
 {error&&<p role="alert">{error}</p>}
 {owner&&<button disabled={busy||!ids.length||ids.length>99} className="talk-primary">{active?'Save changes':'Create group'} · {ids.length+1} members</button>}
 {active&&<button type="button" className="talk-danger" disabled={busy} onClick={()=>confirm('Leave this group and lose access to its history?')&&save('leave')}>Leave group</button>}
 </form></dialog>
}
function Thread({active,group,me,posts,back,manage,query,search,limit,more,pin,pinned}){
 const room=active.id,box=useRef(null),input=useRef(null),stick=useRef(true),anchor=useRef(0)
 const key=['talk',me.email,group?'group':'dm',room].join(':')
 const [draft,write]=useState(()=>sessionStorage.getItem(key)||''),[edit,revise]=useState(null),[reply,quote]=useState(null)
 const [busy,wait]=useState(false),[error,warn]=useState(''),[emoji,picker]=useState(false),[jump,show]=useState(false),[copied,mark]=useState(null)
 const last=posts.at(-1)?.id
 function bottom(){stick.current=true;box.current.scrollTop=box.current.scrollHeight;show(false)}
 useEffect(()=>{
  const el=box.current
  if(anchor.current){el.scrollTop+=el.scrollHeight-anchor.current;anchor.current=0}
  else if(!query&&stick.current)el.scrollTop=el.scrollHeight
 },[last,query,posts.length])
 useEffect(()=>{
  if(!active.unread||query||!last||jump)return
  function read(){if(!document.hidden)send(group?'readRoom':'dmRead',{room,id:group?room:last}).catch(e=>warn(e.message))}
  read();document.addEventListener('visibilitychange',read)
  return ()=>document.removeEventListener('visibilitychange',read)
 },[active.unread,group,last,query,room,jump])
 function update(text){write(text);if(!edit)sessionStorage.setItem(key,text)}
 function cancel(){if(edit)write(sessionStorage.getItem(key)||'');revise(null);quote(null);picker(false)}
 async function act(action,body){
  if(busy)return
  wait(true);warn('')
  try{
   await send(group?action:'dm'+action[0].toUpperCase()+action.slice(1),{room,...body})
   if(action==='post'||action==='edit'){
    if(!edit){sessionStorage.removeItem(key);write('')}
    cancel();search('');stick.current=true
    requestAnimationFrame(()=>input.current?.focus())
   }
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 function submit(e){
  e.preventDefault()
  if(draft.trim())act(edit?'edit':'post',{body:draft,reply:reply?.id,id:edit})
 }
 async function copy(p){
  try{await navigator.clipboard.writeText(p.body);mark(p.id);setTimeout(()=>mark(null),1400)}catch{warn('Select the message text to copy it.')}
 }
 return <section className="talk-thread">
 <header className="talk-row"><button className="talk-back" aria-label="Conversations" onClick={back}><ArrowLeft/></button>
 <Face item={active} group={group}/><div className="talk-grow"><h2>{active.name}</h2><small>{group?active.members.length+' members · Private':active.disabled?'Inactive account':active.online?'Recently active':active.title}</small></div>
 {!active.disabled&&<Link aria-label="Video meeting" title="Video meeting" to={'/meetings?new=1&'+(group?'group':'userId')+'='+room}><Video/></Link>}
 <button aria-pressed={pinned} aria-label={pinned?'Unpin':'Pin conversation'} title={pinned?'Unpin':'Pin conversation'} onClick={pin}><Pin/></button>
 {group?<button aria-label="Group members" title="Group members" onClick={manage}><Users/></button>:<Link to={'/profile/'+room} aria-label="View profile" title="View profile"><ArrowUpRight/></Link>}</header>
 <label className="talk-find"><Search/><input type="search" aria-label="Search messages" maxLength={100} placeholder="Search messages" value={query} onChange={e=>{search(e.target.value);stick.current=true;anchor.current=0}}/></label>
 <div className="talk-log" role="log" ref={box} onScroll={e=>{const el=e.currentTarget;stick.current=el.scrollHeight-el.scrollTop-el.clientHeight<85;show(!stick.current)}}>
 {posts.length===limit&&limit<500&&<button onClick={()=>{anchor.current=box.current.scrollHeight;more(Math.min(limit+60,500))}}>Load earlier messages</button>}
 {!posts.length&&<div className="talk-empty"><MessagesSquare/><strong>{query?'No matches':'Start the conversation'}</strong><p>{query?'Try a different word.':'Write the first message below.'}</p></div>}
 {posts.map((p,i)=>{
 const mine=p.author===me.id,when=day(p.created)
 return <div key={p.id}>
 {(!i||day(posts[i-1].created)!==when)&&<div className="talk-day">{today(p.created)?'Today':when}</div>}
 <article className={mine?'talk-own':''}>
 <div className="talk-bubble">
 {group&&!mine&&<strong>{p.fullname||'Former teammate'}</strong>}
 {p.quoted&&!p.removed&&<blockquote>{p.quoted}</blockquote>}
 <p>{p.removed?'Message removed':p.body}</p>
 <small>{p.edited&&!p.removed?'Edited · ':''}{clock(p.created)}
 {!group&&mine&&!p.removed&&(p.status==='read'?<CheckCheck aria-label="Read"/>:<Check aria-label="Sent"/>)}</small>
 </div>
 {!p.removed&&<footer>
 {['Thanks','Agree','Love'].map((r,j)=>{
 const votes=p.reactions?.filter(v=>v.reaction===r)||[]
 return <button key={r} aria-label={r} title={r} aria-pressed={votes.some(v=>v.owner===me.id)} onClick={()=>act('react',{id:p.id,reaction:r})}>{['👏','👍','❤️'][j]}{votes.length||''}</button>
 })}
 <button aria-label="Reply" title="Reply" onClick={()=>{cancel();quote(p);input.current?.focus()}}><Reply/></button>
 <button aria-label="Copy" title="Copy" onClick={()=>copy(p)}>{copied===p.id?<Check/>:<Copy/>}</button>
 {mine&&<><button aria-label="Edit" title="Edit" onClick={()=>{quote(null);revise(p.id);write(p.body);input.current?.focus()}}><Pencil/></button>
 <button aria-label="Remove" title="Remove" onClick={()=>confirm('Remove this message for everyone?')&&act('remove',{id:p.id})}><Trash2/></button></>}
 </footer>}</article></div>
 })}</div>
 {jump&&!query&&<button className="talk-jump" onClick={bottom}><ArrowDown/>Latest</button>}
 {error&&<p role="alert">{error}</p>}
 {active.disabled?<p>This account is inactive.</p>:<form className="talk-compose" onSubmit={submit}>
 {(edit||reply)&&<div className="talk-row"><small>{edit?'Editing message':'Replying to '+(reply.fullname||'teammate')+' · '+reply.body.slice(0,65)}</small><button type="button" onClick={cancel} aria-label="Cancel"><X/></button></div>}
 {emoji&&<div className="talk-emoji">{['👋','😄','🙌','👍','🎉','❤️','🚀','✅'].map(v=><button key={v} type="button" onClick={()=>{if(draft.length+v.length<=4000)update(draft+v);picker(false);input.current.focus()}}>{v}</button>)}</div>}
 <div className="talk-row"><button type="button" aria-label="Emoji" aria-expanded={emoji} onClick={()=>picker(!emoji)}><Smile/></button>
 <textarea ref={input} aria-label="Message" rows={2} maxLength={4000} disabled={busy} placeholder={group?'Message the group…':'Write a message…'} value={draft} onChange={e=>update(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit()}}}/>
 <button className="talk-primary" aria-label={edit?'Save edit':'Send'} disabled={busy||!draft.trim()}>{edit?<Check/>:<Send/>}</button></div></form>}
 </section>
}
export default function Conversations({group=false}){
 const me=JSON.parse(localStorage.user),param=group?'room':'userId'
 const [params,change]=useSearchParams(),room=Number(params.get(param))||0
 const [term,find]=useState(''),[filter,select]=useState('All'),[modal,open]=useState(null)
 const [view,updateView]=useState({})
 const query=view.room===room?view.query:'',limit=view.room===room?view.limit:60
 const search=value=>updateView({room,query:value,limit:60})
 const more=value=>updateView({room,query,limit:value})
 const pinKey='talk-pins-'+me.email+'-'+group
 const [pins,set]=useState(()=>JSON.parse(localStorage.getItem(pinKey)||'[]'))
 const [data,error]=useLive((group?'groups':'direct')+'?'+new URLSearchParams({room,q:query,limit}))
 const rooms=data?.rooms||[],active=rooms.find(r=>r.id===room),pinned=pins.includes(room)
 const nav=id=>{change(id?{[param]:id}:{});updateView({});open(null)}

 function pin(){
  const ids=pinned?pins.filter(id=>id!==room):[room,...pins]
  set(ids);localStorage.setItem(pinKey,JSON.stringify(ids))
 }
 const visible=rooms.filter(r=>(filter==='All'||(filter==='Pinned'?pins.includes(r.id):r.unread>0))&&[r.name,r.preview,r.department,r.title].join(' ').toLowerCase().includes(term.trim().toLowerCase())).sort((a,b)=>Number(pins.includes(b.id))-Number(pins.includes(a.id)))
 const total=rooms.reduce((n,r)=>n+(r.unread||0),0)
 return <div className="talk">
 <header className="talk-row talk-heading"><div className="talk-grow"><h1>{group?'Groups':'Messages'}</h1><small>{total?total+' unread messages':group?'Private spaces for your team':'Direct conversations with teammates'}</small></div>
 <Link to={group?'/chat':'/groups'}>{group?<MessagesSquare/>:<Users/>}{group?'Chat':'Groups'}</Link>
 {group&&<button className="talk-primary" onClick={()=>open('create')}><Plus/>New group</button>}</header>
 {error&&<p role="alert">{error} <button onClick={notify}>Retry</button></p>}
 <div className={'talk-grid '+(room?'talk-open':'')}>
 <aside>
 <label className="talk-find"><Search/><input aria-label="Find conversations" type="search" placeholder={group?'Search groups':'Find a teammate'} value={term} onChange={e=>find(e.target.value)}/></label>
 <div className="talk-filters">{['All','Unread','Pinned'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>select(f)}>{f}</button>)}</div>
 <div className="talk-list">
 {!data?<p>Loading…</p>:!visible.length&&<div className="talk-empty"><strong>{rooms.length?'No matches':group?'No groups yet':'No teammates yet'}</strong>
 {rooms.length?<button onClick={()=>{select('All');find('')}}>Clear filters</button>:group?<button onClick={()=>open('create')}>Create a group</button>:me.role==='Admin'&&<Link to="/access"><UserPlus/>Invite teammate</Link>}</div>}
 {visible.map(r=><button key={r.id} aria-pressed={room===r.id} onClick={()=>nav(r.id)}>
 <Face item={r} group={group}/><span className="talk-grow"><strong>{r.name}</strong><small>{r.preview||(group?r.members.length+' members':[r.title,r.department].filter(Boolean).join(' · '))}</small></span>
 <span className="talk-end">{r.latest&&<small>{today(r.latest)?clock(r.latest):new Date(r.latest).toLocaleDateString(undefined,{day:'numeric',month:'short'})}</small>}
 {r.unread>0?<b>{r.unread}</b>:pins.includes(r.id)&&<Pin/>}</span></button>)}</div>
 </aside>
 {active&&data.room===room&&!error?<Thread key={room} {...{active,group,me,query,search,more,limit,pinned,pin}} posts={data.posts} back={()=>nav(0)} manage={()=>open(room)}/>:
 <section className="talk-welcome talk-empty">
 <div className="talk-art"><MessagesSquare/><span>✦</span><b>•••</b></div>
 <h2>{room?data?.room===room?'Conversation unavailable':'Loading conversation…':group?'Bring your team together':'Start a conversation'}</h2>
 <p>{group?'Discuss a project, share updates and reply to teammates in a private group.':'Choose a teammate to send a message. Pin frequent chats to keep them close.'}</p>
 {room?<button onClick={()=>nav(0)}>Back to conversations</button>:group?<button className="talk-primary" onClick={()=>open('create')}><Plus/>Create a group</button>:rooms.length?<button className="talk-primary" onClick={()=>nav(rooms[0].id)}>{rooms[0].latest?'Continue with ':'Message '}{rooms[0].name}<ArrowUpRight/></button>:me.role==='Admin'&&<Link className="talk-primary" to="/access"><UserPlus/>Invite a teammate</Link>}
 <small><LockKeyhole/> {group?'Members only':'Private conversation'}</small></section>}
 </div>
 {modal&&data&&(modal==='create'||(active&&modal===room))&&<Members active={modal===room?active:null} people={data.people} me={me} close={()=>open(null)} done={nav}/>}
 </div>
}
