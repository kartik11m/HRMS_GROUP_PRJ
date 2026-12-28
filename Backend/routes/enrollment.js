import {Router} from 'express'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {writeFile,mkdir} from 'node:fs/promises'
import bcrypt from 'bcrypt'
import {rootPool} from '../db/db.js'
import {digest,tenant} from '../db/tenant.js'
import {authenticate,authorizeRoles} from '../middleware/auth.middleware.js'
import {mailer} from '../operations.js'
import {limit} from './account.js'

const schema=readFileSync(new URL('../ops/schema.sql',import.meta.url),'utf8')+readFileSync(new URL('../ops/alerts.sql',import.meta.url),'utf8')
const router=Router()
const wrap=fn=>(req,res,next)=>fn(req,res).catch(next)
const admin=[authenticate,authorizeRoles('Admin')]
const local=()=>process.env.NODE_ENV==='development'&&process.env.LOCAL_MAIL==='1'
const code=()=>randomBytes(16).toString('hex')
router.get('/company',authenticate,wrap(async(req,res)=>{
 const {rows:[company]}=await rootPool.query('SELECT name,code FROM public.workspaces WHERE workspace=$1',[tenant()])
 res.json({name:company.name,code:req.user.role==='Admin'?company.code:undefined})
}))
router.post('/rotate',...admin,wrap(async(req,res)=>{
 const {rows}=await rootPool.query('WITH changed AS (UPDATE public.workspaces SET code=$1 WHERE workspace=$2 RETURNING code), revoked AS (DELETE FROM public.enrollments WHERE workspace=$2 AND NOT invite) SELECT code FROM changed',[code(),tenant()])
 res.json(rows[0])
}))
async function request(req,res){
 const {mode}=req.body
 const email=String(req.body.email||'').trim().toLowerCase()
 if(!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)||email.length>254)return res.status(400).json({message:'Enter a valid work email.'})
 const invite=req.path==='/invite'
 const create=!invite&&mode==='create'
 let company=String(req.body.company||'').trim(),workspace=null
 if(create){
  if(!company||company.length>80||/[\r\n]/.test(company))return res.status(400).json({message:'Enter a company name.'})
 }else{
  const {rows:[org]}=await rootPool.query(invite?'SELECT * FROM public.workspaces WHERE workspace=$1':'SELECT * FROM public.workspaces WHERE code=$1',[invite?tenant():String(req.body.code||'').trim()])
  if(!org)return res.status(400).json({message:'Check the company code with your administrator.'})
  const seats=await rootPool.query('SELECT 1 FROM public.saas_overview WHERE workspace=$1 AND seats<seat_limit',[org.workspace])
  if(!seats.rowCount)return res.status(409).json({message:'This company has reached its seat limit. Contact its administrator.'})
  workspace=org.workspace
  company=org.name
 }
 const token=randomBytes(32).toString('hex')
 const url=process.env.FRONTEND_ORIGIN+'/Signup#'+token
 await rootPool.query("DELETE FROM public.enrollments WHERE expires<NOW()")
 await rootPool.query("INSERT INTO public.enrollments VALUES($1,$2,$3,$4,NOW()+interval '24 hours',$5)",[digest(token),email,workspace,company,invite])
 try{
  if(local()){
   await mkdir('.dayflow/mail',{recursive:true})
   await writeFile('.dayflow/mail/'+digest(email)+'.txt',url)
  }else{
   await mailer().sendMail({from:process.env.SMTP_FROM,to:email,subject:invite?'Your invitation to Dayflow':'Verify your Dayflow email',text:'You can '+(create?'create ':'join ')+company+' on Dayflow. Review the organization and set your password within 24 hours using this private link:\n'+url+'\nIf you did not expect this, ignore this message.'})
  }
  res.json({ok:true})
 }catch{
  await rootPool.query('DELETE FROM public.enrollments WHERE digest=$1',[digest(token)])
  res.status(503).json({message:'Email delivery failed. Try again later.'})
 }
}
router.post('/request',limit,wrap(request))
router.post('/invite',...admin,limit,wrap(request))
router.post('/inspect',limit,wrap(async(req,res)=>{
 const {rows:[row]}=await rootPool.query('SELECT company,email,workspace IS NULL AS creator FROM public.enrollments WHERE digest=$1 AND expires>NOW()',[digest(String(req.body.token))])
 if(!row)return res.status(410).json({message:'Link expired or already used. Request a new link.'})
 res.json(row)
}))
router.post('/complete',limit,wrap(async(req,res)=>{
 const {password,token}=req.body
 const name=String(req.body.fullname||'').trim()
 if(!name||name.length>100||typeof password!=='string'||password.length<10||Buffer.byteLength(password)>72||!/^[a-f0-9]{64}$/.test(token))return res.status(400).json({message:'Enter your name and a password of 10–72 bytes.'})
 const db=await rootPool.connect()
 try{
  await db.query('BEGIN')
  const {rows:[row]}=await db.query('DELETE FROM public.enrollments WHERE digest=$1 AND expires>NOW() RETURNING *',[digest(token)])
  if(!row){await db.query('ROLLBACK');return res.status(410).json({message:'Link expired or already used.'})}
  const workspace=row.workspace||'org_'+randomBytes(12).toString('hex')
  if(!/^(public|org_[0-9a-f]{24})$/.test(workspace))throw Error('Invalid organization')
  if(!row.workspace){
   await db.query('INSERT INTO public.workspaces VALUES($1,$2,$3)',[workspace,row.company,code()])
   await db.query('CREATE SCHEMA '+workspace)
  }
  await db.query('SET LOCAL search_path TO '+workspace)
  if(!row.workspace){
   await db.query(schema)
   await db.query('CREATE TRIGGER index_member AFTER INSERT OR DELETE ON users FOR EACH ROW EXECUTE FUNCTION public.index_member()')
  }
  await db.query("INSERT INTO users(fullname,email,password,role,verified_at,status) VALUES($1,$2,$3,$4,now(),'ACTIVE')",[name,row.email,await bcrypt.hash(password,12),row.workspace?'Employee':'Admin'])
  await db.query('DELETE FROM public.enrollments WHERE email=$1',[row.email])
  await db.query('COMMIT')
  res.status(201).json({ok:true})
 }catch(err){
  await db.query('ROLLBACK')
  if(err.code==='P5001')return res.status(409).json({message:'No seats remaining. Ask your administrator to increase capacity.'})
  if(err.code==='23505')return res.status(409).json({message:'This email already has a workspace. Sign in instead.'})
  throw err
 }finally{db.release()}
}))
export default router
