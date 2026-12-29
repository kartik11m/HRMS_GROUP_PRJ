import {readFileSync} from 'node:fs'
import {AsyncLocalStorage} from 'node:async_hooks'
import jwt from 'jsonwebtoken'
import {createHash} from 'node:crypto'
import pool,{rootPool} from './db.js'

const context=new AsyncLocalStorage()
export const tenant=()=>context.getStore()||'public'
export function scoped(name,callback){
 if(!/^(public|org_[a-f0-9]{24})$/.test(name))throw Error('Invalid workspace')
 return context.run(name,callback)
}
export const digest=s=>createHash('sha256').update(s).digest('hex')
export function tokenScope(token){
 const payload=jwt.verify(token,process.env.JWT_SECRET,{audience:process.env.ORG_ID||'local'})
 return payload.tenant||'public'
}
export async function routeTenant(req,res,next){
 try{
  const auth=req.get('authorization')
  if(auth?.startsWith('Bearer ')&&auth!=='Bearer null'){
   let name
   try{name=tokenScope(auth.slice(7))}catch{return res.status(401).json({message:'Please sign in again.'})}
   return scoped(name,next)
  }
  next()
 }catch(e){next(e)}
}
export async function byEmail(req,res,next){
 try{
  const email=String(req.body?.email||'').trim().toLowerCase()
  const {rows}=await rootPool.query('SELECT workspace FROM public.member_directory WHERE email=$1',[email])
  if(req.body)req.body.email=email
  scoped(rows[0]?.workspace||'public',next)
 }catch(e){next(e)}
}
export async function initDirectory(){
 await rootPool.query(`
 CREATE TABLE IF NOT EXISTS public.workspaces(
  workspace text primary key, name text not null, code text unique not null
 );
 CREATE TABLE IF NOT EXISTS public.member_directory(email text PRIMARY KEY,workspace text NOT NULL);
 CREATE TABLE IF NOT EXISTS public.enrollments(
  digest text PRIMARY KEY, email text NOT NULL, workspace text, company text, expires timestamptz NOT NULL, invite boolean DEFAULT false
 );
 CREATE TABLE IF NOT EXISTS public.reset_routes(digest text PRIMARY KEY,workspace text NOT NULL);
 CREATE OR REPLACE FUNCTION public.index_member() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN
 IF TG_OP='DELETE' THEN DELETE FROM public.member_directory WHERE email=lower(OLD.email) AND workspace=TG_TABLE_SCHEMA; RETURN OLD; END IF;
 INSERT INTO public.member_directory VALUES(lower(NEW.email),TG_TABLE_SCHEMA);
 RETURN NEW;
 END $$;
 CREATE OR REPLACE TRIGGER index_member AFTER INSERT OR DELETE ON public.users FOR EACH ROW EXECUTE FUNCTION public.index_member();
 INSERT INTO public.member_directory SELECT lower(email),'public' FROM public.users WHERE upper(status)<>'RESIGNED' ON CONFLICT DO NOTHING;
 INSERT INTO public.workspaces VALUES('public','Dayflow',encode(gen_random_bytes(16),'hex')) ON CONFLICT DO NOTHING;
 `.replace("encode(gen_random_bytes(16),'hex')","replace(gen_random_uuid()::text,'-','')"))

 const scripts=['platform.sql','platform-init.sql'].map(file=>readFileSync(new URL('../ops/'+file,import.meta.url),'utf8'))
 await rootPool.query(scripts.join('\n'))
 // Install the same additive tables for workspaces created before this release.
 const ddl=readFileSync(new URL('../ops/schema.sql',import.meta.url),'utf8').split('-- Workspace onboarding')[1]+readFileSync(new URL('../ops/alerts.sql',import.meta.url),'utf8')
 const {rows}=await rootPool.query('SELECT workspace FROM public.workspaces')
 for(const {workspace} of rows)await scoped(workspace,()=>pool.query(ddl))
}
