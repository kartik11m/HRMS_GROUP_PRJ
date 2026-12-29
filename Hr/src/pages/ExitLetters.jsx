import {useState,useRef,useEffect} from 'react'
import {FileText,Mail,Download,CheckCircle2} from 'lucide-react'
import {Link} from 'react-router-dom'
import {api} from '../services/api'

export default function ExitLetters({e,reviewer,busy,ready,act}){
 const [sig,sign]=useState(''),[loading,set]=useState(false),[problem,warn]=useState('')
 const preview=useRef(),[url,display]=useState(''),[name,title]=useState('')
 const editable=e.state==='Approved',disabled=busy||loading
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
 async function view(type){
  set(true);warn('')
  try{
   const blob=await api('workspace/exits/'+e.id+'/'+type,{blob:true})
   display(URL.createObjectURL(blob));title(type+'-letter-'+e.id+'.pdf')
   preview.current.showModal()
  }catch(err){warn(err.message)}finally{set(false)}
 }
 async function upload(ev){
  const input=ev.target,file=input.files[0]
  sign('');warn('')
  if(!file)return
  set(true)
  try{
   if(!['image/png','image/jpeg'].includes(file.type)||file.size>3000000)throw Error()
   const img=await createImageBitmap(file),canvas=document.createElement('canvas')
   const ratio=Math.min(1,560/img.width,185/img.height)
   canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio))
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
   img.close()
   const png=canvas.toDataURL()
   if(png.length>65000)throw Error()
   sign(png)
  }catch{input.value='';warn('Use a smaller PNG or JPEG signature on a plain background (up to 3 MB).')}
  finally{set(false)}
 }
 function submit(ev){
  ev.preventDefault()
  const action=ev.nativeEvent.submitter?.value
  if(action)act(action,{...Object.fromEntries(new FormData(ev.currentTarget)),signature:sig})
 }
 return <section className="exit-letters">
 <h3>{e.signed?'✓':'03'} · Exit documents</h3>
 {problem&&<p role="alert">{problem}</p>}
 {e.signed?<><p>Authorized by {e.letters.signer} · {e.letters.title} · {e.letters.issued}</p>
 <div className="exit-row">{['experience','relieving'].map(type=><button disabled={disabled} key={type} onClick={()=>view(type)}><FileText size={17}/>{type==='experience'?'Experience':'Relieving'} PDF</button>)}</div></>:
 reviewer&&editable?<form onSubmit={submit}>
 <p>Check your <Link to="/branding">company logo and colors</Link> before signing. Without a logo, the letterhead uses the company initial. Signed PDFs are final.</p>
 <label>Signatory designation<input required name="title" maxLength={65} placeholder="HR Director"/></label>
 <label>Signature image (optional)<input type="file" accept="image/png,image/jpeg" onChange={upload}/></label>
 <div className="exit-sign">{sig?<img src={sig} alt="Signature preview"/>:JSON.parse(localStorage.user).fullname}</div>
 <label className="exit-authorize"><input type="checkbox" required name="authorized" value="yes"/>I am authorized to sign both letters using my {sig?'uploaded signature':'typed name'}.</label>
 {!ready&&<p>Complete handover and settlement, then sign on or after the last day.</p>}
 <button disabled={!ready||disabled} value="Issue letters">Sign & issue both PDFs</button></form>:
 <p>{editable?'Your administrator will issue the letters after clearance.':'This case closed before PDF signing was available.'}</p>}
 <dialog ref={preview} aria-label="Letter preview" onClose={()=>display('')}>
 <div className="exit-row"><a href={url} download={name}><Download size={16}/>Download PDF</a><button onClick={()=>preview.current.close()}>Close preview</button></div>
 {url&&<iframe title={name} src={url}/>}</dialog>
 {(editable||e.received)&&<><h3><Mail size={18}/> Personal email</h3>
 {e.destination&&<p>{e.destination} · {e.verified?'Verified':'Awaiting verification'}</p>}
 {e.received?<p role="status"><CheckCircle2 size={17}/>Receipt confirmed · {new Date(e.received).toLocaleString()}</p>:<>
 {!e.sent&&<details open={!e.verified}><summary>{e.verified?'Change personal email':'Verify a personal address'}</summary>
 <form onSubmit={submit}><input required aria-label="Personal email" type="email" name="email" maxLength={254} defaultValue={e.destination||''} placeholder="name@example.com"/>
 <button disabled={disabled} value="Code">{e.destination?'Send new code':'Send verification code'}</button></form></details>}
 {e.destination&&(!e.verified||e.sent)&&<form onSubmit={submit}>
 <label>{e.sent?'Receipt code from the email with both PDFs (7 days)':'Email verification code (20 minutes)'}<input required name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" placeholder="6-digit code"/></label>
 <button disabled={disabled} value={e.sent?'Receipt':'Verify'}>{e.sent?'Confirm receipt':'Verify address'}</button></form>}
 {reviewer&&e.signed&&e.verified&&<button disabled={disabled} onClick={()=>{if(confirm('Email both private PDFs to '+e.destination+'?'))act('Send')}}>{e.sent?'Resend both PDFs':'Email both PDFs'}</button>}
 <p>Account closure requires confirmation from the personal inbox.</p></>}
 {reviewer&&editable&&<button disabled={!ready||!e.received||disabled} onClick={()=>act('Close')}>Close account permanently</button>}</>}
 </section>
}
