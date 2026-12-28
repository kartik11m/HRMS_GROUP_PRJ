import {useEffect,useState} from 'react'
import {api} from '../../services/api'
import './studio.css'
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
 const [brand,setBrand]=useState(null)
 useEffect(()=>{
  const c=new AbortController()
  api('workspace/studio/brand',{signal:c.signal}).then(v=>{if(!c.signal.aborted)setBrand(v)}).catch(()=>{})
  function update(e){c.abort();setBrand(e.detail)}
  window.addEventListener('company-brand',update)
  return ()=>{c.abort();window.removeEventListener('company-brand',update)}
 },[])
 const {pathname}=useLocation()
 const section=pathname.split('/')[1]
 const me=JSON.parse(localStorage.user)
 const banner=section==='dashboard'?['Welcome, '+me.fullname.split(' ')[0],me.role+' workspace · '+new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})]:banners[section]
 return <div className="workspace" data-brand={brand?.palette}>
  <a href="#dayflow-content" className="st-skip">Skip to content</a>
  <Sidebar company={brand}/>
  <main id="dayflow-content" tabIndex={-1} className={'workbody '+section} key={pathname}>
   {banner&&<div className="panorama"><Valley/><div><h1>{banner[0]}</h1><p>{banner[1]}</p>{section==='dashboard'&&brand?.tagline&&<p className="brand-line">{brand.tagline}</p>}</div></div>}
   {children}
  </main>
 </div>
}

