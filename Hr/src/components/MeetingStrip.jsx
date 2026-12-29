import {Link} from 'react-router-dom'
import {Video} from 'lucide-react'
import {useMeetings} from '../services/meetings'
import '../pages/meetings.css'
export default function MeetingStrip({day}){
 const [calls]=useMeetings()
 const c=calls?.find(v=>!day||new Date(v.starts).toLocaleDateString('sv-SE')===day)
 return <Link className="vc-strip" to={c?'/meetings?join='+c.id:'/meetings'}><Video/><span>{c?c.title:'Video meetings'}</span><small>{c?new Date(c.starts).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Meet or schedule →'}</small></Link>
}
