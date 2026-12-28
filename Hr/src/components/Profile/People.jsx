import {useState} from 'react'
import {Check,Copy} from 'lucide-react'
import './people.css'

export function Avatar({user}){
 const [failed,set]=useState('')
 return <span className="pp-avatar" data-tone={user.id%4}>
 {user.profile_picture&&user.profile_picture!==failed?<img src={user.profile_picture} alt="" onError={()=>set(user.profile_picture)}/>:
 user.fullname.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()}
 </span>
}

export function CopyEmail({email}){
 const [state,set]=useState('')
 async function copy(){
  try{await navigator.clipboard.writeText(email);set('Copied')}
  catch{set('Select the email to copy')}
  setTimeout(()=>set(''),2000)
 }
 return <button className="pp-copy" aria-label={'Copy email '+email} title="Copy email" onClick={copy}>{state==='Copied'?<Check/>:<Copy/>}<span role="status">{state}</span></button>
}

function Face({x,y,size,skin,hair,shirt,style}){
 return <g transform={'translate('+x+' '+y+') scale('+size+')'}><g className="pp-person">
 <rect x="-42" y="-65" width="84" height="96" rx="40" fill={hair}/>
 {style===1&&<circle cy="-62" cx="-7" r="26" fill={hair}/>}
 <path d="M-65 104Q-63 35-17 29H17Q63 35 65 104" fill={shirt}/>
 <path d="M-17 30Q0 69 17 30L12 30V8H-12V30Z" fill={skin}/>
 <circle r="8" cx="-31" cy="-8" fill={skin}/><circle r="8" cx="31" cy="-8" fill={skin}/>
 <rect x="-31" y="-51" width="62" height="74" rx="29" fill={skin}/>
 <path d={style===2?'M-34-14Q-46-71 3-66Q45-65 34-21L19-42Q0-20-34-34Z':'M-33-12Q-48-65 0-63Q45-63 34-21Q6-21-8-46Q-11-27-33-12Z'} fill={hair}/>
 <g fill="none" stroke="#362341" strokeWidth="3.5" strokeLinecap="round"><path d="M-12-14v3M12-14v3M-6 2Q0 9 6 2"/>
 {style===2&&<><circle cx="-13" cy="-12" r="11"/><circle cx="13" cy="-12" r="11"/><path d="M-2-12h4"/></>}</g>
 <path d="M-27 34Q0 76 27 34" fill="none" stroke="white" strokeOpacity=".5" strokeWidth="4"/>
 </g></g>
}
export function TeamArt(){
 return <svg viewBox="0 0 380 184" className="pp-art" aria-hidden="true">
 <circle cx="190" cy="187" r="175" fill="#ffffff49"/><circle cx="190" cy="187" r="146" fill="none" stroke="white"/>
 <Face x={86} y={123} size={.93} skin="#ac6247" hair="#302346" shirt="#ff8663" style={1}/>
 <Face x={288} y={124} size={.95} skin="#ffb99c" hair="#843741" shirt="#139f93" style={0}/>
 <Face x={185} y={94} size={1.19} skin="#d5875d" hair="#2e254c" shirt="#7254da" style={2}/>
 <g className="pp-twinkle" fill="#ffab37"><path d="M31 39q2 15 14 17-12 1-14 17-2-16-14-17 12-2 14-17M336 23q2 15 14 17-12 1-14 17-2-16-14-17 12-2 14-17"/>
 <path fill="#ff6686" d="M269 45C238 22 261 13 269 25C279 13 298 24 269 45"/></g></svg>
}
