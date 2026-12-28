import Milestones from '../components/Feed/Milestones'
import {useNavigate} from 'react-router-dom'
export default function Promotion(){
 const navigate=useNavigate()
 return <Milestones back={()=>navigate('/feed')}/>
}
