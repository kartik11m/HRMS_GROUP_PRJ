import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {ArrowUp,ArrowUpRight,Check,Download,Plus,Trash2,RefreshCw,BookOpen,Sparkles,Clock3,ListChecks,CalendarDays,Users} from 'lucide-react'
import {api} from '../services/api'

const base='workspace/studio/'
const today=()=>new Date().toLocaleDateString('sv-SE')
const month=(v,format='short')=>new Date(v+'-01T12:00').toLocaleDateString('en',{month:format,year:'2-digit'})
const num=v=>Number(v).toLocaleString(undefined,{maximumFractionDigits:1})
const colors={Violet:'#6240cf',Ocean:'#1261a5',Forest:'#0a705e',Berry:'#a12b68',Clay:'#a73f21'}
function useResource(route){
 const [data,set]=useState(null),[error,fail]=useState(''),[rev,bump]=useState(0)
 useEffect(()=>{
  const c=new AbortController()
  fail('')
  api(base+route,{signal:c.signal}).then(v=>{if(!c.signal.aborted)set(v)}).catch(e=>{if(!c.signal.aborted)fail(e.message)})
  return ()=>c.abort()
 },[route,rev])
 return [data,error,()=>bump(n=>n+1)]
}
function Loading({error,retry}){
 return error?<p role="alert">{error} <button onClick={retry}>Try again</button></p>:<div className="st-loading" role="status">Loading workspace…</div>
}
function Assistant({brand}){
 const me=JSON.parse(localStorage.user)
 const [text,write]=useState(''),[messages,set]=useState([]),[busy,wait]=useState(false)
 const bottom=useRef(null),field=useRef(null)
 const prompts=[['How much paid leave do I have?',CalendarDays],['What tasks are due?',ListChecks],['How many hours have I worked?',Clock3],me.role==='Employee'?['Who is my manager?',Users]:['What needs my approval?',Users]]
 useEffect(()=>{if(messages.length)bottom.current?.scrollIntoView({block:'nearest'})},[messages,busy])
 async function ask(q){
  const question=q.trim()
  if(!question||busy)return
  write('');wait(true)
  set(m=>[...m.slice(-38),{question}])
  try{
   const response=await api(base+'ask',{method:'POST',body:{question,date:today()}})
   set(m=>[...m,response])
  }catch(e){set(m=>[...m,{message:e.message,retry:question}])}
  finally{wait(false);field.current?.focus({preventScroll:true})}
 }
 return <div className="st-assistant">
 <header><h1>Ask Dayflow</h1>{!!messages.length&&<button disabled={busy} onClick={()=>set([])}>Clear chat</button>}</header>
 <div className="st-chat">
 <section>
 {!messages.length?<div className="st-welcome">
 <svg className="st-orbit" viewBox="0 0 120 100" aria-hidden="true">{Array.from({length:12},(_,n)=><ellipse key={n} cx="60" cy="50" rx="43" ry="19" transform={'rotate('+n*15+' 60 50)'}/>)}<circle cx="60" cy="50" r="8"/></svg>
 <h2>What can I help with, {me.fullname.split(' ')[0]}?</h2>
 <p>Ask about your workday or a published {brand.name} FAQ.</p>
 <div className="st-prompts">{prompts.map(([q,I])=><button key={q} onClick={()=>ask(q)}><I/>{q}</button>)}</div></div>:
 <div className="st-thread" role="log" aria-label="Conversation">{messages.map((m,i)=>m.question?<p className="st-question" key={i}>{m.question}</p>:<article key={i}><Sparkles/><div><p>{m.message}</p>
 {m.retry?<button onClick={()=>ask(m.retry)}>Try again</button>:m.link==='/assistant'?<small>{m.source}</small>:<Link to={m.link}>{m.source}<ArrowUpRight/></Link>}</div></article>)}
 {busy&&<p role="status">Checking your workspace…</p>}<div ref={bottom}/></div>}
 <form onSubmit={e=>{e.preventDefault();ask(text)}}>
 <textarea ref={field} rows={2} aria-label="Ask Dayflow" placeholder="Ask about tasks, payslips, meetings…" value={text} maxLength={350} onChange={e=>write(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();ask(text)}}}/>
 <button className="st-solid" aria-label="Send question" disabled={busy||!text.trim()}><ArrowUp/></button></form>
 <small>Read-only · One question at a time · Chat clears when you leave this page.</small>
 </section>
 <aside><h3><BookOpen/>Company FAQs</h3>
 {brand.answers.length?brand.answers.map((v,i)=><details key={i}><summary>{v.question}</summary><p>{v.answer}</p></details>):<p>Your administrator hasn’t published any answers yet.</p>}
 {me.role==='Admin'&&<Link to="/branding">Manage answers <ArrowUpRight/></Link>}
 <h3>More to ask</h3>{['My latest payslip','My review progress','What meetings do I have?','Latest company announcement','My unread alerts'].map(q=><button key={q} onClick={()=>ask(q)} disabled={busy}>{q}<ArrowUpRight/></button>)}
 <p>Dayflow matches questions locally to approved data sources. Verify important details in the linked record.</p>
 </aside></div></div>
}
const measures={hours:'Hours worked',shifts:'Closed shifts',leave:'Leave days',assigned:'Tasks assigned',completed:'Tasks completed',joined:'New starters',praise:'Recognitions'}
function exportCSV(report){
 const lines=[['Month',...Object.values(measures)],...report.trend.map(t=>[t.period,...Object.keys(measures).map(k=>t[k])])]
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([lines.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='Workforce-'+report.period+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function Insights(){
 const [period,choose]=useState(()=>today().slice(0,7)),[dept,filter]=useState(''),[key,metric]=useState('hours'),[index,select]=useState(5)
 const [data,error,retry]=useResource('insights?'+new URLSearchParams({period,dept}))
 const loading=!data||data.period!==period||data.dept!==dept
 const current=data?.trend[index],previous=data?.trend[index-1]
 const max=Math.max(1,...(data?.trend||[]).map(t=>t[key]))
 const diff=previous?current[key]-previous[key]:null
 const totals=data?.totals
 return <>
 <header><h1>Workforce insights</h1><button disabled={loading||!!error} onClick={()=>exportCSV(data)}><Download/>Export trend</button></header>
 <div className="st-filters"><strong>{data?.scope||'Team'}</strong>
 <label>Through<input aria-label="Through month" type="month" min="2000-01" max={today().slice(0,7)} value={period} onChange={e=>{if(e.target.value&&e.target.validity.valid){choose(e.target.value);select(5)}}}/></label>
 <label>Department<select value={dept} onChange={e=>filter(e.target.value)}><option value="">All departments</option>{data?.departments.map(d=><option key={d.dept}>{d.dept}</option>)}</select></label>
 <button onClick={retry} aria-label="Refresh insights"><RefreshCw/></button></div>
 {loading||error?<Loading error={error} retry={retry}/>:<>
 <dl className="st-stats">{[[totals.members,'Active people'],[totals.overdue,'Overdue tasks'],[totals.requests,'Pending requests'],[totals.open_reviews,'Open reviews']].map(([n,t])=><div key={t}><dt>{t}</dt><dd>{num(n)}</dd></div>)}</dl>
 <div className="st-analytics">
 <section className="st-plot">
 <header><h2>Six-month trend</h2>
 <select aria-label="Trend metric" value={key} onChange={e=>metric(e.target.value)}>{Object.entries(measures).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></header>
 <div className="st-value" aria-live="polite"><strong>{num(current[key])}</strong><span>{month(current.period,'long')}{diff!==null&&' · '+(diff>0?'+':'')+num(diff)+' vs '+month(previous.period)}</span></div>
 <div className="st-bars">{data.trend.map((t,i)=><button key={t.period} aria-pressed={index===i} onClick={()=>select(i)} title={month(t.period)+' · '+num(t[key])}>
 <b>{num(t[key])}</b><i key={key+period+dept} style={{height:Math.max(2,t[key]/max*82)+'%'}}/><span>{month(t.period)}</span></button>)}</div>
 <p>Select a month to compare with the previous month. Counts use today’s active roster. Tasks are grouped by creation month and current completion status.</p>
 </section>
 <aside><h2>Department mix</h2>
 {data.departments.length?data.departments.map(d=><button key={d.dept} aria-pressed={dept===d.dept} onClick={()=>filter(dept===d.dept?'':d.dept)}><span>{d.dept}</span><b>{d.members}</b>
 <i style={{width:(100*d.members/data.departments.reduce((n,v)=>n+v.members,0))+'%'}}/></button>):<p>No active people in scope.</p>}
 <h3>{month(current.period)} task completion</h3>
 <p>{current.assigned?Math.round(current.completed/current.assigned*100)+'% · '+current.completed+' of '+current.assigned:'No tasks assigned this month.'}</p>
 {data.pay&&<><h3>Net payroll · {period}</h3>{data.pay.length?data.pay.map(p=><p key={p.currency}>{Number(p.net).toLocaleString(undefined,{currency:p.currency,style:'currency'})} · {p.issued} issued</p>):<p>No issued payslips in this selection.</p>}</>}
 </aside></div>
 <details className="st-data"><summary>View data and definitions</summary>
 <p>The four counts above are current. Monthly hours include completed shifts only. Leave counts approved weekdays. New starters use the joining date or account creation date. Department mix shows the full current roster within your role.</p>
 <div tabIndex={0}><table><caption>Monthly totals</caption><thead><tr><th>Month</th>{Object.values(measures).map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{data.trend.map(t=><tr key={t.period}><th>{t.period}</th>{Object.keys(measures).map(k=><td key={k}>{num(t[k])}</td>)}</tr>)}</tbody></table></div></details>
 </>}
 </>
}

function Branding({initial}){
 const [draft,set]=useState(initial),[saved,commit]=useState(initial),[busy,wait]=useState(false),[message,say]=useState('')
 function update(fields){say('');set(d=>({...d,...fields}))}
 async function logo(file){
  if(!file)return
  if(file.size>2097152||!['image/jpeg','image/png','image/webp'].includes(file.type))return say('Choose a PNG, JPG or WebP up to 2 MB.')
  wait(true)
  try{
   const img=await createImageBitmap(file)
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=92
   const factor=92/Math.max(img.width,img.height),w=img.width*factor,h=img.height*factor
   canvas.getContext('2d').drawImage(img,(92-w)/2,(92-h)/2,w,h)
   img.close()
   update({logo:canvas.toDataURL('image/png')})
  }catch{say('Unable to read this image. Try another file.')}finally{wait(false)}
 }
 function faq(i,field,value){
  update({answers:draft.answers.map((v,n)=>i===n?{...v,[field]:value}:v)})
 }
 async function save(e){
  e.preventDefault();wait(true);say('')
  try{
   const result=await api(base+'brand',{method:'PUT',body:draft})
   commit(result);set(result);window.dispatchEvent(new CustomEvent('company-brand',{detail:result}))
   say('Saved for everyone in your workspace.')
  }catch(e){say(e.message)}finally{wait(false)}
 }
 return <form onSubmit={save}>
 <header><h1>Brand & FAQs</h1><button type="button" disabled={busy} onClick={()=>{set(saved);say('Changes discarded.')}}>Discard</button>
 <button className="st-solid" disabled={busy}>{busy?'Working…':'Save changes'}</button></header>
 <p role="status">{message}</p>
 <fieldset className="st-brand" disabled={busy}>
 <section>
 <h2>Workspace identity</h2>
 <label>Company name<input required maxLength={80} value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
 <label>Dashboard welcome line<input placeholder="A short message for your team" maxLength={120} value={draft.tagline} onChange={e=>update({tagline:e.target.value})}/></label>
 <label>Company logo · PNG, JPG or WebP up to 2 MB<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{logo(e.target.files[0]);e.target.value=''}}/></label>
 {draft.logo&&<button type="button" onClick={()=>update({logo:''})}>Reset logo</button>}
 <h3>Accent color</h3>
 <div className="st-colors">{Object.entries(colors).map(([color,value])=><button key={color} type="button" aria-pressed={draft.palette===color} onClick={()=>update({palette:color})}><i style={{background:value}}>{draft.palette===color&&<Check/>}</i>{color}</button>)}</div>
 <h2>Company FAQs</h2><p>Publish answers for everyone in this workspace. Ask Dayflow uses these answers for matching questions.</p>
 {draft.answers.map((a,i)=><div className="st-faq" key={i}>
 <label>Question {i+1}<input required maxLength={140} value={a.question} onChange={e=>faq(i,'question',e.target.value)}/></label>
 <label>Answer<textarea rows={3} required maxLength={650} value={a.answer} onChange={e=>faq(i,'answer',e.target.value)}/></label>
 <button type="button" onClick={()=>update({answers:draft.answers.filter((_,n)=>n!==i)})}><Trash2/>Remove</button></div>)}
 <button type="button" disabled={draft.answers.length>=12} onClick={()=>update({answers:[...draft.answers,{question:'',answer:''}]})}><Plus/>Add FAQ</button>
 </section>
 <aside><h3>Live preview</h3>
 <div className="st-preview" style={{'--sample':colors[draft.palette]}}><div><img src={draft.logo||'/day.svg'} width="44" alt=""/><b>{draft.name||'Your company'}</b></div><h2>Welcome back</h2><p>{draft.tagline||'Your team and your day at a glance.'}</p><span>Open dashboard</span></div>
 <p>Changes apply to signed-in navigation and dashboard branding. The public sign-in screen stays shared across companies.</p>
 <button className="st-solid" disabled={busy}>Save changes</button>
 <p role="status">{message}</p></aside>
 </fieldset></form>
}
function CompanyPage({page}){
 const [data,error,retry]=useResource('brand')
 if(!data)return <Loading error={error} retry={retry}/>
 return page==='branding'?<Branding initial={data}/>:<Assistant brand={data}/>
}
export default function Studio({page}){
 return <div className="studio">{page==='insights'?<Insights/>:<CompanyPage page={page}/>}</div>
}
