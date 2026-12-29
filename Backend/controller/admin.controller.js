import pool from '../db/db.js'
import {getRecentPointTransactions} from '../models/points.model.js'

export async function grantPointsController(req,res){
 if(req.user.role!=='Admin')return res.status(403).json({message:'Admin access required.'})
 const target=Number(req.params.id),{amount,reason,category='Reward',emoji='⭐'}=req.body
 if(!Number.isSafeInteger(target)||target===req.user.id||!Number.isInteger(amount)||amount<1||amount>2147483647||
 typeof reason!=='string'||!reason.trim()||reason.length>1500||typeof category!=='string'||category.length>40||typeof emoji!=='string'||emoji.length>10)
  return res.status(400).json({message:'Check the teammate, message and points.'})
 let db
 try{
  db=await pool.connect()
  await db.query('BEGIN')
  const {rows:[user]}=await db.query("UPDATE users SET points=coalesce(points,0)+$1 WHERE id=$2 AND upper(status) NOT IN ('INACTIVE','RESIGNED') RETURNING id,fullname,points",[amount,target])
  if(!user){
   await db.query('ROLLBACK')
   return res.status(409).json({message:'Choose an active teammate.'})
  }
  const values=[req.user.id,target,amount,reason.trim()]
  await db.query('INSERT INTO points_transactions(admin_id,user_id,amount,reason) VALUES($1,$2,$3,$4)',values)
  await db.query("INSERT INTO appreciations(sender_id,recipient_id,points,message,category,emoji,title,source) VALUES($1,$2,$3,$4,$5,$6,$7,'feed')",[...values,category,emoji,category+' appreciation'])
  await db.query('COMMIT')
  res.json({success:true,user})
 }catch(e){
  if(db)await db.query('ROLLBACK').catch(()=>{})
  res.status(500).json({message:e.code==='22003'?'This points amount is too large.':'Could not confirm the award. Check the feed before retrying.'})
 }finally{db?.release()}
}
export const getUserPointTransactions = async (req, res) => {
  try {
    const { id } = req.params;
    const txs = await getRecentPointTransactions(id);
    res.json(txs);
  } catch (err) {
    console.error('Get point txs error', err);
    res.status(500).json({ message: 'Server error' });
  }
};
