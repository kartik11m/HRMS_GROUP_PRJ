import {mailer,mailEnabled} from '../operations.js'
import pool from '../db/db.js'

export function configFor(body){
 const {event,action,target,label,due,days}=body
 const events=body.config?.events??[event],steps=body.config?.steps??[{action,target,label,due}]
 const {role='',minimum=0,time='09:00',weekday=1,zone='UTC'}=body.config||{}
 if(!Array.isArray(events)||!events.length||events.length>7||events[0]!==event||new Set(events).size!==events.length||
 events.some(e=>!['join','leave','exit','probation','deadline','daily','weekly'].includes(e))||
 !Array.isArray(steps)||!steps.length||steps.length>6||
 !['','Employee','Manager','Admin'].includes(role)||!Number.isInteger(minimum)||minimum<0||minimum>500||
 typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isInteger(weekday)||weekday<1||weekday>7||
 typeof zone!=='string'||!/^([A-Za-z0-9_+-]+\/){0,2}[A-Za-z0-9_+-]+$/.test(zone)||zone.length>60||
 !Number.isInteger(days)||days<0||days>365||(events.includes('deadline')&&days>30)||(events.includes('probation')&&!days))return null
 for(const s of steps){
  if(!s||!['notify','task','review','email'].includes(s.action)||!['admin','manager','member'].includes(s.target)||
   typeof s.label!=='string'||!s.label.trim()||s.label.length>150||!Number.isInteger(s.due)||s.due<0||s.due>90||
   (s.action==='review'&&(event!=='probation'||events.length!==1||s.target!=='admin'))||
   (events.includes('deadline')&&s.action==='task')||(events.includes('exit')&&s.target!=='admin'))return null
 }
 return {events,steps:steps.map(({action,target,label,due})=>({action,target,label:label.trim(),due})),role,minimum,time,weekday,zone}
}

export async function flushMail(){
 if(!mailEnabled()||process.env.MAIL_DISABLED==='true')return
 const {rows}=await pool.query(`UPDATE workflow_mail SET attempts=attempts+1,available=now()+interval '5 minutes',failed=attempts>=2
 WHERE id IN (SELECT id FROM workflow_mail WHERE sent IS NULL AND NOT failed AND available<=now()
 ORDER BY id LIMIT 8 FOR UPDATE SKIP LOCKED) RETURNING *`)
 for(const item of rows){
  const {rows:[person]}=await pool.query("SELECT email FROM users WHERE id=$1 AND upper(status)='ACTIVE'",[item.recipient])
  if(!person||!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(person.email)){
   await pool.query('UPDATE workflow_mail SET failed=true WHERE id=$1',[item.id])
   continue
  }
  try{
   await mailer().sendMail({from:process.env.SMTP_FROM,to:person.email,subject:'Dayflow · Workflow notification',text:item.body+'\n\nOpen Dayflow: '+(process.env.FRONTEND_ORIGIN||'')})
  }catch{continue}
  await pool.query('UPDATE workflow_mail SET sent=now(),failed=false WHERE id=$1',[item.id])
 }
}
