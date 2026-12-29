import {useEffect,useRef,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {Video,VideoOff,Mic,MicOff,MonitorUp,PhoneOff,Copy,CalendarPlus,Users,ArrowLeft,Plus,X,Volume2} from 'lucide-react'
import {api} from '../services/api'
import {conference} from '../services/conference'
import {useMeetings} from '../services/meetings'
import './meetings.css'

const when=d=>new Date(d).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
function Tile({name,stream,video,audio,screen,self,status}){
 const ref=useRef(null)
 const [blocked,ask]=useState(false)
 useEffect(()=>{
  const el=ref.current
  el.srcObject=stream
  if(stream)el.play().catch(e=>{if(e.name==='NotAllowedError')ask(true)})
  return ()=>{el.srcObject=null}
 },[stream])
 return <article className={'vc-tile '+(screen?'vc-share':'')}>
 <video ref={ref} muted={!!self} playsInline autoPlay style={{opacity:video?1:0,transform:self&&!screen?'scaleX(-1)':'none'}}/>
 {!video&&<b>{name.split(' ').map(w=>w[0]).slice(0,2).join('')}</b>}
 <small>{audio?<Mic/>:<MicOff/>}{name}{screen?' · Sharing':''}</small>
 {status&&status!=='connected'&&<span>{['failed','disconnected'].includes(status)?'Connection failed · Rejoin or change network':'Connecting…'}</span>}
 {blocked&&<button onClick={()=>ref.current.play().then(()=>ask(false))}><Volume2/>Play audio</button>}
 </article>
}
function Room({call,me,back,end,now}){
 const [peers,list]=useState([]),[phase,set]=useState('preview'),[message,warn]=useState(''),[busy,wait]=useState(false)
 const tracks=useRef({}),session=useRef(null),alive=useRef(true)
 const [local,preview]=useState({})
 function reset(){
  session.current?.stop();session.current=null
  for(const t of Object.values(tracks.current))t.stop()
  tracks.current={}
 }
 useEffect(()=>{
  alive.current=true
  function leave(){reset();preview({});list([]);set('preview')}
  window.addEventListener('pagehide',leave)
  return ()=>{alive.current=false;reset();window.removeEventListener('pagehide',leave)}
 },[])
 async function sync(){
  const {screen,mic,cam}=tracks.current
  preview({screen:!!screen,audio:!!mic,video:!!(screen||cam),stream:new MediaStream([screen||cam,mic].filter(Boolean))})
  try{await session.current?.publish()}catch{warn('Device update failed. Leave and rejoin.')}
 }
 async function toggle(kind){
  const current=tracks.current
  warn('')
  if(current[kind]){current[kind].stop();delete current[kind];await sync();return}
  wait(true)
  try{
   const devices=navigator.mediaDevices
   const stream=kind==='screen'?await devices.getDisplayMedia({video:{frameRate:12},audio:false}):await devices.getUserMedia(kind==='cam'?{video:{width:{ideal:640},height:{ideal:360},frameRate:{ideal:20}}}:{audio:{echoCancellation:true,noiseSuppression:true}})
   const track=stream.getTracks()[0]
   if(!alive.current||current!==tracks.current){track.stop();return}
   current[kind]=track
   track.onended=()=>{if(current[kind]===track&&current===tracks.current){delete current[kind];sync()}}
   await sync()
  }catch{warn('Device unavailable or permission denied. Check browser permissions or join without it.')}
  finally{wait(false)}
 }
 function join(){
  if(!window.RTCPeerConnection)return warn('Use a browser with WebRTC support.')
  set('connecting');warn('')
  session.current=conference(call.id,tracks.current,(members,ready)=>{list(members);if(ready)set('joined')},reason=>{
   reset();list([]);preview({});set('preview');warn(reason)
  })
 }
 const ready=Date.parse(call.starts)-600000<=now
 return <section className="vc-room">
 <header><button onClick={back}><ArrowLeft/>Meetings</button><strong>{call.title}</strong><span><Users/>{peers.length+1} / {call.participants.length}</span></header>
 <div className={'vc-tiles '+(peers.length?'vc-many':'')+(peers.some(p=>p.screen)||local.screen?' vc-present':'')}>
 <Tile self name="You" {...local}/>{peers.map(p=><Tile key={p.id} {...p}/>)}</div>
 {message&&<p role="alert">{message}</p>}
 <p>{phase==='preview'?when(call.starts)+' · '+call.names.join(', '):phase==='connecting'?'Connecting…':peers.length?'Connected · Ends '+when(call.ends):'Waiting for teammates to join…'}</p>
 <footer>
 <button disabled={busy} aria-pressed={!!local.audio} onClick={()=>toggle('mic')}>{local.audio?<Mic/>:<MicOff/>}{local.audio?'Mute':'Unmute'}</button>
 <button disabled={busy||local.screen} aria-pressed={!!local.video} onClick={()=>toggle('cam')}>{local.video?<Video/>:<VideoOff/>}{local.video?'Camera off':'Camera on'}</button>
 {phase==='joined'&&navigator.mediaDevices?.getDisplayMedia&&<button disabled={busy} onClick={()=>toggle('screen')}><MonitorUp/>{local.screen?'Stop sharing':'Share screen'}</button>}
 {phase==='preview'?<button className="vc-main" onClick={join} disabled={busy||!ready}>{ready?'Join now':'Opens 10 min before start'}</button>:<button className="vc-red" onClick={back}><PhoneOff/>Leave</button>}
 {phase==='joined'&&call.host===me.id&&<button onClick={()=>end(call)}>End for all</button>}
 </footer></section>
}
function Schedule({initial,group,close,created}){
 const ref=useRef(null)
 const [people,set]=useState([]),[ids,pick]=useState(initial?[initial]:[]),[name,title]=useState(''),[later,schedule]=useState(false)
 const [busy,wait]=useState(false),[error,warn]=useState(''),[query,find]=useState('')
 useEffect(()=>{
  const el=ref.current,c=new AbortController(),opts={signal:c.signal}
  el.showModal()
  Promise.all([api('workspace/connect/direct',opts),group?api('workspace/connect/groups',opts):null]).then(([data,groups])=>{
   const list=data.rooms.filter(p=>!p.disabled)
   set(list)
   const team=groups?.rooms.find(r=>r.id===group)
   if(team){title(team.name+' sync');const members=list.filter(p=>team.members.includes(p.id));if(members.length<=5)pick(members.map(p=>p.id));else set(members)}
   else if(initial)title('Call with '+(list.find(p=>p.id===initial)?.name||'teammate'))
  }).catch(e=>{if(!c.signal.aborted)warn(e.message)})
  return ()=>{c.abort();el.close()}
 },[initial,group])
 async function submit(e){
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  wait(true)
  try{
   const call=await api('workspace/calls',{method:'POST',body:{title:name,people:ids,start:later?new Date(f.get('start')).toISOString():null,duration:Number(f.get('duration'))}})
   created(call,later)
  }catch(err){warn(err.message);wait(false)}
 }
 return <dialog ref={ref} aria-label="New video meeting" onCancel={e=>{e.preventDefault();if(!busy)close()}}><form onSubmit={submit}>
 <header><h2>New video meeting</h2><button type="button" aria-label="Close" disabled={busy} onClick={close}><X/></button></header>
 <label>Meeting title<input required maxLength={100} placeholder="Weekly team sync" value={name} onChange={e=>title(e.target.value)}/></label>
 <header><button type="button" aria-pressed={!later} onClick={()=>schedule(false)}>Meet now</button><button type="button" aria-pressed={later} onClick={()=>schedule(true)}>Schedule</button>
 <select name="duration" aria-label="Duration" defaultValue="30">{[15,30,45,60,90,120].map(n=><option value={n} key={n}>{n} min</option>)}</select></header>
 {later&&<label>Starts · {Intl.DateTimeFormat().resolvedOptions().timeZone}<input type="datetime-local" required name="start"/></label>}
 <label>Invite teammates · {ids.length} / 5<input placeholder="Search people" type="search" value={query} onChange={e=>find(e.target.value)}/></label>
 <div className="vc-people">{people.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).map(p=><label key={p.id}><input type="checkbox" checked={ids.includes(p.id)} disabled={ids.length>=5&&!ids.includes(p.id)} onChange={e=>pick(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/>{p.name} · {p.department||p.title}</label>)}
 {!people.length&&<p>No other active teammates available.</p>}</div>
 <small>Only invited people can join. Confirming sends a Dayflow inbox invitation.</small>
 {error&&<p role="alert">{error}</p>}<button className="vc-main" disabled={busy||!ids.length}>{busy?'Creating…':later?'Schedule & invite':'Create room & invite'}</button></form></dialog>
}
export default function Meetings(){
 const [params,change]=useSearchParams(),me=JSON.parse(localStorage.user)
 const [calls,error,reload]=useMeetings()
 const [message,tell]=useState(''),[now,tick]=useState(Date.now)
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),5000);return()=>clearInterval(t)},[])
 const id=params.get('join'),active=calls?.find(c=>c.id===id&&Date.parse(c.ends)>now)
 function back(){change({},{replace:true});tell('')}
 async function end(c){
  if(!confirm('End or cancel this meeting for everyone?'))return
  try{await api('workspace/calls/'+c.id,{method:'DELETE'});back();reload()}catch(e){tell(e.message)}
 }
 async function copy(c){
  const link=location.origin+'/meetings?join='+c.id
  try{await navigator.clipboard.writeText(link);tell('Invite-only link copied.')}catch{tell(link)}
 }
 return <main className="vc">
 {(error||message)&&<p role="status">{error||message}</p>}
 {active?<Room key={active.id} call={active} me={me} back={back} end={end} now={now}/>:<>
 <section className="vc-hero"><span><Video/> Dayflow video</span><h1>Meetings</h1><p>Start a private call or schedule time with up to five teammates.</p><button onClick={()=>change({new:'1'})}><Plus/>New meeting</button></section>
 {id&&calls&&<p>This meeting ended or you’re not on the invite list.</p>}
 <header><h2>My video meetings</h2><button onClick={reload}>Refresh</button></header>
 {calls?.filter(c=>Date.parse(c.ends)>now).map(c=><article key={c.id}><div><small>{when(c.starts)} · {Math.round((Date.parse(c.ends)-Date.parse(c.starts))/60000)} min</small><h2>{c.title}</h2><p>{c.names.join(', ')}</p></div>
 <footer><button title="Copy meeting link" aria-label="Copy meeting link" onClick={()=>copy(c)}><Copy/></button>{c.host===me.id&&<button onClick={()=>end(c)}>{Date.parse(c.starts)>now?'Cancel':'End'}</button>}
 <button className="vc-main" onClick={()=>change({join:c.id})}><Video/>{Date.parse(c.starts)-600000<=now?'Join':'Preview'}</button></footer></article>)}
 {calls&&!calls.length&&<article><CalendarPlus/>No upcoming video meetings. Start one here or from a conversation.</article>}
 <Link to="/event">View company events</Link>
 {params.has('new')&&<Schedule initial={Number(params.get('userId'))} group={Number(params.get('group'))} close={back} created={async(c,later)=>{await reload();change(later?{}:{join:c.id},{replace:true});tell('Invitations sent.')}}/>}</>}
 </main>
}
