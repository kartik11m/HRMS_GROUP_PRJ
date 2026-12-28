import {Socket,isIPv4} from 'node:net'
import {lookup} from 'node:dns/promises'

export async function resolveDatabase(host){
 try{return await lookup(host)}
 catch(error){
  if(process.env.NEON_DNS_FALLBACK!=='google'||!host.endsWith('.neon.tech')||!['ENOTFOUND','EAI_AGAIN','EREFUSED'].includes(error.code))throw error
  const endpoint=new URL('https://dns.google/resolve')
  endpoint.searchParams.set('name',host)
  endpoint.searchParams.set('type','A')
  const response=await fetch(endpoint,{signal:AbortSignal.timeout(4000),redirect:'error'})
  if(!response.ok)throw error
  const {Answer,Status}=await response.json()
  const records=Answer?.filter(r=>r.type===1&&isIPv4(r.data))
  if(Status!==0||!records?.length)throw error
  return {family:4,address:records[Math.floor(Math.random()*records.length)].data}
 }
}

export class NeonSocket extends Socket {
 connect(port,host){
  return super.connect({port,host,autoSelectFamily:false,lookup(name,options,done){
   resolveDatabase(name).then(r=>done(null,r.address,r.family),done)
  }})
 }
}
