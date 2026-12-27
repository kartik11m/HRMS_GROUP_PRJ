import {tenant,scoped} from '../db/tenant.js'
import {rootPool} from '../db/db.js'
import {Router} from 'express'
import {randomBytes,createHash} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import {mailer,mailEnabled} from '../operations.js'
import bcrypt from 'bcrypt'
import pool from '../db/db.js'
import {authenticate} from '../middleware/auth.middleware.js'

const router=Router()
const hits=new Map()
setInterval(()=>hits.clear(),15*60*1000).unref()
export function limit(req,res,next){
  const count=(hits.get(req.ip)||0)+1
  hits.set(req.ip,count)
  if(count>40)return res.status(429).json({message:'Too many attempts. Try again in 15 minutes.'})
  next()
}
const digest=value=>createHash('sha256').update(value).digest('hex')
async function send(user,purpose){
  const token=randomBytes(32).toString('hex')
  await pool.query(`INSERT INTO account_links(owner,purpose,digest,expires_at)
    VALUES($1,$2,$3,NOW()+interval '20 minutes')
    ON CONFLICT(owner,purpose) DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at`,[user.id,purpose,digest(token)])
  await rootPool.query('INSERT INTO public.reset_routes VALUES($1,$2)',[digest(token),tenant()])
  const url=process.env.FRONTEND_ORIGIN+'/account/'+purpose+'#'+token
  const subject=purpose==='verify'?'Verify your Dayflow email':'Reset your Dayflow password'
  if(process.env.LOCAL_MAIL==='1'&&process.env.NODE_ENV==='development'){
    await mkdir('.dayflow/mail',{recursive:true})
    await writeFile('.dayflow/mail/'+user.id+'-'+purpose+'.txt',url,{mode:0o600})
    return
  }
  const {SMTP_HOST,SMTP_PORT,SMTP_USER,SMTP_PASS,SMTP_FROM}=process.env
  const transport=mailer()
  await transport.sendMail({from:SMTP_FROM||SMTP_USER,to:user.email,subject,text:subject+' within 20 minutes.\n'+url})
}
router.use(limit)
router.post('/request/:purpose',(req,res,next)=>{
  if(req.params.purpose==='verify')return authenticate(req,res,next)
  if(req.params.purpose!=='reset'||typeof req.body.email!=='string')return res.sendStatus(400)
  next()
},async(req,res)=>{
  const purpose=req.params.purpose
  if(!process.env.FRONTEND_ORIGIN||(!mailEnabled()&&process.env.LOCAL_MAIL!=='1'))
    return res.status(503).json({message:'Account email is not configured.'})
  try{
    const user=req.user||(await pool.query('SELECT id,email FROM users WHERE email=$1',[req.body.email.trim()])).rows[0]
    if(user)await send(user,purpose)
    res.json({local:process.env.LOCAL_MAIL==='1'})
  }catch{
    if(purpose==='reset')return res.json({local:false})
    res.status(503).json({message:'Could not deliver email.'})
  }
})
router.post('/complete/:purpose',async(req,res,next)=>{
 try{
 const {rows}=await rootPool.query('SELECT workspace FROM public.reset_routes WHERE digest=$1',[digest(String(req.body.token))])
 scoped(rows[0]?.workspace||'public',next)
 }catch(e){next(e)}
},async(req,res,next)=>{
  const {token,password}=req.body
  const {purpose}=req.params
  if(!['verify','reset'].includes(purpose)||typeof token!=='string'||token.length!==64)return res.sendStatus(400)
  if(purpose==='reset'&&(typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72))
    return res.status(400).json({message:'Choose a password of 8–72 bytes.'})
  try{
    const reset=purpose==='reset'
    const params=[digest(token),purpose]
    if(reset)params.push(await bcrypt.hash(password,12))
    const {rowCount}=await pool.query(`WITH link AS (
      DELETE FROM account_links WHERE digest=$1 AND purpose=$2 AND expires_at>NOW() RETURNING owner)
      UPDATE users SET ${reset?'password=$3, session_version=session_version+1':'verified_at=NOW()'}
      FROM link WHERE users.id=link.owner`,params)
    if(!rowCount)return res.status(400).json({message:'This link expired or was already used. Request another.'})
    res.json({ok:true})
  }catch(e){next(e)}
})
export default router
