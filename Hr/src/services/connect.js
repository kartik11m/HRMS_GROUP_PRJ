import {useEffect,useState} from 'react'
import {io} from 'socket.io-client'
import {api,apiBase} from './api'
const path='workspace/connect'
export const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
export const notify=()=>window.dispatchEvent(new Event('dayflow-updates'))
export async function send(action,body={}){
 const value=await api(path,{method:'POST',body:{...body,action}})
 notify()
 return value
}
export function useLive(endpoint){
 const [data,set]=useState(null),[error,fail]=useState('')
 useEffect(()=>{
  let timer,c
  function fetch(){
   c?.abort()
   c=new AbortController()
   const signal=c.signal
   api(path+'/'+endpoint,{signal}).then(v=>{if(!signal.aborted){set(v);fail('')}}).catch(e=>{if(!signal.aborted)fail(e.message)})
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(fetch,100)}
  window.addEventListener('dayflow-updates',schedule)
  fetch()
  return ()=>{clearTimeout(timer);c?.abort();window.removeEventListener('dayflow-updates',schedule)}
 },[endpoint])
 return [data,error]
}
export function useBadge(){
 const [badge]=useLive('badge')
 const [toast,pop]=useState('')
 useEffect(()=>{
  const token=localStorage.token
  const socket=io(apiBase,{auth:{token},forceNew:true})
  socket.on('inbox:refresh',notify)
  socket.on('connect',notify)
  const key='dayflow-zone-'+JSON.parse(localStorage.user).id
  if(sessionStorage[key]!==zone())send('preferences',{zone:zone()}).then(()=>sessionStorage[key]=zone()).catch(()=>{})
  const timer=setInterval(()=>{if(!document.hidden)notify()},60000)
  window.addEventListener('focus',notify)
  return ()=>{clearInterval(timer);socket.disconnect();window.removeEventListener('focus',notify)}
 },[])
 useEffect(()=>{
  if(!badge)return
  const key='dayflow-latest-'+JSON.parse(localStorage.user).email
  if(!badge.muted&&sessionStorage[key]&&badge.latest>Number(sessionStorage[key]))pop(badge.title)
  if(!badge.count||badge.muted)pop('')
  sessionStorage[key]=String(Math.max(badge.latest||0,Number(sessionStorage[key])||0))
 },[badge])
 useEffect(()=>{if(toast){const t=setTimeout(()=>pop(''),5000);return()=>clearTimeout(t)}},[toast])
 return {badge,toast,dismiss:()=>pop('')}
}
