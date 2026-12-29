import pool from '../db/db.js'

export async function direct(req,res){
 const user=req.user.id,peer=Number(req.query.room),limit=Math.min(500,Math.max(60,parseInt(req.query.limit,10)||60))
 const {rows:rooms}=await pool.query(`
 WITH mine AS (
  SELECT id,message,created_at,receiver_id,status,is_deleted,
   CASE WHEN sender_id=$1 THEN receiver_id ELSE sender_id END peer
  FROM messages WHERE sender_id=$1 OR receiver_id=$1
 ), recent AS (
  SELECT DISTINCT ON (peer) peer,created_at latest,CASE WHEN is_deleted THEN 'Message removed' ELSE left(message,120) END preview,
   count(*) FILTER (WHERE receiver_id=$1 AND NOT is_deleted AND status!='read') OVER(PARTITION BY peer)::int unread
  FROM mine ORDER BY peer,id DESC
 )
 SELECT u.id,u.fullname AS name,u.department,coalesce(nullif(u.job_title,''),u.role) AS title,
 upper(u.status) IN ('INACTIVE','RESIGNED') AS disabled,
 u.last_activity>now()-interval '3 minutes' AS online,r.latest,r.preview,r.unread
 FROM users u LEFT JOIN recent r ON r.peer=u.id WHERE u.id!=$1 AND
 (r.peer IS NOT NULL OR upper(u.status) NOT IN ('INACTIVE','RESIGNED'))
 ORDER BY r.latest DESC NULLS LAST,u.fullname`,[user])
 let posts=[]
 if(rooms.some(r=>r.id===peer)){
  const {rows}=await pool.query(`
   SELECT m.id,m.sender_id author,m.message body,m.status,m.created_at created,m.is_deleted removed,
    m.is_edited edited,u.fullname,q.message quoted,
    (SELECT json_agg(json_build_object('owner',key::int,'reaction',value)) FROM jsonb_each_text(m.reactions)) reactions
   FROM messages m JOIN users u ON u.id=m.sender_id
   LEFT JOIN messages q ON q.id=m.reply_to AND NOT q.is_deleted
    AND ((q.sender_id=$1 AND q.receiver_id=$2) OR (q.sender_id=$2 AND q.receiver_id=$1))
   WHERE ((m.sender_id=$1 AND m.receiver_id=$2) OR (m.sender_id=$2 AND m.receiver_id=$1))
    AND strpos(lower(m.message),lower($3))>0 ORDER BY m.id DESC LIMIT $4`,
   [user,peer,String(req.query.q||'').trim().slice(0,100),limit])
  posts=rows.reverse()
 }
 res.json({rooms,posts,room:peer})
}

export async function directAction({user,b,query,check,valid,clean}){
 const {room,id,action}=b
 check(valid(room)&&room!==user)
 if(action==='dmRead'){
  check(valid(id))
  await query("UPDATE messages SET status='read' WHERE receiver_id=$1 AND sender_id=$2 AND id<=$3 AND status!='read'",[user,room,id])
  return
 }
 if(action==='dmPost'){
  check((await query("SELECT id FROM users WHERE id=$1 AND upper(status) NOT IN ('INACTIVE','RESIGNED')",[room])).rowCount,'This teammate is unavailable.',409)
  if(b.reply!=null)check(valid(b.reply)&&(await query(`SELECT id FROM messages WHERE id=$1 AND NOT is_deleted AND
   ((sender_id=$2 AND receiver_id=$3) OR (sender_id=$3 AND receiver_id=$2))`,[b.reply,user,room])).rowCount)
  await query('INSERT INTO messages(sender_id,receiver_id,message,reply_to) VALUES($1,$2,$3,$4)',[user,room,clean(b.body,4000),b.reply||null])
  return
 }
 check(valid(id))
 if(action==='dmReact'){
  check(['Thanks','Agree','Love'].includes(b.reaction))
  const result=await query(`UPDATE messages SET reactions=CASE WHEN reactions->>$4=$5 THEN reactions-$4::text
   ELSE reactions||jsonb_build_object($4::text,$5::text) END WHERE id=$1 AND NOT is_deleted
   AND ((sender_id=$2 AND receiver_id=$3) OR (sender_id=$3 AND receiver_id=$2))`,[id,user,room,String(user),b.reaction])
  check(result.rowCount)
 }else{
  const remove=action==='dmRemove'
  check(remove||action==='dmEdit')
  const result=await query('UPDATE messages SET message=$1,is_deleted=$2,is_edited=true WHERE id=$3 AND sender_id=$4 AND receiver_id=$5 AND NOT is_deleted',
   [remove?'':clean(b.body,4000),remove,id,user,room])
  check(result.rowCount)
 }
}
