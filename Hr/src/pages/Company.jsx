import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, CircleCheck } from 'lucide-react'
import EmployeesStatistics from '../components/Dashboard1/EmployeesStatistics'
import StatsCards from '../components/Dashboard1/StatsCard'
import EmpComposition from '../components/Dashboard1/Emp_Composition'
import MeetingsUI from '../components/Dashboard1/MeetingsUI'

export default function Dashboard(){
 const [stats,setStats]=useState(null)
 const [day,setDay]=useState(null)
 useEffect(()=>{
  const controller=new AbortController()
  const load=async (path,set)=>{
   try{
    const r=await fetch((import.meta.env.VITE_API_BASE||'http://localhost:3000')+'/api/'+path,{
     headers:{Authorization:'Bearer '+localStorage.getItem('token')},signal:controller.signal
    })
    if(!r.ok) throw Error()
    set(await r.json())
   }catch{if(!controller.signal.aborted)set(false)}
  }
  load('dashboard/overview',setStats)
  load('planner',setDay)
  return ()=>controller.abort()
 },[])
 const today=day?.items?.filter(i=>i.date===new Date().toLocaleDateString('sv-SE'))||[]
 const tasks=today.filter(i=>!i.time&&!i.done)
 const events=today.filter(i=>i.time).sort((a,b)=>a.time.localeCompare(b.time))
 return <div className="space-y-6">
  {stats?<StatsCards stats={stats.data}/>:<p>{stats===null?'Loading overview…':'Overview unavailable'}</p>}
  <div className="overview-links">
   <Link to="/home"><CircleCheck/> {day?tasks.length+' tasks remaining today':day===null?'Loading…':'Planner unavailable'}<ArrowUpRight/></Link>
   <Link to="/home"><CalendarDays/> {day?(events.length?events.map(i=>i.time+' '+i.title).join(' · '):'No personal events today'):'Daily schedule'}<ArrowUpRight/></Link>
  </div>
  <EmployeesStatistics/>
  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
   <MeetingsUI/>{stats&&<EmpComposition stats={stats.data}/>}
  </div>
 </div>
}
