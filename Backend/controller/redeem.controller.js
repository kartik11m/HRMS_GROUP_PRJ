import pool from '../db/db.js'
import {getItems,getItemById,getUserRedemptions,createItem} from '../models/redemption.model.js'

function check(ok,message,status=400){
 if(!ok)throw Object.assign(new Error(message),{status})
}
const number=(v,min=1)=>Number.isInteger(v)&&v>=min&&v<=2147483647
const route=fn=>async(req,res)=>{
 try{res.json(await fn(req))}
 catch(e){
  if(!e.status)console.error('Rewards error',e.code)
  res.status(e.status||500).json({message:e.status?e.message:'Could not confirm this request. Refresh and check history before retrying.'})
 }
}
async function transaction(fn){
 const db=await pool.connect()
 try{
  await db.query('BEGIN')
  const result=await fn(db)
  await db.query('COMMIT')
  return result
 }catch(e){
  await db.query('ROLLBACK').catch(()=>{})
  throw e
 }finally{db.release()}
}
export const listItems=route(async()=>({items:await getItems()}))
export const getItem=route(async({params})=>{
 const item=await getItemById(params.id)
 check(item,'Reward not found.',404)
 return {item}
})
export const userHistory=route(async({user,params})=>{
 check(String(user.id)===params.id,'Private history.',403)
 return {history:await getUserRedemptions(user.id)}
})
export const addItem=route(async({body})=>{
 const {title,description,cost,inventory}=body
 check(typeof title==='string'&&title.trim()&&title.length<=100&&typeof description==='string'&&description.length<=400&&number(cost)&&number(inventory,0),'Check reward details.')
 return {item:await createItem(title.trim(),description.trim(),cost,inventory)}
})
export const stock=route(async({params,body})=>{
 check(number(body.inventory,0)&&number(body.previous,0),'Enter a valid quantity.')
 const {rows:[item]}=await pool.query('UPDATE redemption_items SET inventory=$1 WHERE id=$2 AND inventory=$3 RETURNING *',[body.inventory,params.id,body.previous])
 check(item,'Stock changed. Check the latest quantity.',409)
 return {item}
})
export const purchaseItem=route(({user,body})=>transaction(async db=>{
 const {item_id,cost,balance}=body
 check(number(item_id)&&number(cost)&&number(balance,0),'Refresh the catalog before redeeming.')
 const {rows:[item]}=await db.query('SELECT * FROM redemption_items WHERE id=$1 FOR UPDATE',[item_id])
 check(item?.inventory>0,'This reward is out of stock.',409)
 check(item.cost===cost,'The price changed. Review the new price.',409)
 const {rows:[account]}=await db.query('UPDATE users SET points=points-$1 WHERE id=$2 AND points=$3 AND points >= $1 RETURNING id,fullname,points',[cost,user.id,balance])
 check(account,'Your balance changed or is too low. Check your history.',409)
 await db.query('UPDATE redemption_items SET inventory=inventory-1 WHERE id=$1',[item_id])
 const {rows:[redemption]}=await db.query("INSERT INTO redemptions(user_id,item_id,cost,status) VALUES($1,$2,$3,'pending') RETURNING *",[user.id,item_id,cost])
 await db.query('INSERT INTO points_transactions(admin_id,user_id,amount,reason) VALUES($1,$1,$2,$3)',[user.id,-cost,'Redemption #'+redemption.id+' · '+item.title])
 return {success:true,user:account,redemption}
}))
export const queue=route(async()=>({orders:(await pool.query(`
 SELECT r.*,i.title item_title,u.fullname,u.email FROM redemptions r JOIN redemption_items i ON i.id=r.item_id
 JOIN users u ON u.id=r.user_id WHERE r.status='pending' ORDER BY r.created_at`)).rows}))
export const resolveOrder=route(({user,params,body})=>transaction(async db=>{
 check(['completed','refunded'].includes(body.status),'Invalid decision.')
 const {rows:[order]}=await db.query("UPDATE redemptions SET status=$1 WHERE id=$2 AND status='pending' RETURNING *",[body.status,params.id])
 check(order,'This request was already processed.',409)
 if(body.status==='refunded'){
  await db.query('UPDATE redemption_items SET inventory=inventory+1 WHERE id=$1',[order.item_id])
  await db.query('UPDATE users SET points=points+$1 WHERE id=$2',[order.cost,order.user_id])
  await db.query('INSERT INTO points_transactions(admin_id,user_id,amount,reason) VALUES($1,$2,$3,$4)',[user.id,order.user_id,order.cost,'Refund #'+order.id])
 }
 return {order}
}))
