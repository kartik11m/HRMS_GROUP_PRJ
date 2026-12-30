import {automate} from './flows.js'
import {health} from '../operations.js'
import pool,{rootPool} from '../db/db.js'
import {tenant,scoped} from '../db/tenant.js'

export function signal(ids){
 global.dayflowSignal?.(tenant(),ids)
}
export async function deliver(){
 const {rows}=await pool.query(`
 WITH due AS (
  UPDATE personal_reminders SET sent=true WHERE NOT sent AND due<=now() RETURNING *
 ), people AS (
  SELECT u.id,now() AT TIME ZONE coalesce(p.zone,'UTC') AS local_time
  FROM users u LEFT JOIN alert_preferences p ON p.owner=u.id WHERE upper(u.status)='ACTIVE'
 ), candidates(owner,title,link,key) AS (
  SELECT owner,title,'/inbox','custom:'||id FROM due
  UNION ALL
  SELECT u.id,CASE WHEN s.ends<=now() THEN 'Your term ended. Starter capacity now applies.' ELSE 'Your '||s.tier||' term ends within seven days.' END,
   '/subscription','subscription:'||extract(epoch FROM s.ends)||CASE WHEN s.ends<=now() THEN ':ended' ELSE ':soon' END
  FROM public.saas_subscriptions s CROSS JOIN users u WHERE s.workspace=$1 AND u.role='Admin' AND upper(u.status)='ACTIVE'
   AND s.ends BETWEEN now()-interval '7 days' AND now()+interval '7 days'
  UNION ALL
  SELECT p.id,CASE WHEN t.due_date=p.local_time::date THEN 'Due today: ' ELSE 'Due tomorrow: ' END||t.title,
   '/dashboard?task='||t.id,'task:'||t.id||':'||t.due_date||':'||p.local_time::date
  FROM tasks t JOIN people p ON p.id=t.assigned_to
  WHERE t.due_date BETWEEN p.local_time::date AND p.local_time::date+1 AND t.status<>'completed' AND t.title IS NOT NULL
  UNION ALL
  SELECT p.id,'Starting soon · '||e.title,'/event?id='||e.id,
   'event:'||e.id||':'||e.event_date||':'||e.start_time FROM events e
  JOIN event_attendees a ON a.event_id=e.id AND a.rsvp_status='Confirmed'
  JOIN people p ON p.id=a.user_id
  WHERE e.status!='Cancelled' AND CASE WHEN e.event_zone IS NULL THEN (e.event_date+e.start_time)-p.local_time ELSE ((e.event_date+e.start_time) AT TIME ZONE e.event_zone)-now() END BETWEEN interval '0 minutes' AND interval '30 minutes'
  UNION ALL
  SELECT p.id,'Video meeting soon · '||c.title,'/meetings?join='||c.id,
   'video:'||c.id FROM video_calls c JOIN people p ON p.id=ANY(c.participants)
  WHERE c.ended IS NULL AND c.starts BETWEEN now() AND now()+interval '10 minutes'
  UNION ALL
  SELECT p.id,'Meeting at '||to_char(m.start_time,'HH24:MI')||' · '||m.title,'/dashboard',
   'meeting:'||m.id||':'||m.meeting_date||':'||m.start_time FROM meetings m CROSS JOIN people p
  WHERE m.meeting_date+m.start_time BETWEEN p.local_time AND p.local_time+interval '30 minutes' AND m.title IS NOT NULL
  UNION ALL
  SELECT h.owner,'Review your goals · '||h.cycle,'/hr?tab=Reviews','review:'||h.id||':'||p.local_time::date
  FROM hr_reviews h JOIN people p ON p.id=h.owner
  WHERE h.reflection IS NULL AND extract(isodow FROM p.local_time)=1 AND extract(hour FROM p.local_time)>=9
 )
 INSERT INTO inbox_items(owner,category,title,link,unique_key)
 SELECT owner,'Reminders',title,link,key FROM candidates c
 WHERE NOT EXISTS (SELECT FROM inbox_items n WHERE n.owner=c.owner AND n.unique_key=c.key)
 ON CONFLICT(owner,unique_key) DO NOTHING RETURNING owner`,[tenant()])
 if(rows.length)signal([...new Set(rows.map(r=>r.owner))])
 return rows.length
}
export function startReminders(){
 let busy=false
 async function run(){
  if(busy||health.draining)return
  busy=true
  try{
   const {rows}=await rootPool.query('SELECT workspace FROM public.workspaces')
   let failed=0
   for(const r of rows)await scoped(r.workspace,async()=>{await deliver();await automate()}).catch(e=>{failed++;console.error('Reminder delivery failed',e.code)})
   health.reminders=new Date()
   health.reminderFailures=failed
  }catch(e){health.reminderFailures++;console.error('Reminder schedule failed',e.code)}
  finally{busy=false}
 }
 run()
 setInterval(run,60000).unref()
}
