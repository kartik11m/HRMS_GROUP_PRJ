import pool from '../db/db.js'
import {authenticate,authorizeRoles} from '../middleware/auth.middleware.js'

const admin=authorizeRoles('Admin')
const clean=v=>typeof v==='string'?v.trim():''
const fail=message=>{throw Object.assign(new Error(message),{invalid:true})}
const active="upper(u.status) NOT IN ('INACTIVE','RESIGNED')"
const action=fn=>async(req,res,next)=>{
 let db
 try{
  db=await pool.connect()
  await db.query('BEGIN')
  const result=await fn(db,req)
  await db.query('COMMIT')
  res.json(result)
 }catch(e){
  if(db)await db.query('ROLLBACK').catch(()=>{})
  if(e.invalid)return res.status(400).json({message:e.message})
  next(e)
 }finally{db?.release()}
}
async function employee(db,id){
 if(!Number.isSafeInteger(id)||id<=0)fail('Choose an employee.')
 const {rows}=await db.query('SELECT id FROM users u WHERE id=$1 AND '+active+' FOR UPDATE',[id])
 if(!rows.length)fail('Choose an active employee.')
}

export function awards(router){
 router.get('/history',authenticate,action(async db=>(await db.query(`
 SELECT e.id,e.month,e.user_id,e.description,u.fullname,u.department,
 coalesce((SELECT json_agg(json_build_object('name',m.fullname,'role',t.role,'id',m.id))
 FROM employee_of_month_team t JOIN users m ON m.id=t.user_id WHERE t.employee_of_month_id=e.id),'[]') team
 FROM employee_of_month e JOIN users u ON e.user_id=u.id ORDER BY e.id DESC`)).rows))
 router.post('/history',authenticate,admin,action(async(db,{body})=>{
  const {month,userId,team=[]}=body
  const description=clean(body.description)
  if(!/^[12]\d{3}-(0[1-9]|1[012])$/.test(month)||!description||description.length>1200)fail('Enter a month and a contribution.')
  if(!Array.isArray(team)||team.length>20||team.some(m=>!clean(m?.role)||m.role.length>100)||new Set([userId,...team.map(m=>m.id)]).size!==team.length+1)fail('Check teammates and contributions.')
  await db.query('LOCK TABLE employee_of_month IN SHARE ROW EXCLUSIVE MODE')
  if((await db.query('SELECT id FROM employee_of_month WHERE month=$1',[month])).rowCount)fail('This month already has a winner.')
  await employee(db,userId)
  await db.query('UPDATE employee_of_month SET is_current=false WHERE is_current')
  const {rows:[winner]}=await db.query('INSERT INTO employee_of_month(user_id,month,description) VALUES($1,$2,$3) RETURNING id',[userId,month,description])
  for(const m of team){
   await employee(db,m.id)
   await db.query('INSERT INTO employee_of_month_team(employee_of_month_id,user_id,role) VALUES($1,$2,$3)',[winner.id,m.id,clean(m.role)])
  }
  await db.query('UPDATE employee_of_month SET is_current=(id=(SELECT id FROM employee_of_month ORDER BY month DESC,id DESC LIMIT 1))')
  return winner
 }))
}

export function promotions(router){
 router.get('/board',authenticate,action(async(db,{user})=>(await db.query(`
 SELECT p.id,p.employee_id user_id,u.fullname,u.department,p.created_at,p.new_role,p.status,
 CASE WHEN $1 THEN p.new_salary END salary, CASE WHEN $1 THEN p.reason END reason,
 (SELECT max(decided_at) FROM promotion_applications WHERE promotion_id=p.id) decided
 FROM promotions p JOIN users u ON u.id=p.employee_id WHERE $1 OR p.status='accepted'
 ORDER BY p.created_at DESC`,[user.role==='Admin'])).rows))
 router.post('/board',authenticate,admin,action(async(db,{user,body})=>{
  const {userId}=body,role=clean(body.title),pay=clean(body.salary),reason=clean(body.reason)
  if(!role||role.length>100||!reason||reason.length>1200||pay.length>100)fail('Check the title, salary note and rationale.')
  await employee(db,userId)
  if((await db.query("SELECT id FROM promotions WHERE employee_id=$1 AND status IN ('pending','published')",[userId])).rowCount)fail('Review the existing proposal first.')
  const {rows:[p]}=await db.query("INSERT INTO promotions(employee_id,created_by,new_role,new_salary,reason,status) VALUES($1,$2,$3,$4,$5,'pending') RETURNING id",[userId,user.id,role,pay,reason])
  await db.query('INSERT INTO promotion_applications(user_id,promotion_id) VALUES($1,$2)',[userId,p.id])
  return p
 }))
 router.patch('/board/:id',authenticate,admin,action(async(db,{user,body,params})=>{
  const {status}=body
  if(!['accepted','rejected'].includes(status))fail('Choose a decision.')
  const {rows:[p]}=await db.query("UPDATE promotions SET status=$1 WHERE id=$2 AND status IN ('pending','published') RETURNING *",[status,params.id])
  if(!p)fail('Already reviewed. Refresh the page.')
  if(status==='accepted'){
   await employee(db,p.employee_id)
   if(!p.new_role?.trim()||p.new_role.length>100)fail('Invalid title. Decline and resubmit.')
   await db.query('UPDATE users SET designation=$1,job_title=$1 WHERE id=$2',[p.new_role,p.employee_id])
  }
  const result=await db.query("UPDATE promotion_applications SET status=$1,decided_by=$2,decided_at=now() WHERE promotion_id=$3 AND status='pending'",[status,user.id,p.id])
  if(!result.rowCount)await db.query('INSERT INTO promotion_applications(user_id,promotion_id,status,decided_by,decided_at) VALUES($1,$2,$3,$4,now())',[p.employee_id,p.id,status,user.id])
  return {status}
 }))
}
