import { createElement, useEffect, useState, useRef } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { CalendarDays, LayoutGrid, MessageSquare, Users, Newspaper, Award, BriefcaseBusiness, CircleCheck, User, Settings, LogOut, Menu, X, Search, Sunrise, Gift } from 'lucide-react'
import { logout } from '../../services/auth.service'
import { getTasks } from '../../services/taskService'

export default function Sidebar(){
 const [user,update]=useState(()=>JSON.parse(localStorage.getItem('user')||'{}'))
 const [count,setCount]=useState(0)
 const [query,search]=useState('')
 const drawer=useRef(null)
 const {pathname}=useLocation()
 const links=[
  ['Daily planner','home',Sunrise],['Dashboard','dashboard',LayoutGrid],
  ['Assigned tasks',user.role==='Admin'?'admin/tasks':'profile/tasks',CircleCheck],
  ['Chat','chat',MessageSquare],['Events','event',CalendarDays],['Team feed','feed',Newspaper],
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
 const brand=<Link to="/" className="wordmark"><img width="34" alt="" src="/day.svg"/>Dayflow</Link>
 function menu(filter=''){
  return <nav>{links.filter(([label])=>label.toLowerCase().includes(filter.toLowerCase())).map(([label,path,Icon])=>
    <NavLink key={path} to={'/'+path} end={path==='profile'&&pathname==='/profile/tasks'} onClick={()=>drawer.current.close()}>
      {createElement(Icon,{size:18})}{label}{label==='Assigned tasks'&&count>0&&<small>{count}</small>}
    </NavLink>)}
    <button onClick={logout}><LogOut size={18}/>Sign out</button>
  </nav>
 }
 return <>
  <aside className="rail">{brand}
    <button className="find" onClick={()=>drawer.current.showModal()}><Search size={16}/>Find a page <kbd>Ctrl K</kbd></button>
    {menu()}
    <Link className="identity" to="/profile"><strong>{user.fullname?.charAt(0)}</strong><span>{user.fullname}<small>{user.job_title||user.role}</small></span></Link>
  </aside>
  <div className="mobile-bar">{brand}<button aria-label="Open navigation" onClick={()=>drawer.current.showModal()}><Menu/></button></div>
  <dialog className="jump" ref={drawer} onClose={()=>search('')}>
    <div><input aria-label="Find a page" autoFocus value={query} placeholder="Find a page" onChange={e=>search(e.target.value)}/><button aria-label="Close" onClick={()=>drawer.current.close()}><X/></button></div>
    {menu(query)}
  </dialog>
 </>
}


