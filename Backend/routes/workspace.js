import intelligence from './intelligence.js'
import development from './development.js'
import flows from './flows.js'
import {briefing} from './briefing.js'
import exits from './exits.js'
import subscriptions,{eligible} from './subscriptions.js'
import studio from './studio.js'
import connect from './connect.js'
import hr from './hr.js'
import people from './people.js'
import { Router } from 'express'
import pool from '../db/db.js'
import {authenticate,authorizeRoles} from '../middleware/auth.middleware.js'

const router=Router()
const admin=authorizeRoles('Admin')
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next)
router.use(authenticate,(req,res,next)=>{res.set('Cache-Control','no-store');next()})

router.use('/development',development)
router.use('/intelligence',intelligence)
router.use('/flows',flows)
router.use('/exits',exits)
router.use('/subscriptions',admin,subscriptions)
router.use('/studio',studio)
import calls from './calls.js'
router.use('/calls',calls)
router.use('/connect',connect)
router.use('/hr',hr)
router.use('/people',people)
router.get('/me',wrap(async(req,res)=>{
  const {id,fullname,email,department,role,profile_picture,job_title,verified_at,points,manager_id}=req.user
  res.json({id,fullname,email,department,role,profile_picture,job_title,verified_at,points,manager_id,platformEligible:await eligible(req)})
}))

router.get('/today',wrap(async(req,res)=>{
  const {id,role,dashboard}=req.user
  const date=req.query.date
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
    return res.status(400).json({message:'Invalid date'})
  const [tasks,team,planner,meetings,notes]=await Promise.all([
    pool.query(`SELECT t.id,t.title,t.status,t.percent_completed,t.due_date::text, u.fullname AS assignee,t.assigned_to
       FROM tasks t LEFT JOIN users u ON u.id=t.assigned_to
       WHERE $2='Admin' OR t.assigned_to=$1 OR ($2='Manager' AND u.manager_id=$1)
       ORDER BY (t.status='completed'),t.due_date NULLS LAST,t.id DESC`,[id,role]),
    pool.query(`SELECT u.id,u.fullname,u.job_title,u.department,COUNT(t.id)::int AS pending
       FROM users u LEFT JOIN tasks t ON t.assigned_to=u.id AND t.status!='completed'
       WHERE ($2='Manager' AND u.manager_id=$1) OR ($2='Admin' AND upper(u.status)='ACTIVE')
       GROUP BY u.id ORDER BY pending DESC,u.fullname`,[id,role]),
    pool.query('SELECT items FROM personal_planners WHERE owner=$1',[id]),
    pool.query('SELECT title,to_char(start_time,\'HH24:MI\') AS time FROM meetings WHERE meeting_date=$1 ORDER BY start_time',[date]),
    pool.query(`SELECT a.id,a.category,a.message,u.fullname AS sender FROM appreciations a
      JOIN users u ON u.id=a.sender_id WHERE a.recipient_id=$1 ORDER BY a.created_at DESC LIMIT 4`,[id])
  ])
  const intelligence=await briefing(id,role,date,tasks.rows,team.rows).catch(e=>{console.error('Briefing unavailable',e.code);return null})
  res.json({intelligence,role,dashboard,tasks:tasks.rows,team:team.rows,meetings:meetings.rows,notes:notes.rows,
    personal:(planner.rows[0]?.items||[]).filter(item=>item.date===date)})
}))

router.put('/preferences',wrap(async(req,res)=>{
  const {order,hidden}=req.body
  const keys=['tasks','agenda','team','recognition','analytics']
  if(![order,hidden].every(a=>Array.isArray(a)&&new Set(a).size===a.length&&a.every(k=>keys.includes(k)))||order.length!==keys.length||hidden.includes('tasks'))
    return res.status(400).json({message:'Invalid widget configuration'})
  await pool.query('UPDATE users SET dashboard=$2 WHERE id=$1',[req.user.id,{order,hidden}])
  res.json({order,hidden})
}))

router.get('/access',admin,wrap(async(req,res)=>{
  const members=await pool.query('SELECT id,fullname,email,role,manager_id,department,verified_at FROM users ORDER BY fullname')
  const events=await pool.query(`SELECT a.id,a.occurred_at,a.action,a.details,u.fullname AS actor,s.fullname AS subject FROM audit_events a
    LEFT JOIN users u ON u.id=a.actor LEFT JOIN users s ON s.id=a.subject ORDER BY a.id DESC LIMIT 50`)
  res.json({members:members.rows,events:events.rows})
}))

router.put('/access/:id',admin,wrap(async(req,res)=>{
  const id=Number(req.params.id)
  const {role,manager}=req.body
  if(!Number.isSafeInteger(id)||id===req.user.id||!['Admin','Manager','Employee'].includes(role)||
    (manager!==null&&(!Number.isSafeInteger(manager)||manager===id||role!=='Employee')))
    return res.status(400).json({message:'Choose a different member and a valid reporting line.'})
  const db=await pool.connect()
  try{
    await db.query('BEGIN')
    await db.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE')
    const {rows:[old]}=await db.query('SELECT role,manager_id FROM users WHERE id=$1',[id])
    if(!old|| (manager!==null && !(await db.query("SELECT id FROM users WHERE id=$1 AND role='Manager'",[manager])).rowCount)){
      await db.query('ROLLBACK')
      return res.status(409).json({message:'Member or manager is no longer available.'})
    }
    if(role!=='Manager'&&(await db.query('SELECT 1 FROM users WHERE manager_id=$1 LIMIT 1',[id])).rowCount){
      await db.query('ROLLBACK')
      return res.status(409).json({message:'Reassign direct reports before changing this role.'})
    }
    await db.query('UPDATE users SET role=$1,manager_id=$2,session_version=session_version+1 WHERE id=$3',[role,manager,id])
    await db.query("INSERT INTO audit_events(actor,action,subject,details) VALUES($1,'Access updated',$2,$3)",[req.user.id,id,{old,role,manager}])
    await db.query('COMMIT')
    res.json({ok:true})
  }catch(e){await db.query('ROLLBACK');throw e}
  finally{db.release()}
}))
export default router
