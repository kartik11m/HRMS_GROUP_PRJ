import {direct,directAction} from './direct.js'
import {Router} from 'express'
import pool from '../db/db.js'
import {deliver,signal} from './reminders.js'
const router=Router()
const run=fn=>(req,res,next)=>fn(req,res).catch(next)
function check(test,message='Access denied.',status=403){
 if(!test)throw Object.assign(Error(message),{client:status})
}
function clean(value,max){
 check(typeof value==='string'&&value.trim()&&value.length<=max,'Enter 1–'+max+' characters.',400)
 return value.trim()
}
const valid=n=>Number.isSafeInteger(n)&&n>0&&n<=2147483647
router.get('/badge',run(async(req,res)=>{
 const {rows:[data]}=await pool.query(`SELECT count(*)::int AS count,max(id) AS latest,
  (SELECT title FROM inbox_items WHERE owner=$1 AND seen IS NULL AND NOT archived ORDER BY id DESC LIMIT 1) AS title,
  (SELECT muted FROM alert_preferences WHERE owner=$1) AS muted
  FROM inbox_items WHERE owner=$1 AND seen IS NULL AND NOT archived`,[req.user.id])
 res.json(data)
}))
router.get('/inbox',run(async(req,res)=>{
 const id=req.user.id
 const limit=Math.min(Math.max(Number(req.query.limit)||40,1),500)
 const q=String(req.query.q||'').trim().slice(0,120)
 const mode=req.query.mode||'All'
 const [items,notices,reminders]=await Promise.all([
  pool.query(`SELECT id,title,category,link,created,seen,archived FROM inbox_items
   WHERE owner=$1 AND archived=($2='Archived') AND ($2!='Unread' OR seen IS NULL)
   AND ($2 IN ('All','Archived','Unread') OR category=$2)
   AND strpos(lower(title),lower($3))>0 ORDER BY id DESC LIMIT $4`,[id,mode,q,limit]),
  pool.query(`SELECT n.*,u.fullname FROM team_notices n LEFT JOIN users u ON u.id=n.author ORDER BY n.pinned DESC,n.id DESC LIMIT 100`),
  pool.query('SELECT id,title,due FROM personal_reminders WHERE owner=$1 AND NOT sent ORDER BY due',[id])
 ])
 res.json({items:items.rows,notices:notices.rows,reminders:reminders.rows})
}))
router.get('/direct',run(direct))
router.get('/groups',run(async(req,res)=>{
 const id=req.user.id,room=Number(req.query.room)
 const {rows:rooms}=await pool.query(`SELECT r.*,
  (SELECT CASE WHEN removed THEN 'Message removed' ELSE left(body,120) END FROM team_posts WHERE room=r.id ORDER BY id DESC LIMIT 1) AS preview,
  (SELECT count(*)::int FROM inbox_items WHERE owner=$1 AND link='/groups?room='||r.id AND NOT archived AND seen IS NULL) AS unread,
  (SELECT max(created) FROM team_posts WHERE room=r.id) AS latest
  FROM team_rooms r WHERE $1=ANY(members) ORDER BY coalesce((SELECT max(created) FROM team_posts WHERE room=r.id),r.created) DESC`,[id])
 const {rows:people}=await pool.query("SELECT id,fullname FROM users WHERE upper(status)='ACTIVE' ORDER BY fullname")
 const result={room,rooms,people,posts:[]}
 if(valid(room)){
  if(!rooms.some(r=>r.id===room))return res.json(result)
  const limit=Math.min(500,Math.max(60,Number(req.query.limit)||60))
  const {rows}=await pool.query(`SELECT p.*,u.fullname,ref.body AS quoted,
   (SELECT json_agg(json_build_object('owner',owner,'reaction',reaction)) FROM team_reactions WHERE post=p.id) AS reactions
   FROM team_posts p LEFT JOIN users u ON u.id=p.author LEFT JOIN team_posts ref ON ref.id=p.reply AND NOT ref.removed
   WHERE p.room=$1 AND strpos(lower(p.body),lower($2))>0 ORDER BY p.id DESC LIMIT $3`,[room,String(req.query.q||'').trim().slice(0,100),limit])
  result.posts=rows.reverse()
 }
 res.json(result)
}))
router.post('/',run(async(req,res)=>{
 const {id:user,role,fullname}=req.user
 const b=req.body||{},id=b.id,action=b.action
 const db=await pool.connect()
 let recipients=[user],result={ok:true}
 const query=(sql,args)=>db.query(sql,args)
 try{
  await query('BEGIN')
  if(['dmRead','dmPost','dmReact','dmRemove','dmEdit'].includes(action)){
   await directAction({user,b,query,check,valid,clean})
   recipients=[user,b.room]
  }else if(action==='preferences'){
   const zone=clean(b.zone,80)
   check((await query('SELECT FROM pg_timezone_names WHERE name=$1',[zone])).rowCount,'Unrecognized timezone.',400)
   await query(`INSERT INTO alert_preferences(owner,zone,muted) VALUES($1,$2,$3)
    ON CONFLICT(owner) DO UPDATE SET zone=excluded.zone,muted=coalesce($4,alert_preferences.muted)`,[user,zone,b.muted===true,typeof b.muted==='boolean'?b.muted:null])
  }else if(action==='readAll'){
   await query('UPDATE inbox_items SET seen=now() WHERE owner=$1 AND seen IS NULL AND NOT archived',[user])
  }else if(action==='readRoom'){
   check(valid(id))
   await query("UPDATE inbox_items SET seen=now() WHERE owner=$1 AND link=$2 AND seen IS NULL",[user,'/groups?room='+id])
  }else if(['read','unread','archive','restore'].includes(action)){
   check(valid(id))
   const sql={read:'seen=now()',unread:'seen=NULL',archive:'archived=true,seen=now()',restore:'archived=false'}[action]
   check((await query('UPDATE inbox_items SET '+sql+' WHERE owner=$1 AND id=$2',[user,id])).rowCount)
  }else if(action==='remind'){
   const due=new Date(b.due)
   check(due>new Date()&&+due-Date.now()<367*86400000,'Select a future time within one year.',400)
   await query('INSERT INTO personal_reminders(owner,title,due) VALUES($1,$2,$3)',[user,clean(b.title,180),due])
  }else if(action==='cancel'){
   check((await query('DELETE FROM personal_reminders WHERE owner=$1 AND id=$2 AND NOT sent',[user,id])).rowCount)
  }else if(['announce','pin','withdraw'].includes(action)){
   check(role==='Admin')
   recipients=undefined
   if(action==='announce'){
    const title=clean(b.title,120)
    const {rows:[notice]}=await query('INSERT INTO team_notices(author,title,body,pinned) VALUES($1,$2,$3,$4) RETURNING id',[user,title,clean(b.body,4000),b.pinned===true])
    await query(`INSERT INTO inbox_items(owner,category,title,link) SELECT id,'Company',$1,$2 FROM users WHERE upper(status)='ACTIVE'`,[title,'/inbox?notice='+notice.id])
   }else{
    check(valid(id))
    if(action==='pin')await query('UPDATE team_notices SET pinned=NOT pinned WHERE id=$1',[id])
    else{
     await query('DELETE FROM team_notices WHERE id=$1',[id])
     await query('DELETE FROM inbox_items WHERE link=$1',['/inbox?notice='+id])
    }
   }
  }else if(action==='create'){
   check(Array.isArray(b.members)&&b.members.every(valid))
   const members=[...new Set([user,...b.members])]
   check(members.length>=2&&members.length<=100,'Select 1–99 teammates.',400)
   check((await query("SELECT FROM users WHERE id=ANY($1::int[]) AND upper(status)='ACTIVE'",[members])).rowCount===members.length)
   const name=clean(b.name,60)
   const {rows:[room]}=await query('INSERT INTO team_rooms(name,creator,members) VALUES($1,$2,$3) RETURNING id',[name,user,members])
   result.room=room.id
   recipients=members
   await query(`INSERT INTO inbox_items(owner,category,title,link) SELECT id,'Chat',$1,$2 FROM users WHERE id=ANY($3) AND id!=$4`,['Added to '+name,'/groups?room='+room.id,members,user])
  }else if(['post','edit','remove','react','leave','manage'].includes(action)){
   check(valid(b.room))
   const {rows:[room]}=await query('SELECT * FROM team_rooms WHERE id=$1 AND $2=ANY(members) FOR UPDATE',[b.room,user])
   check(room)
   recipients=room.members
   if(action==='manage'){
    check(room.creator===user||!room.members.includes(room.creator)&&room.members[0]===user)
    check(Array.isArray(b.members)&&b.members.every(valid))
    const members=[...new Set([user,...b.members])]
    check(members.length>=2&&members.length<=100,'Choose 1–99 teammates.',400)
    const name=clean(b.name,60)
    check((await query("SELECT FROM users WHERE id=ANY($1::int[]) AND upper(status)='ACTIVE'",[members])).rowCount===members.length)
    const added=members.filter(n=>!room.members.includes(n))
    const removed=room.members.filter(n=>!members.includes(n))
    recipients=[...room.members,...added]
    await query('UPDATE team_rooms SET name=$1,members=$2,creator=$3 WHERE id=$4',[name,members,user,room.id])
    await query('DELETE FROM inbox_items WHERE owner=ANY($1::int[]) AND link=$2',[removed,'/groups?room='+room.id])
    await query("INSERT INTO inbox_items(owner,category,title,link) SELECT id,'Chat',$1,$2 FROM users WHERE id=ANY($3::int[])",['Added to '+name,'/groups?room='+room.id,added])
   }else if(action==='leave'){
    await query('UPDATE team_rooms SET creator=CASE WHEN creator=$1 THEN (array_remove(members,$1))[1] ELSE creator END,members=array_remove(members,$1) WHERE id=$2',[user,room.id])
    await query('DELETE FROM inbox_items WHERE owner=$1 AND link=$2',[user,'/groups?room='+room.id])
   }else if(action==='post'){
    if(b.reply!=null)check(valid(b.reply)&&(await query('SELECT FROM team_posts WHERE id=$1 AND room=$2 AND NOT removed',[b.reply,b.room])).rowCount)
    await query('INSERT INTO team_posts(author,room,body,reply) VALUES($1,$2,$3,$4)',[user,b.room,clean(b.body,4000),b.reply||null])
    await query(`INSERT INTO inbox_items(owner,category,title,link) SELECT id,'Chat',$1,$2 FROM users WHERE id=ANY($3) AND id!=$4 AND upper(status)='ACTIVE'`,[fullname+' in '+room.name,'/groups?room='+room.id,room.members,user])
   }else{
    check(valid(id))
    const {rows:[post]}=await query('SELECT author FROM team_posts WHERE id=$1 AND room=$2 AND NOT removed',[id,b.room])
    check(post)
    if(action==='react'){
     check(['Thanks','Agree','Love'].includes(b.reaction))
     const old=await query('DELETE FROM team_reactions WHERE post=$1 AND owner=$2 RETURNING reaction',[id,user])
     if(old.rows[0]?.reaction!==b.reaction)await query('INSERT INTO team_reactions(post,owner,reaction) VALUES($1,$2,$3)',[id,user,b.reaction])
    }else{
     check(post.author===user)
     await query('UPDATE team_posts SET body=$2,removed=$3,edited=now() WHERE id=$1',[id,action==='remove'?'':clean(b.body,4000),action==='remove'])
    }
   }
  }else check(false,'Unknown action.',400)
  await query('COMMIT')
 }catch(e){
  await query('ROLLBACK')
  if(e.client)return res.status(e.client).json({message:e.message})
  throw e
 }finally{db.release()}
 signal(recipients)
 if(action==='preferences')await deliver().catch(e=>console.error('Reminder check failed',e.code))
 res.json(result)
}))
export default router
