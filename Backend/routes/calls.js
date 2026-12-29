import {Router} from 'express'
import {createHmac} from 'node:crypto'
import pool from '../db/db.js'
import {tenant,scoped} from '../db/tenant.js'
import {signal} from './reminders.js'

const router=Router()
const run=fn=>(req,res,next)=>fn(req,res).catch(next)
const valid=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
const roomKey=(org,id)=>org+':video:'+id
const rooms=new Map()
function iceServers(user){
 const list=[{urls:process.env.STUN_URL||'stun:stun.l.google.com:19302'}]
 const {TURN_URL,TURN_SECRET}=process.env
 if(TURN_URL&&TURN_SECRET){
  const username=Math.floor(Date.now()/1000)+14400+':'+user
  list.push({urls:TURN_URL.split(',').map(s=>s.trim()),username,credential:createHmac('sha1',TURN_SECRET).update(username).digest('base64')})
 }
 return list
}
router.get('/',run(async(req,res)=>{
 const {rows}=await pool.query(`SELECT c.*,u.fullname organizer,
  ARRAY(SELECT fullname FROM users WHERE id=ANY(c.participants) ORDER BY fullname) names
  FROM video_calls c JOIN users u ON u.id=c.host
  WHERE $1=ANY(c.participants) AND c.ended IS NULL AND ends>now() ORDER BY starts`,[req.user.id])
 res.json(rows)
}))
router.post('/',run(async(req,res)=>{
 const {title,people,start,duration}=req.body||{},host=req.user.id
 const begins=start?new Date(start):new Date()
 if(typeof title!=='string'||!title.trim()||title.length>100||!Array.isArray(people)||!people.every(n=>Number.isSafeInteger(n)&&n>0&&n<2147483648)||
 !Number.isFinite(+begins)||+begins<Date.now()-60000||![15,30,45,60,90,120].includes(duration))return res.status(400).json({message:'Check the meeting title, people, start and duration.'})
 const ids=[...new Set([host,...people])]
 if(ids.length<2||ids.length>6)return res.status(400).json({message:'Choose one to five teammates.'})
 const {rows:[call]}=await pool.query(`WITH invited AS (
 SELECT id FROM users WHERE id=ANY($1::int[]) AND upper(status) NOT IN ('INACTIVE','RESIGNED')
 ), added AS (
 INSERT INTO video_calls(host,participants,title,starts,ends)
 SELECT $2,$1,$3,$4,$5 WHERE (SELECT count(*) FROM invited)=cardinality($1) RETURNING *
 ), alerts AS (
 INSERT INTO inbox_items(owner,category,title,link)
 SELECT i.id,'Meetings',$6||a.title,'/meetings?join='||a.id FROM invited i CROSS JOIN added a WHERE i.id!=$2
 ) SELECT * FROM added`,[ids,host,title.trim(),begins,new Date(+begins+duration*60000),req.user.fullname+(start?' invited you to ':' is calling · ')])
 if(!call)return res.status(400).json({message:'Choose active teammates from this company.'})
 signal(ids)
 res.status(201).json(call)
}))
router.delete('/:id',run(async(req,res)=>{
 if(!valid(req.params.id))return res.sendStatus(400)
 const {rows:[call]}=await pool.query(`WITH stopped AS (
 UPDATE video_calls SET ended=now() WHERE id=$1 AND host=$2 AND ended IS NULL RETURNING *
 ), alerts AS (
 INSERT INTO inbox_items(owner,category,title,link)
 SELECT u.id,'Meetings','Meeting cancelled · '||s.title,'/meetings' FROM stopped s JOIN users u ON u.id=ANY(s.participants)
 WHERE s.starts>now() AND u.id!=$2
 ) SELECT * FROM stopped`,[req.params.id,req.user.id])
 if(!call)return res.status(403).json({message:'Only the organizer can end this meeting.'})
 const group=rooms.get(roomKey(tenant(),call.id))
 if(group)for(const peer of [...group.values()])peer.end()
 signal(call.participants)
 res.json({ok:true})
}))

export function attachCalls(socket){
 const {org,userId}=socket.data
 let current,joining=false
 function leave(){
  if(!current)return
  const {key,group,timer}=current
  clearTimeout(timer)
  group.delete(socket.id)
  for(const p of group.values())p.socket.emit('call:left',socket.id)
  if(!group.size)rooms.delete(key)
  current=null
 }
 function end(){leave();socket.emit('call:ended')}
 socket.on('disconnect',leave)
 socket.on('call:leave',leave)
 socket.on('call:join',async(id,ack)=>{
  if(typeof ack!=='function'||joining||current||!valid(id))return
  joining=true
  try{
   const {rows:[call]}=await scoped(org,()=>pool.query(`SELECT u.fullname,c.ends FROM video_calls c JOIN users u ON u.id=$2
    WHERE c.id=$1 AND $2=ANY(c.participants) AND c.ended IS NULL AND c.starts<=now()+interval '10 minutes'
    AND c.ends>now() AND upper(u.status) NOT IN ('INACTIVE','RESIGNED')`,[id,userId]))
   if(!socket.connected)return
   if(!call)return ack({error:'Meeting unavailable. Check the invitation and start time.'})
   const key=roomKey(org,id),group=rooms.get(key)||new Map()
   for(const peer of group.values())if(peer.userId===userId)return ack({error:'You already joined on another tab or device.'})
   const member={id:socket.id,name:call.fullname,audio:false,video:false,screen:false}
   current={group,key,member,timer:setTimeout(end,Math.max(0,+new Date(call.ends)-Date.now()))}
   ack({peers:[...group.values()].map(p=>p.member),ice:iceServers(userId)})
   for(const peer of group.values())peer.socket.emit('call:peer',member)
   group.set(socket.id,{member,userId,socket,end})
   rooms.set(key,group)
  }catch{ack({error:'Unable to join this meeting.'})}
  finally{joining=false}
 })
 socket.on('call:state',v=>{
  if(!current)return
  Object.assign(current.member,{audio:!!v?.audio,video:!!v?.video,screen:!!v?.screen})
  for(const p of current.group.values())if(p.socket!==socket)p.socket.emit('call:state',current.member)
 })
 socket.on('call:signal',v=>{
  const target=current?.group.get(v?.to)
  if(!target||target.socket===socket)return
  const {description,candidate}=v
  if(JSON.stringify(v).length>65536)return
  target.socket.emit('call:signal',{from:socket.id,description,candidate})
 })
}
export default router
