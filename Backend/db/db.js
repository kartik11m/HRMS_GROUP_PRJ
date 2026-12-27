import { NeonSocket } from './resolve.js'
import pkg from "pg"; // pg package
import dotenv from "dotenv";

dotenv.config();
const { Pool } = pkg;


const production=process.env.NODE_ENV==='production'
const url=new URL(process.env.DATABASE_URL)
if(production || url.hostname.endsWith('.neon.tech')) url.searchParams.set('sslmode','verify-full')
const pool=new Pool({stream:process.env.NEON_DNS_FALLBACK==='google' && url.hostname.endsWith('.neon.tech')?()=>new NeonSocket():undefined,connectionString:url.href,connectionTimeoutMillis:8000,idleTimeoutMillis:30000,max:10})
pool.on('error',err=>console.error('Database connection error',err.code))
export async function bindOrganization(){
 if(!production && !process.env.ORG_ID)return
 await pool.query('CREATE TABLE IF NOT EXISTS dayflow_identity (singleton boolean PRIMARY KEY CHECK(singleton), org text NOT NULL)')
 await pool.query('INSERT INTO dayflow_identity VALUES(true,$1) ON CONFLICT DO NOTHING',[process.env.ORG_ID])
 if((await pool.query('SELECT org FROM dayflow_identity')).rows[0].org!==process.env.ORG_ID)throw Error('Database belongs to another organization')
}
import {tenant} from './tenant.js'
export {pool as rootPool}
// SET LOCAL is transaction-scoped, including when Neon reuses a pooled connection.
async function connect(){
 const name=tenant()
 const client=await pool.connect()
 if(name==='public')return client
 return {
  release:(...args)=>client.release(...args),
  async query(sql,...args){
   if(/^BEGIN\b/i.test(sql)){
    const result=await client.query(sql,...args)
    await client.query('SET LOCAL search_path TO "'+name+'"')
    return result
   }
   return client.query(sql,...args)
  }
 }
}
export default {
 connect,end:()=>pool.end(),
 async query(...args){
  if(tenant()==='public')return pool.query(...args)
  const db=await connect()
  try{
   await db.query('BEGIN')
   const result=await db.query(...args)
   await db.query('COMMIT')
   return result
  }catch(e){await db.query('ROLLBACK');throw e}
  finally{db.release()}
 }
}




