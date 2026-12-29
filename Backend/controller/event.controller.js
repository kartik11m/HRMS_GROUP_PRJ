import pool from '../db/db.js'
import {signal} from '../routes/reminders.js'

function requireValue(ok,message='You cannot change this event.',status=403){
 if(!ok)throw Object.assign(Error(message),{client:status})
}
function text(v,max,optional=false){
 const s=typeof v==='string'?v.trim():''
 requireValue((optional||s)&&s.length<=max,'Check required fields and their length.',400)
 return s
}
const manages=(user,event)=>user.role==='Admin'||event.created_by===user.id
const handle=fn=>async(req,res,next)=>{
 try{await fn(req,res)}catch(e){
  if(e.client)return res.status(e.client).json({message:e.message})
  if(['22007','22008','22P02','22003'].includes(e.code))return res.status(400).json({message:'Check the date, time and capacity.'})
  next(e)
 }
}
const projection=`SELECT e.*,e.event_date::text AS day,u.fullname creator_name,
 CASE WHEN event_zone IS NOT NULL THEN (event_date+start_time) AT TIME ZONE event_zone END starts,
 CASE WHEN event_zone IS NOT NULL THEN (event_date+end_time) AT TIME ZONE event_zone END ends,
 (SELECT count(*)::int FROM event_attendees WHERE event_id=e.id AND rsvp_status='Confirmed') attendee_count,
 (SELECT count(*)::int FROM event_attendees WHERE event_id=e.id AND rsvp_status='Waitlisted') waiting,
 (SELECT rsvp_status FROM event_attendees WHERE event_id=e.id AND user_id=$1) response
 FROM events e LEFT JOIN users u ON u.id=e.created_by`
const list=mode=>handle(async(req,res)=>{
 const single=mode==='one'
 const {rows}=await pool.query(projection+(single?' WHERE e.id=$2':'')+' ORDER BY event_date,start_time,e.id',single?[req.user.id,req.params.id]:[req.user.id])
 const events=rows.map(({day,...e})=>({...e,event_date:day}))
 if(single)requireValue(events.length,'Event unavailable.',404)
 res.json(single?events[0]:mode==='mine'?events.filter(e=>e.response):events)
})
export const getAllEventsController=list()
export const getEventByIdController=list('one')
export const getUserEventsController=list('mine')
export const getEventAttendeesController=handle(async(req,res)=>{
 const {rows:[event]}=await pool.query('SELECT created_by FROM events WHERE id=$1',[req.params.id])
 requireValue(event&&manages(req.user,event))
 const {rows}=await pool.query(`SELECT a.user_id,u.fullname,a.rsvp_status FROM event_attendees a
 JOIN users u ON a.user_id=u.id WHERE a.event_id=$1 ORDER BY a.registered_at,a.id`,[req.params.id])
 res.json(rows)
})

const change=action=>handle(async(req,res)=>{
 const db=await pool.connect(),user=req.user,b=req.body||{}
 const query=(sql,args)=>db.query(sql,args)
 let id=req.params.id,event,result
 async function alert(title,ids){
  await query(`INSERT INTO inbox_items(owner,category,title,link)
   SELECT id,'Events',$1,$2 FROM users WHERE upper(status)='ACTIVE' AND id!=$3 AND ($4::int[] IS NULL OR id=ANY($4))`,
   [title,'/event?id='+id,user.id,ids??null])
 }
 async function promote(){
  const {rows}=await query(`UPDATE event_attendees SET rsvp_status='Confirmed' WHERE id IN (
    SELECT a.id FROM event_attendees a JOIN users u ON u.id=a.user_id
    WHERE a.event_id=$1 AND a.rsvp_status='Waitlisted' AND upper(u.status)='ACTIVE'
    ORDER BY a.registered_at,a.id LIMIT (SELECT greatest(0,coalesce(e.max_attendees,2147483647)-
    (SELECT count(*) FROM event_attendees WHERE event_id=e.id AND rsvp_status='Confirmed')) FROM events e WHERE id=$1)
   ) RETURNING user_id`,[id])
  if(rows.length)await alert('Your spot is confirmed · '+event.title,rows.map(r=>r.user_id))
 }
 try{
  await query('BEGIN')
  if(action==='create')requireValue(user.role==='Admin')
  else{
   ;[event]=(await query(`SELECT *,((event_date+end_time) AT TIME ZONE coalesce(event_zone,'UTC'))<=now() ended FROM events WHERE id=$1 FOR UPDATE`,[id])).rows
   requireValue(event,'Event unavailable.',404)
   if(['update','cancel'].includes(action))requireValue(manages(user,event))
   requireValue(event.status!=='Cancelled','This event was cancelled.',409)
   requireValue(!event.ended,'This event has ended.',409)
  }
  if(action==='create'||action==='update'){
   const {event_date:day,start_time:start,end_time:end,max_attendees:cap,event_zone:zone}=b
   requireValue(/^\d{4}-\d\d-\d\d$/.test(day)&&[start,end].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))&&start<end,'Choose a date and an end time after the start.',400)
   requireValue(cap==null||Number.isInteger(cap)&&cap>0&&cap<=2147483647,'Capacity must be a positive whole number.',400)
   requireValue((await query("SELECT 1 FROM pg_timezone_names WHERE name=$1",[zone])).rowCount,'Invalid time zone.',400)
   requireValue((await query("SELECT 1 WHERE (($1::date+$2::time) AT TIME ZONE $3)>now()",[day,end,zone])).rowCount,'Choose an event that has not ended.',400)
   const args=[text(b.title,160),text(b.description,3000,true),day,start,end,text(b.location,255,true),text(b.event_type,70),cap]
   if(action==='create'){
    const r=await query('INSERT INTO events(title,description,event_date,start_time,end_time,location,event_type,max_attendees,created_by,event_zone) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id',[...args,user.id,zone])
    id=r.rows[0].id
    await alert('New event · '+args[0])
   }else{
    const {rows}=await query('SELECT user_id,rsvp_status FROM event_attendees WHERE event_id=$1',[id])
    requireValue(!cap||rows.filter(r=>r.rsvp_status==='Confirmed').length<=cap,'Capacity cannot be below confirmed attendance.',409)
    await query('UPDATE events SET title=$1,description=$2,event_date=$3,start_time=$4,end_time=$5,location=$6,event_type=$7,max_attendees=$8,event_zone=$9 WHERE id=$10',[...args,zone,id])
    event.title=args[0]
    await alert('Event updated · '+event.title,rows.map(r=>r.user_id))
    await promote()
   }
  }else if(action==='cancel'){
   await query("UPDATE events SET status='Cancelled' WHERE id=$1",[id])
   await alert('Cancelled · '+event.title)
  }else if(action==='join'){
   const {rows:[counts]}=await query("SELECT count(*)::int n FROM event_attendees WHERE event_id=$1 AND rsvp_status='Confirmed'",[id])
   const status=event.max_attendees&&counts.n>=event.max_attendees?'Waitlisted':'Confirmed'
   const {rows:[row]}=await query(`INSERT INTO event_attendees(event_id,user_id,rsvp_status) VALUES($1,$2,$3)
    ON CONFLICT(event_id,user_id) DO UPDATE SET rsvp_status=CASE WHEN event_attendees.rsvp_status IN ('Confirmed','Waitlisted')
    THEN event_attendees.rsvp_status ELSE excluded.rsvp_status END RETURNING rsvp_status`,[id,user.id,status])
   result=row.rsvp_status
  }else{
   const target=Number(req.params.userId)
   requireValue(user.id===target||manages(user,event))
   const r=await query('DELETE FROM event_attendees WHERE event_id=$1 AND user_id=$2',[id,target])
   if(r.rowCount){await alert('Registration removed · '+event.title,[target]);await promote()}
  }
  await query('COMMIT')
 }catch(e){await query('ROLLBACK').catch(()=>{});throw e}
 finally{db.release()}
 signal()
 res.status(action==='create'?201:200).json({id,response:result,success:true})
})
export const createEventController=change('create')
export const updateEventController=change('update')
export const deleteEventController=change('cancel')
export const registerAttendeeController=change('join')
export const removeAttendeeController=change('leave')
