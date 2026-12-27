import {Router} from 'express'
import multer from 'multer'
import {randomUUID} from 'node:crypto'
import pool from '../db/db.js'
import {authenticate} from '../middleware/auth.middleware.js'

const router=Router()
const upload=multer({limits:{fileSize:8*1024*1024,files:1}})
router.use(authenticate)
const safe=handler=>(req,res,next)=>handler(req,res).catch(next)
router.post('/',upload.single('file'),safe(async(req,res)=>{
  if(!req.file)return res.sendStatus(400)
  const filename=randomUUID().slice(0,8)+'_'+req.file.originalname.replace(/[^a-zA-Z0-9. _-]/g,'_').slice(-120)
  await pool.query('INSERT INTO private_files(owner,filename,content) VALUES($1,$2,$3)',[req.user.id,filename,req.file.buffer])
  res.status(201).json({filename,size:req.file.size})
}))
router.get(['/','/deleted'],safe(async(req,res)=>{
  const {rows}=await pool.query('SELECT filename,octet_length(content) AS size,created_at,deleted_at FROM private_files WHERE owner=$1 AND (deleted_at IS NOT NULL)=$2 ORDER BY created_at DESC',[req.user.id,req.path==='/deleted'])
  res.json(rows)
}))
router.get('/download/:filename',safe(async(req,res)=>{
  const {rows}=await pool.query('SELECT content FROM private_files WHERE owner=$1 AND filename=$2 AND deleted_at IS NULL',[req.user.id,req.params.filename])
  if(!rows.length)return res.sendStatus(404)
  res.attachment(req.params.filename).type('application/octet-stream').send(rows[0].content)
}))
const move=safe(async(req,res)=>{
  const {rowCount}=await pool.query('UPDATE private_files SET deleted_at=CASE WHEN $3 THEN NOW() ELSE NULL END WHERE owner=$1 AND filename=$2',[req.user.id,req.params.filename,req.method==='DELETE'])
  if(!rowCount)return res.sendStatus(404)
  res.json({success:true})
})
router.delete('/:filename',move)
router.post('/restore/:filename',move)
export default router
