import MeetingStrip from '../components/MeetingStrip'
import {useEffect,useRef,useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {CalendarDays,CalendarPlus,ChevronLeft,ChevronRight,Clock,Users,MapPin,Search,Plus,ArrowUpRight,Check,X,RefreshCw,Copy,Download,Pencil,Video} from 'lucide-react'
import {api} from '../services/api'
import {zone,notify} from '../services/connect'
import './events.css'

const kinds=['General','Workshop','Team Building','Training','Conference','Social','Symposium','Expo','Forum']
const pad=n=>String(n).padStart(2,'0')
const dateKey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
const time=d=>d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
const longDate=d=>d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'})
const normalize=e=>({...e,start:new Date(e.starts||e.event_date+'T'+e.start_time),end:new Date(e.ends||e.event_date+'T'+e.end_time),joined:['Confirmed','Waitlisted'].includes(e.response),cancelled:e.status==='Cancelled'})
function exportEvent(e){
 const stamp=d=>d.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const escape=s=>String(s||'').replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replaceAll(',','\\,').replaceAll(';','\\;')
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Dayflow//Events//EN','BEGIN:VEVENT','UID:event-'+e.id+'-'+Date.parse(e.created_at)+'@'+location.hostname,'DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(e.start),'DTEND:'+stamp(e.end),'SUMMARY:'+escape(e.title),'LOCATION:'+escape(e.location),'DESCRIPTION:'+escape(e.description),'END:VEVENT','END:VCALENDAR','']
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
 a.download='dayflow-'+e.id+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function Month({events,day,pick}){
 const [month,set]=useState(()=>new Date())
 const first=new Date(month.getFullYear(),month.getMonth(),1),count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate()
 const move=n=>set(new Date(first.getFullYear(),first.getMonth()+n,1))
 return <section className="ev-panel ev-calendar">
 <div className="ev-row"><h2>{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h2><div className="ev-row">
 <button aria-label="Previous month" onClick={()=>move(-1)}><ChevronLeft/></button><button aria-label="Next month" onClick={()=>move(1)}><ChevronRight/></button></div></div>
 <div className="ev-days">{['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=><span key={d}>{d}</span>)}
 {Array.from({length:count},(_,i)=>{
 const d=new Date(first.getFullYear(),first.getMonth(),i+1),key=dateKey(d),onDay=events.filter(e=>dateKey(e.start)===key&&!e.cancelled)
 return <button key={key} aria-label={longDate(d)+' · '+onDay.length+' events'} aria-pressed={day===key} aria-current={key===dateKey(new Date())?'date':undefined} style={i?{}:{gridColumnStart:(first.getDay()+6)%7+1}} onClick={()=>pick(day===key?'':key)}>
 {i+1}{!!onDay.length&&<i className={onDay.some(e=>e.joined)?'attend':''}/>}</button>
 })}</div>
 <div className="ev-row"><small>● Event <span>● My RSVP</span></small><button onClick={()=>{set(new Date());pick(dateKey(new Date()))}}>Today</button></div></section>
}
function Editor({e,save,busy,error,close,day}){
 const modal=useRef(null)
 useEffect(()=>{const el=modal.current;el.showModal();return ()=>el.close()},[])
 const tz=e.event_zone||zone()
 return <dialog ref={modal} aria-labelledby="ev-title" onCancel={ev=>{ev.preventDefault();if(!busy)close()}}><form onSubmit={ev=>{
  ev.preventDefault()
  const body=Object.fromEntries(new FormData(ev.currentTarget))
  save(e.id?'PUT':'POST',e.id?'/'+e.id:'',{...body,max_attendees:body.max_attendees?Number(body.max_attendees):null,event_zone:tz})
 }}>
 <div className="ev-row"><h2 id="ev-title">{e.id?'Edit event':'New event'}</h2><button type="button" disabled={busy} onClick={close} aria-label="Close"><X/></button></div>
 <label>Event name<input autoFocus name="title" defaultValue={e.title} required maxLength={160} placeholder="Design open house"/></label>
 <div className="ev-pair"><label>Date<input name="event_date" type="date" required defaultValue={e.event_date||day||dateKey(new Date())}/></label>
 <label>Category<select name="event_type" defaultValue={e.event_type||'General'}>{[...new Set([...kinds,e.event_type].filter(Boolean))].map(t=><option key={t}>{t}</option>)}</select></label>
 <label>Starts<input type="time" name="start_time" required defaultValue={e.start_time?.slice(0,5)||'10:00'}/></label>
 <label>Ends<input type="time" name="end_time" required defaultValue={e.end_time?.slice(0,5)||'11:00'}/></label></div>
 <small>Organizer time · {tz}</small>
 <label>Location or meeting link<input name="location" maxLength={255} defaultValue={e.location} placeholder="Conference room or https://…"/></label>
 <label>Capacity<input type="number" name="max_attendees" min={Math.max(e.attendee_count||0,1)} max="2147483647" defaultValue={e.max_attendees} placeholder="Unlimited · leave blank"/></label>
 <label>About the event<textarea name="description" rows="3" defaultValue={e.description} maxLength={3000}/></label>
 {error&&<p role="alert">{error}</p>}
 <button className="ev-main" disabled={busy}>{busy?'Saving…':e.id?'Save & notify attendees':'Publish to team'}</button></form></dialog>
}
function Roster({event,busy,save,live}){
 const [people,set]=useState(null)
 useEffect(()=>{
  const c=new AbortController()
  api('events/'+event.id+'/attendees',{signal:c.signal}).then(set).catch(()=>{if(!c.signal.aborted)set(false)})
  return ()=>c.abort()
 },[event.id,event.attendee_count,event.waiting])
 return <div className="ev-roster">{!people?<p>{people===false?'Could not load attendees.':'Loading attendees…'}</p>:people.length?people.map(p=><div className="ev-row" key={p.user_id}>
 <strong>{p.fullname}</strong><small>{p.rsvp_status}</small>
 {live&&<button disabled={busy} onClick={()=>confirm('Remove '+p.fullname+' from this event?')&&save('DELETE','/'+event.id+'/attendees/'+p.user_id)}>Remove</button>}</div>):<p>No registrations yet.</p>}</div>
}
export default function ProfessionalEventsPage(){
 const me=JSON.parse(localStorage.user),[params,change]=useSearchParams(),selected=Number(params.get('id'))
 const [rows,set]=useState(null),[error,warn]=useState(''),[busy,wait]=useState(false),[notice,tell]=useState('')
 const [day,pick]=useState(''),[tab,choose]=useState('Upcoming'),[query,search]=useState(''),[type,kind]=useState(''),[editor,edit]=useState(null)
 const [calendar,showCalendar]=useState(false)
 const [now,tick]=useState(Date.now),seq=useRef(0)
 async function load(){
  const n=++seq.current
  try{
   const list=await api('events')
   if(seq.current===n){set(list.map(normalize).sort((a,b)=>a.start-b.start));tick(Date.now())}
  }catch(e){if(n===seq.current)warn(e.message)}
 }
 useEffect(()=>{
  load()
  const update=()=>{if(!document.hidden)load()}
  window.addEventListener('dayflow-updates',update)
  const timer=setInterval(()=>tick(Date.now()),30000)
  return ()=>{clearInterval(timer);window.removeEventListener('dayflow-updates',update)}
 },[])
 function reset(t='Upcoming'){
  pick('');search('');kind('');choose(t);change({});tell('');warn('')
 }
 function focus(id){reset('All');showCalendar(false);change({id})}
 async function save(method,path,body){
  if(busy)return
  wait(true);warn('');tell('')
  try{
   const result=await api('events'+path,{method,body})
   if(editor){edit(null);focus(result.id)}
   tell(result.response==='Waitlisted'?'You’re on the waitlist. Watch your inbox for a spot.':result.response==='Confirmed'?'You’re going!':editor?'Event saved.':path.includes('attendees')?'Registration removed.':'Event cancelled.')
   window.dispatchEvent(new Event('events:updated'));notify();await load()
  }catch(e){warn(e.message)}
  finally{wait(false)}
 }
 const events=rows||[],future=events.filter(e=>!e.cancelled&&e.end>now),next=future[0]
 const list=events.filter(e=>(selected?e.id===selected:
  (!day||dateKey(e.start)===day)&&(!type||type===e.event_type)&&[e.title,e.location,e.event_type,e.description].join(' ').toLowerCase().includes(query.toLowerCase().trim())&&
  (tab==='All'||(tab==='Upcoming'?future.includes(e):tab==='My events'?e.joined&&!e.cancelled:e.end<=now&&!e.cancelled))))
 if(tab==='Past')list.reverse()
 const clearFocus=()=>{if(selected){change({});choose('All')}}
 return <div className="ev">
 <header className="ev-row"><div><h1>Events</h1><small>Team calendar · {zone()}</small></div><div className="ev-row">
 <button aria-label="Refresh events" onClick={()=>{warn('');load()}}><RefreshCw/></button>
 {me.role==='Admin'&&<button className="ev-main" onClick={()=>{warn('');edit({})}}><Plus/>New event</button>}</div></header>
 <button className="ev-toggle" aria-expanded={calendar} onClick={()=>showCalendar(!calendar)}><CalendarDays/>{calendar?'Hide calendar':'View calendar'}</button>
 <div className={'ev-grid '+(calendar?'ev-expanded':'')}><div>
 <section className="ev-hero">
 <div className="ev-ticket" aria-hidden="true"><span>{(next?.start||new Date()).toLocaleString(undefined,{month:'short'})}</span><b>{(next?.start||new Date()).getDate()}</b></div>
 <small><CalendarDays/> {next?next.start<=now?'Happening now':'Up next':'Team events'}</small>
 <h2>{next?.title||(rows?'Your calendar is clear':'Loading events…')}</h2>
 {next?<><p>{longDate(next.start)} · {time(next.start)}</p><button onClick={()=>focus(next.id)}>View event <ArrowUpRight/></button></>:<p>New team events will appear here.</p>}</section>
 <div className="ev-row ev-tabs">{['Upcoming','My events','Past','All'].map(t=><button key={t} aria-pressed={!selected&&t===tab} onClick={()=>reset(t)}>{t}</button>)}</div>
 <div className="ev-row ev-tools"><label><Search/><input type="search" placeholder="Search events or venues" aria-label="Search events" value={query} onChange={e=>{clearFocus();search(e.target.value)}}/></label>
 <select aria-label="Event category" value={type} onChange={e=>{clearFocus();kind(e.target.value)}}><option value="">All categories</option>{[...new Set(events.map(e=>e.event_type).filter(Boolean))].map(t=><option key={t}>{t}</option>)}</select></div>
 {(!!selected||day)&&<button onClick={()=>reset()}>{day||'Selected event'} <X/></button>}
 {notice&&<p role="status">{notice}</p>}{error&&!editor&&<p role="alert">{error}</p>}
 {rows&&!list.length&&<section className="ev-panel ev-empty"><CalendarDays/><h2>{day?'No events on this date':'No matching events'}</h2><button onClick={()=>reset('All')}>Show all events</button></section>}
 {list.map(e=>{
 const full=e.max_attendees&&e.attendee_count>=e.max_attendees,manager=e.created_by===me.id||me.role==='Admin',live=!e.cancelled&&e.end>now,online=/^https:\/\//i.test(e.location)
 return <article className="ev-panel ev-event" key={e.id}>
 <div className="ev-date"><b>{e.start.getDate()}</b>{e.start.toLocaleString(undefined,{month:'short'})}</div>
 <div className="ev-info"><div className="ev-row"><strong>{e.event_type}</strong><small>{e.cancelled?'Cancelled':!live?'Ended':e.joined?e.response:full?'Waitlist open':e.start<=now?'Live now':'Upcoming'}</small></div>
 <h2>{e.title}</h2><p><Clock/>{longDate(e.start)} · {time(e.start)} – {time(e.end)}</p>
 {e.location&&(online&&live?<a href={e.location} target="_blank" rel="noreferrer"><Video/>Meeting link <ArrowUpRight/></a>:<p><MapPin/>{e.location}</p>)}
 <p><Users/>{e.attendee_count}{e.max_attendees?' / '+e.max_attendees:''} going{e.waiting?' · '+e.waiting+' waiting':''}</p>
 {e.description&&<p className="ev-text">{e.description}</p>}
 {e.creator_name&&<small>Hosted by {e.creator_name}</small>}
 <div className="ev-row ev-buttons">
 {live&&(e.joined?<button disabled={busy} onClick={()=>confirm('Withdraw from this event?')&&save('DELETE','/'+e.id+'/attendees/'+me.id)}><Check/>{e.response==='Confirmed'?'Withdraw':'Leave waitlist'}</button>:<button className="ev-main" disabled={busy} onClick={()=>save('POST','/'+e.id+'/register',{})}><CalendarPlus/>{full?'Join waitlist':'RSVP'}</button>)}
 {live&&<button title="Download calendar file" aria-label="Download calendar file" onClick={()=>exportEvent(e)}><Download/>.ics</button>}
 <button title="Copy event link" aria-label="Copy event link" onClick={async()=>{try{await navigator.clipboard.writeText(location.origin+'/event?id='+e.id);tell('Event link copied.')}catch{warn('Could not copy the link.')}}}><Copy/></button>
 {manager&&live&&<><button title="Edit event" aria-label="Edit event" onClick={()=>{warn('');edit(e)}}><Pencil/></button>
 <button disabled={busy} onClick={()=>confirm('Cancel this event and notify the team?')&&save('DELETE','/'+e.id)}>Cancel event</button></>}
 </div>{manager&&<details><summary>Attendee list</summary><RosterIfOpen live={live} event={e} save={save} busy={busy}/></details>}
 </div></article>
 })}
 </div>
 <div className="ev-side"><MeetingStrip/><Month events={events} day={day} pick={value=>{reset('All');pick(value);showCalendar(false)}}/>
 <section className="ev-panel"><h2>My schedule</h2>
 {future.filter(e=>e.joined).slice(0,4).map(e=><button className="ev-next" key={e.id} onClick={()=>focus(e.id)}><strong>{e.title}</strong><small>{longDate(e.start)} · {time(e.start)} · {e.response}</small></button>)}
 {!future.some(e=>e.joined)&&<p>RSVP to see your upcoming events here.</p>}
 <small>Confirmed attendees get an inbox reminder within 30 minutes of the start.</small></section></div>
 </div>{editor&&<Editor e={editor} day={day} busy={busy} error={error} save={save} close={()=>{warn('');edit(null)}}/>}
 </div>
}
function RosterIfOpen(props){
 const [open,set]=useState(false),ref=useRef(null)
 useEffect(()=>{const el=ref.current.parentElement;const toggle=()=>set(el.open);el.addEventListener('toggle',toggle);return()=>el.removeEventListener('toggle',toggle)},[])
 return <div ref={ref}>{open&&<Roster {...props}/>}</div>
}
