import {useCallback,useEffect,useRef,useState} from 'react'
import {api} from './api'
export function useMeetings(){
 const [calls,set]=useState(null),[error,warn]=useState(''),seq=useRef(0)
 const load=useCallback(async()=>{
  const n=++seq.current
  try{
   const data=await api('workspace/calls')
   if(n===seq.current){set(data);warn('')}
  }catch(e){if(n===seq.current)warn(e.message)}
 },[])
 useEffect(()=>{
  function refresh(){if(!document.hidden)load()}
  const initial=setTimeout(load,0)
  window.addEventListener('dayflow-updates',refresh)
  window.addEventListener('focus',refresh)
  const timer=setInterval(refresh,60000)
  return ()=>{clearTimeout(initial);clearInterval(timer);window.removeEventListener('dayflow-updates',refresh);window.removeEventListener('focus',refresh)}
 },[load])
 return [calls,error,load]
}
