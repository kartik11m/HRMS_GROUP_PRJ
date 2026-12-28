import { useState, useEffect } from 'react'
import { Heart, Send, Trophy, Sparkles } from 'lucide-react'
const base=(import.meta.env.VITE_API_BASE||'http://localhost:3000')+'/api/'
async function request(path,payload){
 const r=await fetch(base+path,{
  method:payload?'POST':'GET',body:JSON.stringify(payload),
  headers:{Authorization:'Bearer '+localStorage.getItem('token'),'Content-Type':'application/json'}
 })
 const json=await r.json()
 if(!r.ok)throw Error(json.message||'Could not complete this request.')
 return json
}
export default function Recognition(){
 const me=JSON.parse(localStorage.getItem('user'))
 const [data,setData]=useState(null)
 const [message,notify]=useState('')
 const [busy,setBusy]=useState(false)
 async function load(){
  try{
   const [people,posts,leaders]=await Promise.all(['users','appreciations?source=recognition','appreciations/leaderboard'].map(path=>request(path)))
   setData({people:people.users,posts:posts.data,leaders:leaders.data})
  }catch{notify('Unable to load recognition. Please refresh.')}
 }
 useEffect(()=>{void load()},[])
 async function action(path,body,success){
  setBusy(true)
  notify('')
  try{
   await request(path,body)
   success?.()
   window.dispatchEvent(new Event('activity:updated'))
   await load()
  }catch(e){notify(e.message)}
  finally{setBusy(false)}
 }
 function send(e){
  e.preventDefault()
  const form=e.currentTarget
  const fields=Object.fromEntries(new FormData(form))
  if(!fields.message.trim())return notify('Write a message before sending.')
  action('appreciations',{...fields,recipient_id:Number(fields.recipient_id),title:fields.category+' appreciation',source:'recognition',points:0,emoji:'🎉'},()=>{
   form.reset()
   notify('Appreciation published.')
  })
 }
 function grant(id){
  const amount=Number(prompt('Points to grant'))
  if(Number.isSafeInteger(amount)&&amount>0)action('admin/users/'+id+'/points',{amount,reason:'Recognition'},()=>notify('Points granted.'))
 }
 if(!data)return <p role="status">{message||'Loading recognition…'}</p>
 const colleagues=data.people.filter(p=>p.id!==me.id)
 return <div className="praise">
  <div>
   <form onSubmit={send}>
    <h2><Sparkles/>Appreciate a colleague</h2>
    <div className="grid sm:grid-cols-2 gap-4">
     <label>Recipient<select required name="recipient_id"><option value="">Choose a colleague</option>
      {colleagues.map(p=><option key={p.id} value={p.id}>{p.fullname} · {p.email}</option>)}</select></label>
     <label>Category<select name="category">{['Teamwork','Leadership','Innovation','Outstanding performance'].map(c=><option key={c}>{c}</option>)}</select></label>
    </div>
    <label>Message<textarea name="message" rows="4" required maxLength={1500} placeholder="What did they do, and how did it help?"/></label>
    <div className="flex flex-wrap gap-3 items-center justify-between"><small>Visible to the team</small><button type="submit" disabled={busy||!colleagues.length}><Send size={16}/>Publish appreciation</button></div>
    <p role="status">{message}</p>
   </form>
   <section><h2>Recent recognition</h2>
    {!data.posts.length&&<p>No appreciations yet.</p>}
    {data.posts.map(p=><article key={p.id}>
     <strong>{p.sender_name} recognized {p.recipient_name}</strong>
     <small>{p.category} · {new Date(p.created_at).toLocaleDateString()}</small>
     <p>{p.message}</p>
     <button disabled={busy} aria-label="Like appreciation" aria-pressed={!!p.user_liked} onClick={()=>action('appreciations/'+p.id+'/like',{})}><Heart size={16} fill={p.user_liked?'currentColor':'none'}/>{p.likes_count}</button>
    </article>)}
   </section>
  </div>
  <div>
   <section><h2><Trophy/>Leaderboard</h2>
    {!data.leaders.length&&<p>Top recipients will appear here.</p>}
    {data.leaders.slice(0,10).map((p,i)=><article key={p.id}><strong>{i+1}. {p.name}</strong><small>{p.points} appreciation points</small></article>)}
   </section>
   {me.role==='Admin'&&<section><h2>Grant points</h2>{colleagues.map(p=><article key={p.id}>{p.fullname} · {p.points||0}<button disabled={busy} onClick={()=>grant(p.id)}>Grant points</button></article>)}</section>}
  </div>
 </div>
}
