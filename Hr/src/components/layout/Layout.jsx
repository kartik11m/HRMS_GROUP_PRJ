import { useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Valley from '../../pages/Valley'
import './workspace.css'

const banners={
 dashboard:['Dashboard','Your team and your day at a glance.'],
 recruitment:['Recruitment','Follow each candidate from application to offer.'],
 recognition:['Recognition','Celebrate the people behind the work.']
}
export default function Layout({children}){
 const {pathname}=useLocation()
 const section=pathname.split('/')[1]
 const me=JSON.parse(localStorage.user)
 const banner=section==='dashboard'?['Welcome, '+me.fullname.split(' ')[0],me.role+' workspace · '+new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})]:banners[section]
 return <div className="workspace">
  <Sidebar/>
  <main className={'workbody '+section} key={pathname}>
   {banner&&<div className="panorama"><Valley/><div><h1>{banner[0]}</h1><p>{banner[1]}</p></div></div>}
   {children}
  </main>
 </div>
}

