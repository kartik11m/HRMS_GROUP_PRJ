import {useEffect,useRef} from 'react'
import {X,MapPin,Briefcase,Wallet} from 'lucide-react'
import './hiring.css'

export function Modal({title,close,busy,error,children}){
 const ref=useRef(null)
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 return <dialog ref={ref} aria-labelledby="hire-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
 <div className="hire-row"><h2 id="hire-title">{title}</h2><button aria-label="Close" disabled={busy} onClick={close}><X/></button></div>
 {children}{error&&<p role="alert">{error}</p>}</dialog>
}
export function Job({job:j,children,expanded=false}){
 return <article className="hire-job"><h2>{j.title}</h2><div className="hire-meta">
 <span><MapPin/>{j.location||'Flexible'}</span>{j.experience&&<span><Briefcase/>{j.experience}</span>}{j.salary&&<span><Wallet/>{j.salary}</span>}</div>
 {j.description&&(expanded?<p>{j.description}</p>:<details><summary>Role details</summary><p>{j.description}</p></details>)}{children}</article>
}
export function Apply({submit,busy,internal=false}){
 return <form onSubmit={e=>{e.preventDefault();submit(new FormData(e.currentTarget))}}>
 {!internal&&<><label>Full name<input required name="name" autoComplete="name" maxLength={100}/></label><label>Email<input required name="email" autoComplete="email" type="email" maxLength={100}/></label></>}
 <label>Résumé · PDF up to 2 MB {internal&&'(optional)'}<input type="file" name="resume" accept="application/pdf" required={!internal}/></label>
 <label>Why this role? (optional)<textarea name="letter" maxLength={2500} rows="4"/></label>
 <small>By applying, you share your information with the hiring team. We’ll email you a private application link.</small>
 <button className="hire-main" disabled={busy}>{busy?'Submitting…':'Submit application'}</button></form>
}
export function Progress({a}){
 const stage=a.status.toLowerCase()
 return <div className="hire-stack"><strong>{a.title} · {stage}</strong>
 {a.meeting&&<article><h3>Interview · {new Date(a.meeting.date).toLocaleString()}</h3><p>{a.meeting.interviewer} · {a.meeting.location}</p></article>}
 {a.offer&&<article><h3>Offer · {a.offer.salary}</h3><p>Start date · {a.offer.start}</p><p>{a.offer.terms}</p></article>}</div>
}
