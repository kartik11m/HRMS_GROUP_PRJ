import {useState,useEffect,useRef} from 'react'
import {Link} from 'react-router-dom'
import {ArrowUpRight,RefreshCw,Send,Sparkles,Star,Trophy,UserPlus,Users,Search,Gift} from 'lucide-react'
import {api} from '../services/api'
import {Post} from '../components/Feed/FeedPage2'
import {Avatar} from '../components/Profile/People'
import {disabled} from '../components/Profile/person'
import './recognition.css'

const badges=[
 ['🤝','Teamwork','Thanks for stepping in when '],
 ['💡','Innovation','Your idea helped us '],
 ['🧭','Leadership','You gave us direction by '],
 ['🚀','Impact','Your work made a difference because '],
 ['🌱','Mentoring','I learned something new when you ']
]
export default function Recognition(){
 const me=JSON.parse(localStorage.user),admin=me.role==='Admin'
 const [data,set]=useState(null),[error,warn]=useState(''),[notice,tell]=useState(''),[busy,wait]=useState(false)
 const [id,pick]=useState(''),[badge,choose]=useState(0),[message,write]=useState(''),[amount,grant]=useState('')
 const [query,search]=useState(''),[filter,select]=useState('Team'),[limit,more]=useState(5),[period,range]=useState('30')
 const seq=useRef(0),field=useRef(null)
 const [emoji,category,starter]=badges[badge]
 async function load(){
  const n=++seq.current
  try{
   const [users,feed,account]=await Promise.all([api('users'),api('appreciations'),api('workspace/me')])
   if(n===seq.current){set({people:users.users,posts:feed.data,balance:account.points});warn('')}
  }catch(e){if(n===seq.current)warn(e.message)}
 }
 useEffect(()=>{load()},[])
 const {people=[],posts=[],balance}=data||{}
 const list=people.filter(p=>p.id!==me.id&&!disabled(p))
 const recipient=list.find(p=>String(p.id)===id)
 const available=list.length>0
 const visible=posts.filter(p=>(filter==='Team'||me.id===(filter==='Sent'?p.sender_id:p.recipient_id))&&
 [p.sender_name,p.recipient_name,p.category,p.message,p.title].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const counts=new Map()
 const cutoff=Number(period)?Date.now()-Number(period)*86400000:0
 for(const p of posts)if(new Date(p.created_at).getTime()>=cutoff&&p.recipient_id!==p.sender_id)counts.set(p.recipient_id,(counts.get(p.recipient_id)||0)+1)
 const leaders=people.filter(p=>!disabled(p)&&counts.has(p.id)).sort((a,b)=>counts.get(b.id)-counts.get(a.id)||a.fullname.localeCompare(b.fullname)).slice(0,5)
 async function publish(e){
  e.preventDefault()
  if(!recipient||!message.trim()||busy)return
  const points=admin?Number(amount):0
  if(points&&!confirm('Grant '+points+' points to '+recipient.fullname+' and publish this message?'))return
  wait(true);warn('');tell('')
  try{
   const common={category,emoji}
   if(points)await api('admin/users/'+id+'/points',{method:'POST',body:{...common,amount:points,reason:message.trim()}})
   else await api('appreciations',{method:'POST',body:{...common,title:category+' appreciation',message:message.trim(),recipient_id:recipient.id,points:0,source:'feed'}})
   tell('Published to the team feed for '+recipient.fullname+(points?' · +'+points+' pts':''))
   write('');pick('');grant('');search('');select('Team');choose(0)
   window.dispatchEvent(new Event('activity:updated'))
   await load()
  }catch(e){warn(e.message)}finally{wait(false)}
 }
 return <div className="fd-wrap kudos">
 {error&&<div className="fd-row" role="alert">{error}<button onClick={load}><RefreshCw/>Retry</button></div>}
 {!data?!error&&<p>Loading recognition…</p>:<>
 <div className="ku-grid">
 <div className="fd-panel ku-compose">
 <div className="fd-row"><h2><Sparkles/>Appreciate a colleague</h2><button aria-label="Refresh recognition" disabled={busy} onClick={load}><RefreshCw/></button></div>
 {!available&&<div className="ku-first"><Users/><div><strong>No other active teammates yet</strong><p>{admin?'Invite someone to join before publishing. You can draft a note below.':'You can publish when another teammate joins.'}</p></div>
 {admin&&<Link to="/access"><UserPlus/>Invite</Link>}</div>}
 <form onSubmit={publish}>
 <fieldset disabled={busy}>
 {available&&<label>Send to<select required value={id} onChange={e=>pick(e.target.value)}><option value="">Choose a teammate</option>{list.map(u=><option key={u.id} value={u.id}>{u.fullname} · {u.email}</option>)}</select></label>}
 <div>What stood out?<div className="ku-badges">{badges.map(([icon,title],i)=><button key={title} type="button" aria-pressed={badge===i} onClick={()=>choose(i)}><span>{icon}</span>{title}</button>)}</div></div>
 <label>Your message<textarea ref={field} rows="3" maxLength={1500} required value={message} onChange={e=>write(e.target.value)} placeholder={starter+'…'}/></label>
 <div className="fd-row ku-helper"><button type="button" disabled={!!message.trim()} onClick={()=>{write(starter);field.current.focus()}}>Use suggested opening</button><small>{message.length} / 1500</small></div>
 {admin&&available&&<div className="fd-row ku-grant"><label htmlFor="ku-points"><Star/>Grant points <small>Optional · admin award</small></label>
 <input id="ku-points" type="number" min="0" max="2147483647" placeholder="0" value={amount} onChange={e=>grant(e.target.value)}/></div>}
 </fieldset>
 <div className="fd-row"><small>Visible on the team feed</small><button className="fd-action" disabled={busy||!recipient||!message.trim()}><Send/>{busy?'Publishing…':'Publish appreciation'}</button></div>
 {notice&&<div role="status">{notice}</div>}
 </form></div>
 <div className="ku-side">
 <section className="ku-note" key={badge}><div className="fd-row"><strong>Live preview</strong><span>{emoji}</span></div>
 <h2>{recipient?'For '+recipient.fullname:'For a teammate'}</h2><p>{message.trim()||starter+'…'}</p><div className="fd-row"><strong>{category}</strong>{Number(amount)>0&&<b>+{amount} pts</b>}</div></section>
 <section className="fd-panel ku-rank"><h2><Trophy/>Most appreciated</h2>
 <select aria-label="Ranking period" value={period} onChange={e=>range(e.target.value)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="0">All time</option></select>
 {leaders.map(u=><Link key={u.id} to={'/profile/'+u.id}><Avatar user={u}/><strong>{u.fullname}</strong><b>{counts.get(u.id)}</b></Link>)}
 <small>{leaders.length?'Ranked by notes received. Each note counts once.':'No notes in this period. Each thank-you counts once, regardless of points.'}</small></section>
 <Link className="ku-wallet" to="/redemption"><Gift/>{Number(balance||0).toLocaleString()} pts · Explore rewards <ArrowUpRight/></Link>
 </div></div>
 <div className="fd-row ku-heading"><h2>Recognition wall</h2><Link to="/feed">Team feed <ArrowUpRight/></Link></div>
 <div className="fd-row fd-filter"><div>{['Team','Received','Sent'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{select(f);more(5)}}>{f}</button>)}</div>
 <label><Search/><input type="search" aria-label="Search recognition" placeholder="Search people or messages" value={query} onChange={e=>{search(e.target.value);more(5)}}/></label></div>
 {!visible.length&&<div className="fd-panel"><p>{posts.length?'No matching notes.':'Your team’s first appreciation will appear here.'}</p></div>}
 {visible.slice(0,limit).map(p=><Post key={p.id} post={p} me={me} reload={load}/>)}
 {visible.length>limit&&<button onClick={()=>more(limit+5)}>Show more</button>}
 </>}</div>
}
