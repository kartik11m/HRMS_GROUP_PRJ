import {io} from 'socket.io-client'
import {apiBase} from './api'

// One connection per remote member. Only the newcomer offers.
export function conference(id,tracks,update,exit){
 const socket=io(apiBase,{forceNew:true,auth:{token:localStorage.token},reconnection:false,autoConnect:false})
 const peers=new Map()
 let ice=[],closed=false,joined=false
 function refresh(){if(!closed)update([...peers.values()].map(p=>({...p.member,stream:p.stream,status:p.pc.connectionState})),joined)}
 function stop(){
  closed=true
  socket.disconnect()
  for(const p of peers.values())p.pc.close()
  peers.clear()
 }
 function fail(reason){
  if(closed)return
  stop();exit(reason)
 }
 async function publish(){
  if(!joined||closed)return
  const {mic,cam,screen}=tracks
  socket.emit('call:state',{audio:!!mic,video:!!cam||!!screen,screen:!!screen})
  for(const p of peers.values())await sync(p)
 }
 async function sync(p){
  for(const t of p.pc.getTransceivers()){
   const track=t.receiver.track.kind==='audio'?tracks.mic:tracks.screen||tracks.cam
   await t.sender.replaceTrack(track||null)
  }
 }
 function add(member){
  const pc=new RTCPeerConnection({iceServers:ice})
  const p={pc,member,stream:new MediaStream(),pending:[],queue:Promise.resolve()}
  peers.set(member.id,p)
  pc.onicecandidate=({candidate})=>{if(candidate)socket.emit('call:signal',{to:member.id,candidate})}
  pc.ontrack=e=>{p.stream.addTrack(e.track);refresh()}
  pc.onconnectionstatechange=refresh
  refresh()
  return p
 }
 socket.on('connect',()=>socket.timeout(12000).emit('call:join',id,async(err,room)=>{
  if(closed)return
  if(err||room?.error)return fail(room?.error||'Room timed out. Please rejoin.')
  ice=room.ice;joined=true
  try{
   const offers=room.peers.map(async member=>{
    const p=add(member)
    for(const kind of ['audio','video'])p.pc.addTransceiver(kind,{direction:'sendrecv'})
    await sync(p)
    await p.pc.setLocalDescription(await p.pc.createOffer())
    socket.emit('call:signal',{to:member.id,description:p.pc.localDescription})
   })
   refresh();await publish();await Promise.all(offers)
  }catch{fail('Could not set up the call. Try rejoining.')}
 }))
 socket.on('call:peer',add)
 socket.on('call:state',member=>{const p=peers.get(member.id);if(p){p.member=member;refresh()}})
 socket.on('call:left',key=>{peers.get(key)?.pc.close();peers.delete(key);refresh()})
 socket.on('call:signal',({from,description,candidate})=>{
  const p=peers.get(from)
  if(!p)return
  const {pc}=p
  p.queue=p.queue.then(async()=>{
   if(description){
    await pc.setRemoteDescription(description)
    if(description.type==='offer'){
     for(const t of pc.getTransceivers())t.direction='sendrecv'
     await sync(p)
     await pc.setLocalDescription(await pc.createAnswer())
     socket.emit('call:signal',{to:from,description:pc.localDescription})
    }
    for(const c of p.pending)await pc.addIceCandidate(c)
    p.pending=[]
   }else if(candidate){
    if(pc.remoteDescription)await pc.addIceCandidate(candidate)
    else p.pending.push(candidate)
   }
  }).catch(()=>{if(peers.has(from))fail('Connection interrupted. Please rejoin.')})
 })
 socket.on('call:ended',()=>fail('Meeting ended.'))
 socket.on('disconnect',()=>fail('Disconnected. Check your network and rejoin.'))
 socket.on('connect_error',()=>fail('Cannot connect to the meeting server.'))
 socket.connect()
 return {stop,publish}
}
