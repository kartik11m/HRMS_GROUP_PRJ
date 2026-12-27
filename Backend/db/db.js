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
export default pool



