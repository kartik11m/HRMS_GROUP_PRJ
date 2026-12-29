import nodemailer from 'nodemailer'
export function mailEnabled(env=process.env){
 return Boolean(env.SMTP_FROM && (env.BREVO_API_KEY || (env.MAIL_DISABLED!=='true'&&env.SMTP_HOST&&env.SMTP_USER&&env.SMTP_PASS)))
}
export function mailer(){
 if(process.env.BREVO_API_KEY){
  const headers={'api-key':process.env.BREVO_API_KEY,'Content-Type':'application/json'}
  async function brevo(path,body){
   const response=await fetch('https://api.brevo.com/v3/'+path,{headers,method:body?'POST':'GET',body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
   if(!response.ok){
    const reason=await response.json().catch(()=>({}))
    const category=/IP address|unrecognised IP|unauthorized IP/i.test(reason.message||'')?'IP rejected':String(reason.code||'unknown').replace(/[^a-z_]/gi,'').slice(0,40)
    throw Object.assign(Error('Brevo HTTP '+response.status+' '+category),{statusCode:response.status})
   }
   return response.json()
  }
  return {
   async verify(){
    const result=await brevo('senders').catch(err=>{if(err.statusCode!==403)throw err;console.warn('Sender listing unavailable:',err.message);return null})
    if(!result)return
    const {senders}=result
    if(!senders.some(s=>s.email.toLowerCase()===process.env.SMTP_FROM?.toLowerCase()&&s.active))throw Error('Verify SMTP_FROM in Brevo')
   },
   sendMail({to,subject,text,replyTo,attachments}){
    return brevo('smtp/email',{sender:{name:'Dayflow',email:process.env.SMTP_FROM},to:[{email:to}],subject,textContent:text,attachment:attachments?.map(({filename,content})=>({name:filename,content:content.toString('base64')})),replyTo:replyTo?{email:replyTo}:undefined})
   }
  }
 }
 const {SMTP_HOST,SMTP_USER,SMTP_PASS,SMTP_PORT='587'}=process.env
 if(!SMTP_HOST||!SMTP_USER||!SMTP_PASS)throw Error('SMTP unavailable')
 return nodemailer.createTransport({host:SMTP_HOST,port:Number(SMTP_PORT),secure:SMTP_PORT==='465',requireTLS:true,auth:{user:SMTP_USER,pass:SMTP_PASS},connectionTimeout:8000,socketTimeout:15000})
}
export function validate(env){
 if(env.NODE_ENV!=='production')return
 for(const name of ['ORG_ID','DATABASE_URL','JWT_SECRET','FRONTEND_ORIGIN','METRICS_TOKEN'])
   if(!env[name])throw Error('Missing '+name)
 if(env.MAIL_DISABLED!=='true'&&!mailEnabled(env))throw Error('Missing mail configuration')
 if(!/^[a-z0-9-]{2,48}$/.test(env.ORG_ID)||env.JWT_SECRET.length<32||env.METRICS_TOKEN.length<32||env.LOCAL_MAIL==='1'||env.ALLOW_SIGNUP==='true'||!/^https:\/\//.test(env.FRONTEND_ORIGIN)||new URL(env.FRONTEND_ORIGIN).origin!==env.FRONTEND_ORIGIN)throw Error('Invalid production configuration')
}
export const health={requests:0,errors:0,seconds:0,draining:false,reminders:null,reminderFailures:0}
export function observe(app){
 let requests=0,errors=0,seconds=0
 app.get('/health/live',(req,res)=>res.json({alive:true}))
 app.get('/metrics',(req,res)=>{
  if(!process.env.METRICS_TOKEN||req.get('authorization')!=='Bearer '+process.env.METRICS_TOKEN)return res.sendStatus(403)
  res.type('text/plain').send(`dayflow_requests_total ${requests}\ndayflow_server_errors_total ${errors}\ndayflow_request_seconds_total ${seconds}\ndayflow_uptime_seconds ${process.uptime()}\n`)
 })
 app.use((req,res,next)=>{
  const start=performance.now()
  res.once('finish',()=>{
   requests++
   const elapsed=performance.now()-start
   seconds+=elapsed/1000
   if(res.statusCode>=500)errors++
   Object.assign(health,{requests,seconds,errors})
   if(res.statusCode>=500||elapsed>2000)console.warn(JSON.stringify({org:process.env.ORG_ID,status:res.statusCode,method:req.method,route:req.route?.path,ms:Math.round(elapsed)}))
  })
  next()
 })
}


