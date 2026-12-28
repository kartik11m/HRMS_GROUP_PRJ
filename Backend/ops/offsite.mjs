import fs from 'node:fs'
import path from 'node:path'
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const {default:pool}=await import('../db/db.js')
const root=path.join(process.env.OneDrive,'Dayflow Backups')
const keyfile=path.join(process.env.LOCALAPPDATA,'Dayflow','recovery.key')
const quote=s=>'"'+s.replaceAll('"','""')+'"'
fs.mkdirSync(root,{recursive:true})
fs.mkdirSync(path.dirname(keyfile),{recursive:true})
if(!fs.existsSync(keyfile)){
 if(fs.readdirSync(root).some(f=>f.endsWith('.aes')))throw Error('Restore the original recovery.key')
 fs.writeFileSync(keyfile,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})
}
const key=Buffer.from(fs.readFileSync(keyfile,'utf8').trim(),'hex')
function read(data){
 const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
 decipher.setAuthTag(data.subarray(12,28))
 return gunzipSync(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]))
}
if(process.argv[2]==='restore-sql'){
 const sql=read(fs.readFileSync(process.argv[3]))
 fs.writeFileSync(process.argv[4],sql,{flag:'wx',mode:0o600})
 process.exit()
}
const db=await pool.connect()
try{
 await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
 const org=(await db.query('SELECT org FROM dayflow_identity')).rows[0].org
 if(org!=='dayflow')throw Error('Wrong database')
 const multi=(await db.query("SELECT to_regclass('public.workspaces') AS registry")).rows[0].registry
 const spaces=multi?(await db.query("SELECT workspace FROM public.workspaces ORDER BY workspace='public' DESC")).rows:[{workspace:'public'}]
 const output=['BEGIN;']
 let total=0
 if(multi){
  output.push('CREATE TABLE public.workspaces(workspace text PRIMARY KEY,name text NOT NULL,code text UNIQUE NOT NULL);','CREATE TABLE public.member_directory(email text PRIMARY KEY,workspace text NOT NULL);')
  output.push((await db.query("SELECT pg_get_functiondef('public.index_member()'::regprocedure) AS ddl")).rows[0].ddl+';')
 }
 for(const {workspace} of spaces){
 if(!/^(public|org_[0-9a-f]{24})$/.test(workspace))throw Error('Unexpected workspace')
 if(workspace!=='public')output.push('CREATE SCHEMA '+workspace+';')
 output.push('SET LOCAL search_path TO '+workspace+';')
 const tables=(await db.query("SELECT tablename FROM pg_tables WHERE schemaname=$1 ORDER BY tablename",[workspace])).rows
 total+=tables.length
 const sql=['BEGIN;',fs.readFileSync('ops/schema.sql','utf8')]
 const sequences=[]
 for(const {tablename:t} of tables){
  if(!/^[a-z_]+$/.test(t))throw Error('Unexpected table')
  if(['saas_auth','account_links','enrollments','reset_routes'].includes(t))continue
  const name=quote(t)
  const rows=await db.query('SELECT row_to_json(x)::text AS payload FROM '+quote(workspace)+'.'+name+' x')
  for(const {payload} of rows.rows){
   const hex=Buffer.from(payload).toString('hex')
   sql.push(`INSERT INTO ${name} SELECT * FROM json_populate_record(NULL::${name},convert_from(decode('${hex}','hex'),'UTF8')::json);`)
  }
  const seq=await db.query("SELECT pg_get_serial_sequence($2||'.'||$1,'id') AS seq FROM information_schema.columns WHERE table_schema=$2 AND table_name=$1 AND column_name='id'",[t,workspace])
  if(seq.rows[0]?.seq) sequences.push(`SELECT setval(pg_get_serial_sequence('${t}','id'),COALESCE(max(id),1),max(id) IS NOT NULL) FROM ${name};`)
 }

 const schema=sql[1]+(multi&&workspace==='public'?'\n'+fs.readFileSync('ops/platform.sql','utf8'):'')
 const order=Array.from(schema.matchAll(/CREATE TABLE IF NOT EXISTS\s+(\w+)/gi),m=>m[1])
 order.push('saas_subscriptions','saas_owners','saas_history','saas_recovery')
 const sorted=sql.slice(2).sort((a,b)=>order.indexOf(a.split(String.fromCharCode(34))[1])-order.indexOf(b.split(String.fromCharCode(34))[1]))
 output.push(schema,...sorted,...sequences)
 if(multi)output.push('CREATE TRIGGER index_member AFTER INSERT OR DELETE ON users FOR EACH ROW EXECUTE FUNCTION public.index_member();')
 }
 if(multi)output.push('SET LOCAL search_path TO public;',fs.readFileSync('ops/platform-init.sql','utf8'))
 await db.query('COMMIT')
 const source=Buffer.from([...output,'COMMIT;'].join('\n'))
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 const body=Buffer.concat([cipher.update(gzipSync(source)),cipher.final()])
 const file=path.join(root,'dayflow-'+new Date().toISOString().replaceAll(':','-')+'.sql.gz.aes')
 const temporary=file+'.partial'
 fs.writeFileSync(temporary,Buffer.concat([iv,cipher.getAuthTag(),body]),{flag:'wx',mode:0o600,flush:true})
 if(!read(fs.readFileSync(temporary)).equals(source))throw Error('Verification failed')
 fs.renameSync(temporary,file)
 if(multi&&(await db.query("SELECT to_regclass('public.saas_recovery') AS status")).rows[0].status){
  await db.query("INSERT INTO public.saas_recovery(verified,tables) VALUES(now(),$1) ON CONFLICT(singleton) DO UPDATE SET verified=excluded.verified,tables=excluded.tables",[total])
 }
 console.log('Verified',total,'tables',path.basename(file))
}finally{db.release();await pool.end()}
