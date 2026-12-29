import PDFDocument from 'pdfkit'
import {randomInt,createHmac} from 'node:crypto'
import {mailer,mailEnabled} from '../operations.js'
import pool from '../db/db.js'
import {tenant} from '../db/tenant.js'

const colors={Violet:'#5941BD',Ocean:'#126799',Forest:'#146B55',Berry:'#9D3264',Clay:'#984C31'}
const date=s=>new Date(s+'T12:00Z').toLocaleDateString('en-GB',{dateStyle:'long',timeZone:'UTC'})
const file=(type,id)=>type+'-letter-'+id+'.pdf'
function pdf(l,type,id,brand,signature){
 return new Promise((resolve,reject)=>{
  const d=new PDFDocument({size:'A4',margin:0,info:{Title:type+' letter',Author:l.company}})
  const buffers=[]
  d.on('data',b=>buffers.push(b)).on('error',reject).on('end',()=>resolve(Buffer.concat(buffers)))
  const accent=colors[brand.palette]||colors.Violet,ink='#1C2640',grey='#52607B'
  function line(text,x,y,size,color=ink,font='Helvetica',width=485){
   d.font(font).fontSize(size).fillColor(color)
   while(d.widthOfString(text)>width&&size>8)d.fontSize(--size)
   d.text(text,x,y,{width,lineBreak:false,ellipsis:true})
  }
  d.rect(0,0,596,8).fill(accent)
  if(brand.logo)d.image(Buffer.from(brand.logo.slice(22),'base64'),54,48,{fit:[55,55],align:'center',valign:'center'})
  else{
   d.roundedRect(54,48,52,52,12).fill(accent)
   line(l.company[0].toUpperCase(),70,61,24,'white','Helvetica-Bold')
  }
  line(l.company,122,55,22,ink,'Helvetica-Bold',415)
  line('HUMAN RESOURCES',123,84,9,accent,'Helvetica-Bold')
  d.rect(54,125,487,1).fill('#DDE2EF')
  line('REF   /   HR-'+id+'-'+type.slice(0,3).toUpperCase(),54,145,10,grey)
  line(date(l.issued),408,145,10,grey)
  line(type+' letter',54,201,32,accent,'Times-Bold')
  line('To whom it may concern,',54,271,13,ink,'Helvetica-Bold')
  const tenure=l.joined?' from '+date(l.joined):''
  const paragraphs=type==='Experience'?
   ['This is to certify that '+l.name+' was employed by '+l.company+' as '+l.job+tenure+' through '+date(l.last)+'.',
    'This letter confirms the position held and the period of employment recorded by our company. We thank '+l.name+' for their contribution and wish them success in their future endeavors.']:
   ['This confirms that '+l.name+' has completed the required handover for the position of '+l.job+' at '+l.company+'.',
    'Their last working day was '+date(l.last)+'. They have been relieved of their duties with effect from the close of business on that date.',
    'We appreciate their service and wish them well in their next role.']
  const body=paragraphs.join('\n\n'),opts={width:482,lineGap:5}
  d.font('Helvetica').fillColor(ink)
  let size=12
  while(d.fontSize(size).heightOfString(body,opts)>272&&size>8)size--
  if(d.heightOfString(body,opts)>272)throw Error('Letter too long')
  d.text(body,54,306,opts)
  line('For '+l.company,54,598,12,grey,'Helvetica-Bold')
  if(signature)d.image(Buffer.from(signature.slice(22),'base64'),54,623,{fit:[190,58]})
  else line(l.signer,54,644,23,accent,'Times-Italic',440)
  d.rect(54,688,214,1).fill('#CBD2E4')
  line(l.signer,54,702,13,ink,'Helvetica-Bold')
  line('Authorized signatory  /  '+l.title,54,722,11,grey)
  d.rect(54,776,487,1).fill('#DDE2EF')
  line(l.company,54,792,9,grey,'Helvetica',355)
  line('CONFIDENTIAL',468,792,9,accent,'Helvetica-Bold')
  d.end()
 })
}
export async function issue(query,e,user,b,check){
 check(b.authorized==='yes'&&typeof b.title==='string'&&b.title.trim()&&b.title.length<=65,'Confirm your authority and enter your designation.',400)
 const signature=b.signature||''
 if(signature){
  check(typeof signature==='string'&&signature.length<=65000&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(signature),'Use a small PNG signature.',400)
  const raw=Buffer.from(signature.slice(22),'base64')
  check(raw.length>32&&raw.subarray(0,16).toString('hex')==='89504e470d0a1a0a0000000d49484452'&&raw.readUInt32BE(16)<=600&&raw.readUInt32BE(20)<=240,'Invalid signature dimensions.',400)
 }
 const brand=(await query('SELECT palette,logo FROM workspace_brand LIMIT 1')).rows[0]||{}
 Object.assign(e.letters,{title:b.title.trim(),signerId:user.id})
 const [experience,relieving]=await Promise.all(['Experience','Relieving'].map(t=>pdf(e.letters,t,e.id,brand,signature)))
 const result=await query(`INSERT INTO exit_documents(request,experience,relieving) VALUES($1,$2,$3)
 ON CONFLICT(request) DO UPDATE SET experience=$2,relieving=$3 WHERE exit_documents.experience IS NULL RETURNING request`,[e.id,experience,relieving])
 check(result.rows.length,'These documents are already signed.')
}
const digest=(id,code)=>createHmac('sha256',process.env.JWT_SECRET).update([tenant(),id,code].join(':')).digest('hex')
export function documents(router){
 router.get('/:id/:type',async(req,res,next)=>{
  try{
   const {id,type}=req.params
   if(!/^\d{1,9}$/.test(id)||!['experience','relieving'].includes(type))return res.sendStatus(404)
   const {rows:[r]}=await pool.query('SELECT d.'+type+' AS pdf FROM exit_documents d JOIN staff_exits e ON e.id=d.request WHERE request=$1 AND (member=$2 OR $3)',[id,req.user.id,req.user.role==='Admin'])
   if(!r?.pdf)return res.sendStatus(404)
   res.type('application/pdf').set('Content-Disposition','inline; filename="'+file(type,id)+'"').send(Buffer.from(r.pdf))
  }catch(e){next(e)}
 })
 router.post('/delivery',async(req,res,next)=>{
  try{
   const {id,action,email,code}=req.body||{}
   const fail=message=>res.status(409).json({message})
   if(!Number.isSafeInteger(id))return res.sendStatus(400)
   const {rows:[r]}=await pool.query(`SELECT e.member,e.state,e.letters,u.email AS work,d.* FROM staff_exits e JOIN users u ON u.id=e.member LEFT JOIN exit_documents d ON d.request=e.id
    WHERE e.id=$1 AND (e.member=$2 OR $3)`,[id,req.user.id,req.user.role==='Admin'])
   if(!r||r.state!=='Approved'||r.received)return fail('Refresh this request before continuing.')
   const admin=req.user.role==='Admin'&&r.member!==req.user.id
   if(action==='Verify'||action==='Receipt'){
    const receipt=action==='Receipt'
    if(receipt!==!!r.sent||!r.challenge||typeof code!=='string')return fail('Request a new code.')
    const {rows:[ok]}=await pool.query(`UPDATE exit_documents SET attempts=attempts+1,
     verified=verified OR challenge=$2,received=CASE WHEN challenge=$2 AND sent IS NOT NULL THEN now() ELSE received END,
     challenge=CASE WHEN challenge=$2 THEN NULL ELSE challenge END
     WHERE request=$1 AND challenge=$3 AND attempts<5 AND requested>now()-interval '${receipt?'7 days':'20 minutes'}' RETURNING challenge`,[id,digest(id,code.trim()),r.challenge])
    if(!ok||ok.challenge)return fail('Invalid or expired code. Check the latest email or request a new one.')
   }else{
    const send=action==='Send'
    if(!send&&action!=='Code')return res.sendStatus(400)
    if(send&&(!admin||!r.verified||!r.experience))return fail('Verify the personal email and sign both letters first.')
    if(!send&&r.sent)return fail('The documents have already been sent.')
    const to=send?r.destination:String(email||'').trim().toLowerCase()
    if(to===r.work.toLowerCase()||to.length>254||!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(to))return fail('Enter a personal address different from the work email.')
    if(!mailEnabled()||process.env.MAIL_DISABLED==='true')return fail('Email delivery is unavailable. Contact your administrator.')
    const pin=String(randomInt(100000,1000000)),hash=digest(id,pin)
    const result=await pool.query(`INSERT INTO exit_documents(request,destination,challenge,requested) VALUES($1,$2,$3,now())
     ON CONFLICT(request) DO UPDATE SET destination=$2,challenge=$3,requested=now(),attempts=0,verified=$4
     WHERE exit_documents.received IS NULL AND (exit_documents.requested IS NULL OR exit_documents.requested<now()-interval '60 seconds' OR (exit_documents.challenge IS NULL AND $4))
     AND (CASE WHEN $4 THEN exit_documents.verified AND exit_documents.destination=$2 ELSE exit_documents.sent IS NULL END) RETURNING request`,[id,to,hash,send])
    if(!result.rows.length)return fail('Wait one minute and refresh before retrying.')
    try{
     await mailer().sendMail({from:process.env.SMTP_FROM,to,subject:send?'Your experience and relieving letters':'Verify your personal email for Dayflow',
      text:send?'Hello,\n\nAttached are your signed experience and relieving letters from '+r.letters.company+'. Please save both PDFs and confirm receipt in Dayflow under My exit. Your receipt code is '+pin+' (valid for 7 days).\n\nHuman Resources':
       'Your personal email verification code is '+pin+'. It expires in 20 minutes. Use it only for your employee exit request. If you did not request this, ignore this email.',
      attachments:send?['experience','relieving'].map(k=>({filename:file(k,id),content:Buffer.from(r[k]),contentType:'application/pdf'})):undefined})
    }catch{
     await pool.query('UPDATE exit_documents SET challenge=NULL WHERE request=$1 AND challenge=$2',[id,hash])
     return fail('Email delivery failed. Check the address and retry.')
    }
    if(send)await pool.query('UPDATE exit_documents SET sent=now() WHERE request=$1 AND challenge=$2',[id,hash])
   }
   await pool.query("INSERT INTO audit_events(actor,action,subject,details) VALUES($1,$2,$3,$4)",[req.user.id,'Exit mail · '+action,r.member,{caseId:id}])
   res.json({id})
  }catch(e){next(e)}
 })
}
