import {useState,useEffect} from 'react'
import {Download,Trash2,RotateCcw,CloudUpload} from 'lucide-react'
import {Link,useLocation} from 'react-router-dom'
import {api} from '../../services/api'

export default function Documents(){
 const deleted=useLocation().pathname.endsWith('/deleted')
 const [files,setFiles]=useState(null)
 const [error,setError]=useState('')
 const [version,reload]=useState(0)
 const [busy,setBusy]=useState(false)
 useEffect(()=>{
  const c=new AbortController()
  api(deleted?'uploads/deleted':'uploads',{signal:c.signal}).then(setFiles).catch(e=>{if(!c.signal.aborted)setError(e.message)})
  return ()=>c.abort()
 },[deleted,version])
 async function act(file,download=false){
  setError('')
  setBusy(true)
  try{
   if(file instanceof File){
    if(file.size>8388608)throw Error('Choose a file under 8 MB.')
    const body=new FormData()
    body.append('file',file)
    await api('uploads',{method:'POST',body})
   }else{
    const name=encodeURIComponent(file)
    if(download){
     const link=document.createElement('a')
     link.href=URL.createObjectURL(await api('uploads/download/'+name,{blob:true}))
     link.download=file.slice(9)
     link.click()
     setTimeout(()=>URL.revokeObjectURL(link.href),5000)
     return
    }
    await api('uploads/'+(deleted?'restore/':'')+name,{method:deleted?'POST':'DELETE'})
   }
   reload(n=>n+1)
  }catch(e){setError(e.message)}
  finally{setBusy(false)}
 }
 return <div className="df-inner"><section className="df-card">
  <div className="df-heading"><h2>{deleted?'Recently deleted':'Private documents'}</h2><Link to={deleted?'/profile/files':'/profile/deleted'}>{deleted?'My files':'Recently deleted'}</Link></div>
  {!deleted&&<label className="upload-target"><CloudUpload/> Choose a file up to 8 MB<input disabled={busy} type="file" className="sr-only" onChange={e=>{if(e.target.files[0])act(e.target.files[0]);e.target.value=''}}/></label>}
  {error&&<p role="alert">{error}</p>}
  {files?.length===0&&<p>No files here.</p>}
  {files?.map(f=><div key={f.filename} className="line-item"><span>{f.filename.slice(9)}<small>{Math.ceil(f.size/1024)} KB · {new Date(f.deleted_at||f.created_at).toLocaleDateString()}</small></span>
   {!deleted&&<button disabled={busy} aria-label="Download" onClick={()=>act(f.filename,true)}><Download/></button>}
   <button disabled={busy} aria-label={deleted?'Restore':'Move to trash'} onClick={()=>act(f.filename)}>{deleted?<RotateCcw/>:<Trash2/>}</button>
  </div>)}
 </section></div>
}
