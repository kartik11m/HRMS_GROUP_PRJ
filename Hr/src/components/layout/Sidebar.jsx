import {Layers,ShieldCheck} from 'lucide-react'
import {Sparkles,ChartNoAxesCombined,Palette} from 'lucide-react'
import {useBadge} from '../../services/connect'
import {Bell,MessagesSquare} from 'lucide-react'
import './connect.css'
import {api} from '../../services/api'
import {Moon,Sun} from 'lucide-react'
import { createElement, useEffect, useState, useRef } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { CalendarDays, LayoutGrid, MessageSquare, Users, Newspaper, Award, BriefcaseBusiness, CircleCheck, User, Settings, LogOut, Menu, X, Search, Sunrise, Gift } from 'lucide-react'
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
  found([])
  if(!query.trim())return
  const timer=setTimeout(()=>api('workspace/people/search?q='+encodeURIComponent(query),{signal:c.signal}).then(found).catch(()=>{}),220)
  return ()=>{clearTimeout(timer);c.abort()}
 },[query])
 function toggle(){
  document.documentElement.classList.toggle('dark',!dark)
  localStorage.theme=dark?'light':'dark'
  theme(!dark)
 }
 const drawer=useRef(null)
 const {pathname}=useLocation()
 const links=[
  ['Daily planner','home',Sunrise],['Dashboard','dashboard',LayoutGrid],
  ['Ask Dayflow','assistant',Sparkles],...(user.role==='Employee'?[]:[['Workforce insights','insights',ChartNoAxesCombined]]),
  ...(user.role==='Admin'?[['Brand & FAQs','branding',Palette],['Subscription','subscription',Layers]]:[]),
  ...(user.platformEligible?[['Platform','platform',ShieldCheck]]:[]),
  ['Inbox','inbox',Bell],['HR center','hr',BriefcaseBusiness],['Assigned tasks',user.role==='Admin'?'admin/tasks':'profile/tasks',CircleCheck],
  ['Chat','chat',MessageSquare],['Groups','groups',MessagesSquare],['Events','event',CalendarDays],['Team feed','feed',Newspaper],
  ['Employees','employees',Users],['Recruitment','recruitment',BriefcaseBusiness],
  ['Recognition','recognition',Award],['Rewards','redemption',Gift],
  ...(user.role==='Admin'?[['Access','access',Users]]:[]),['Documents','profile/files',Newspaper],['Profile','profile',User],['Settings','settings',Settings]
 ]
 useEffect(()=>{
  function sync(){update(JSON.parse(localStorage.getItem('user')||'{}'))}
  async function load(){
   try{const {data}=await getTasks(); setCount(data.filter(t=>t.status!=='completed').length)}
   catch{setCount(0)}
  }
  function keys(e){
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault()
    drawer.current.showModal()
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
  return <nav>{links.filter(([label])=>(label==='HR center'?'hr center attendance leave payroll payslip performance reviews':label.toLowerCase()).includes(filter.toLowerCase())).map(([label,path,Icon])=>
    <NavLink key={path} to={'/'+path} end={path==='profile'&&pathname==='/profile/tasks'} onClick={()=>drawer.current.close()}>
      {createElement(Icon,{size:18})}{label}{label==='Inbox'&&badge?.count>0&&<small className='dc-badge'>{badge.count}</small>}{label==='Assigned tasks'&&count>0&&<small>{count}</small>}
    </NavLink>)}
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
  <dialog className="jump" ref={drawer} onClose={()=>search('')}>
    <div><input aria-label="Search Dayflow" autoFocus value={query} placeholder="Search Dayflow" onChange={e=>search(e.target.value)}/><button aria-label="Close" onClick={()=>drawer.current.close()}><X/></button></div>
    {results.length>0&&<nav>{results.map(r=><Link key={r.kind+r.id} onClick={()=>drawer.current.close()} to={r.kind==='Person'?'/profile/'+r.id:'/dashboard?task='+r.id}>{r.label}<small>{r.kind}</small></Link>)}</nav>}
    {query&&!results.length&&!links.some(([label])=>label.toLowerCase().includes(query.toLowerCase()))&&<p>No matches found</p>}
    {menu(query)}
  </dialog>
 </>
}


