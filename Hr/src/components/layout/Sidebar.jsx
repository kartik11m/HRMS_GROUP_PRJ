import {Sprout,HeartPulse} from 'lucide-react'
import {Layers,ShieldCheck} from 'lucide-react'
import {Sparkles,ChartNoAxesCombined,Palette} from 'lucide-react'
import {useBadge} from '../../services/connect'
import {Bell,MessagesSquare} from 'lucide-react'
import './connect.css'
import {api} from '../../services/api'
import {Moon,Sun} from 'lucide-react'
import { createElement, useEffect, useState, useRef } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { Video, CalendarDays, LayoutGrid, MessageSquare, Users, Newspaper, Award, BriefcaseBusiness, CircleCheck, User, Settings, LogOut, Menu, X, Search, Sunrise, Gift } from 'lucide-react'
import { logout } from '../../services/auth.service'
import { getTasks } from '../../services/taskService'

export default function Sidebar({company}){
 const {badge,toast,dismiss}=useBadge()
 const [user,update]=useState(()=>JSON.parse(localStorage.getItem('user')||'{}'))
 const [count,setCount]=useState(0)
 const [query,search]=useState('')
 const [dark,theme]=useState(()=>localStorage.theme==='dark')
 const [results,found]=useState([])
 useEffect(()=>{
  const c=new AbortController()
  if(!query.trim())return
  const timer=setTimeout(()=>api('workspace/people/search?q='+encodeURIComponent(query),{signal:c.signal}).then(values=>{if(!c.signal.aborted)found(values)}).catch(()=>{}),220)
  return ()=>{clearTimeout(timer);c.abort()}
 },[query])
 function toggle(){
  document.documentElement.classList.toggle('dark',!dark)
  localStorage.theme=dark?'light':'dark'
  theme(!dark)
 }
 const drawer=useRef(null)
 const {pathname}=useLocation()
 useEffect(()=>{
  const active=document.querySelector('.rail a.active')
  if(active&&active.offsetWidth)active.scrollIntoView({block:'nearest'})
 },[pathname])
 function changeQuery(value){search(value);found([])}
 const groups=[
  ['My day',[
   ['Dashboard','dashboard',LayoutGrid],['Daily planner','home',Sunrise],['Inbox','inbox',Bell],
   ['Assigned tasks',user.role==='Admin'?'admin/tasks':'profile/tasks',CircleCheck],['Ask Dayflow','assistant',Sparkles],['Growth','growth',Sprout],['Wellbeing','wellbeing',HeartPulse]
  ]],
  ['Team',[
   ['Team feed','feed',Newspaper],['Chat','chat',MessageSquare],['Groups','groups',MessagesSquare],
   ['Meetings','meetings',Video],['Events','event',CalendarDays],['Employees','employees',Users],['Recognition','recognition',Award],['Rewards','redemption',Gift]
  ]],
  ['Workplace',[
   ['HR center','hr',BriefcaseBusiness],['Documents','profile/files',Newspaper],['Recruitment','recruitment',BriefcaseBusiness],
   ...(user.role==='Employee'?[]:[['Workforce insights','insights',ChartNoAxesCombined]])
  ]],
  ['Account',[
   ['Profile','profile',User],['Settings','settings',Settings],[user.role==='Admin'?'Employee exits':'My exit','exits',BriefcaseBusiness],
   ...(user.role==='Admin'?[['Automations','automations',Layers],['Access','access',Users],['Brand & FAQs','branding',Palette],['Subscription','subscription',Layers]]:[]),
   ...(user.platformEligible?[['Platform','platform',ShieldCheck]]:[])
  ]]
 ]
 const links=groups.flatMap(([,items])=>items)
 const match=([label])=>(label==='HR center'?'hr center attendance leave payroll payslip performance reviews':label.toLowerCase()).includes(query.trim().toLowerCase())
 useEffect(()=>{
  function sync(){update(JSON.parse(localStorage.getItem('user')||'{}'))}
  async function load(){
   try{const {data}=await getTasks(); setCount(data.filter(t=>t.status!=='completed').length)}
   catch{setCount(0)}
  }
  function keys(e){
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault()
    if(!drawer.current.open)drawer.current.showModal()
    drawer.current.querySelector('input').focus()
   }
  }
  load()
  window.addEventListener('tasks-updated',load)
  window.addEventListener('user-updated',sync)
  window.addEventListener('keydown',keys)
  return ()=>{
   window.removeEventListener('tasks-updated',load)
   window.removeEventListener('user-updated',sync)
   window.removeEventListener('keydown',keys)
  }
 },[])
 const brand=<Link to="/dashboard" className="wordmark studio-mark" title={company?.name}><img width="34" alt="" src={company?.logo||'/day.svg'}/><span>{company?.name||'Dayflow'}</span></Link>
 function menu(filter=''){
  return <nav aria-label="Workspace">{groups.map(([heading,items])=>{
    const rows=filter?items.filter(match):items
    if(!rows.length)return null
    return <section key={heading}><h3>{heading}</h3>{rows.map(([label,path,Icon])=>
    <NavLink key={path} to={'/'+path} end={path==='profile'&&['/profile/tasks','/profile/files'].includes(pathname)} onClick={()=>drawer.current.close()}>
      {createElement(Icon,{size:18})}{label}{label==='Inbox'&&badge?.count>0&&<small className='dc-badge'>{badge.count}</small>}{label==='Assigned tasks'&&count>0&&<small>{count}</small>}
    </NavLink>)}</section>})}
    <button onClick={toggle}>{dark?<Sun size={18}/>:<Moon size={18}/>}{dark?"Light mode":"Dark mode"}</button>
    <button onClick={logout}><LogOut size={18}/>Sign out</button>
  </nav>
 }
 return <>
  {toast&&<div role="status" className="dc-toast"><Bell size={18}/><Link onClick={dismiss} to="/inbox">{toast}</Link><button aria-label="Dismiss" onClick={dismiss}><X size={16}/></button></div>}
  <aside className="rail">{brand}
    <button className="find" onClick={()=>drawer.current.showModal()}><Search size={16}/>Search Dayflow <kbd>Ctrl K</kbd></button>
    {menu()}
    <Link className="identity" to="/profile"><strong>{user.fullname?.charAt(0)}</strong><span>{user.fullname}<small>{user.job_title||user.role}</small></span></Link>
  </aside>
  <div className="mobile-bar">{brand}<Link className="dc-mobile" aria-label="Inbox" to="/inbox"><Bell size={20}/>{badge?.count>0&&<small>{badge.count}</small>}</Link><button aria-label="Open navigation" onClick={()=>drawer.current.showModal()}><Menu/></button></div>
  <dialog className="jump" aria-label="Find a page or teammate" ref={drawer} onClose={()=>changeQuery('')}>
    <div><input aria-label="Search Dayflow" onKeyDown={e=>{if(e.key==='Enter'&&query.trim()&&!e.nativeEvent.isComposing)drawer.current.querySelector('nav a')?.click()}} autoFocus value={query} placeholder="Search Dayflow" onChange={e=>changeQuery(e.target.value)}/><button aria-label="Close" onClick={()=>drawer.current.close()}><X/></button></div>
    {results.length>0&&<nav>{results.map(r=><Link key={r.kind+r.id} onClick={()=>drawer.current.close()} to={r.kind==='Person'?'/profile/'+r.id:'/dashboard?task='+r.id}>{r.label}<small>{r.kind}</small></Link>)}</nav>}
    {query&&!results.length&&!links.some(match)&&<p>No matches found</p>}
    {menu(query)}
  </dialog>
 </>
}


