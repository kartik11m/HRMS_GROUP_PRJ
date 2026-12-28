import {fork} from 'node:child_process'
import {rootPool} from '../db/db.js'
export function scheduleArchives(){
 if(process.env.NODE_ENV!=='production'||!process.env.ARCHIVE_URL||!process.env.ARCHIVE_KEY)return
 let running=false
 async function check(){
  if(running)return
  running=true
  try{
   if((await rootPool.query("SELECT 1 FROM public.cloud_runs WHERE day=(now() AT TIME ZONE 'UTC')::date")).rowCount)return
   await new Promise((resolve,reject)=>{
    const job=fork(new URL('./offsite.mjs',import.meta.url),['cloud'],{timeout:480000,stdio:'ignore'})
    job.on('error',reject)
    job.on('exit',code=>code===0?resolve():reject(Error()))
   })
  }catch{console.error('Cloud backup failed. Will retry in 30 minutes.')}
  finally{running=false}
 }
 setTimeout(check,3000).unref()
 setInterval(check,1800000).unref()
}
