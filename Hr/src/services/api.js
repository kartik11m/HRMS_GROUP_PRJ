export const apiBase=import.meta.env.VITE_API_BASE||'http://localhost:3000'
export function authorization(){
 return {Authorization:'Bearer '+localStorage.getItem('token')}
}
export async function api(path,{method='GET',body,signal,blob=false,ticket}={}){
 const file=body instanceof FormData
 const token=localStorage.getItem('token')
 const response=await fetch(apiBase+'/api/'+path,{
  method,signal,headers:{...authorization(),...(ticket?{'X-Platform-Ticket':ticket}:{}),...(!file&&body?{'Content-Type':'application/json'}:{})},
  body:file?body:JSON.stringify(body)
 })
 if(response.status===401&&token===localStorage.getItem('token')&&!path.startsWith('account/')){
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  window.location.replace('/login')
 }
 if(!response.ok){
  const error=await response.json().catch(()=>({}))
  throw Object.assign(Error(error.message||error.error||(response.status===403?'Access denied.':'Request failed. Please try again.')),{status:response.status})
 }
 return blob?response.blob():response.json()
}
