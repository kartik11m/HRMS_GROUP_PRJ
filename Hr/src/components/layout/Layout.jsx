import Copilot from '../../pages/Copilot'
import {cloneElement,useEffect,useState} from 'react'
import {api} from '../../services/api'
import './studio.css'
import { useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Valley from '../../pages/Valley'
import './workspace.css'
import './shell.css'

const banners={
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
 const banner=banners[section]
 return <div className="workspace" data-brand={brand?.palette}>
  <a href="#dayflow-content" className="st-skip">Skip to content</a>
  <Sidebar company={brand}/>
  <main id="dayflow-content" tabIndex={-1} className={'workbody '+section} key={pathname}>
   {banner&&<div className="panorama"><Valley/><div><h1>{banner[0]}</h1><p>{banner[1]}</p></div></div>}
   {section==='assistant'&&<Copilot initial="task" compact/>}
   {section==='meetings'&&<Copilot initial="notes" compact/>}
   {section==='dashboard'?cloneElement(children,{tagline:brand?.tagline}):children}
  </main>
 </div>
}

