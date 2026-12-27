import { Router } from 'express'
import pool from '../db/db.js'
import { authMiddleware } from '../middleware/auth.middleware.js'

const router = Router()
let setup
function valid(item) {
  if (!item || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 300 ||
      typeof item.done !== 'boolean' || typeof item.id !== 'string' || item.id.length > 80 || !item.id ||
      typeof item.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(item.date) ||
      isNaN(Date.parse(item.date)) || new Date(item.date).toISOString().slice(0,10)!==item.date) return false
  return item.time === '' ? ['High','Medium','Low'].includes(item.tag)
    : typeof item.time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) && ['Team','Hiring','Personal'].includes(item.tag)
}
router.use(authMiddleware, async (req,res,next)=>{
  try {
    setup ??= pool.query('CREATE TABLE IF NOT EXISTS personal_planners (owner INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, version INTEGER NOT NULL, items JSONB NOT NULL)')
    await setup
    res.set('Cache-Control','no-store')
    next()
  } catch { setup=undefined; res.status(503).json({message:'Planner unavailable'}) }
})
router.get('/',async (req,res)=>{
  try {
    const {rows}=await pool.query('SELECT version, items FROM personal_planners WHERE owner=$1',[req.user.id])
    res.json(rows[0]??{version:0,items:[]})
  } catch { res.status(503).json({message:'Cannot read planner'}) }
})
router.put('/',async (req,res)=>{
  const {version,items}=req.body??{}
  if(!Number.isSafeInteger(version)||version<0||!Array.isArray(items)||!items.every(valid)||
    new Set(items.map(i=>i.id)).size!==items.length) return res.status(400).json({message:'Invalid planner entries'})
  try {
    const {rows}=await pool.query(version===0
      ? 'INSERT INTO personal_planners(owner,items,version) VALUES($1,$2,1) ON CONFLICT DO NOTHING RETURNING version'
      : 'UPDATE personal_planners SET items=$2, version=version+1 WHERE owner=$1 AND version=$3 RETURNING version',
      [req.user.id,JSON.stringify(items),...(version?[version]:[])])
    if(!rows.length) return res.status(409).json({message:'Planner changed elsewhere. Reload before editing.'})
    res.json(rows[0])
  } catch { res.status(503).json({message:'Cannot save planner'}) }
})
export default router
