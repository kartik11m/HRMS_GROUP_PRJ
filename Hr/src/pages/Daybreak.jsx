import {Link} from 'react-router-dom'
import {ArrowRight,CalendarDays,Clock3,ListChecks,Sunrise} from 'lucide-react'

function Landscape(){
 return <svg aria-hidden="true" viewBox="0 0 480 265" className="db-sky" preserveAspectRatio="xMaxYMax slice">
 <defs>
 <linearGradient id="dbsky" x2="0" y2="1"><stop stopColor="#c0b1ff"/><stop offset=".63" stopColor="#ffd4bb"/><stop offset="1" stopColor="#fff4c8"/></linearGradient>
 <linearGradient id="dbfade"><stop stopColor="#eeeaff"/><stop offset=".56" stopColor="#eeeaff" stopOpacity="0"/></linearGradient>
 <linearGradient id="dbsilk" x2=".8" y2="1"><stop stopColor="#ff917d"/><stop offset="1" stopColor="#e04073"/></linearGradient>
 <g id="dbair">
 <path stroke="#76415a" strokeWidth="2" d="M-12 47L-6 68M12 47L6 68"/>
 <path fill="#944547" d="M-10 61H10L8 74H-8Z"/>
 <path fill="#ffc66b" d="M-11 60H11V65H-11Z"/>
 <path fill="url(#dbsilk)" d="M-11 52C-21 34-49 18-49-9A49 47 0 0 1 49-9C49 18 21 34 11 52Z"/>
 <path fill="#fff4cf" d="M-6 52C-14 27-32 11-32-11Q-32-54 0-56Q32-54 32-11C32 11 14 27 6 52Z"/>
 <path fill="url(#dbsilk)" d="M-3 52C-7 27-12 11-12-11Q-12-55 0-56Q12-55 12-11C12 11 7 27 3 52Z"/>
 <rect x="-12" y="48" width="24" height="6" rx="3" fill="#9d385b"/>
 </g></defs>
 <rect width="480" height="265" fill="url(#dbsky)"/>
 <circle cx="372" cy="154" r="71" fill="#ffefcb" opacity=".38"/><circle cx="372" cy="154" r="51" fill="#fff6d8"/>
 <path fill="#fff" opacity=".6" d="M368 58l23-4q10-13 22-7 17-23 38 4l29 7ZM100 104l34-4q11-16 26-9 20-32 49 5l26 8Z"/>
 <path fill="#c49bce" d="M0 191L158 107l64 49 54-19 65 48 74-45 65 33v92H0Z"/>
 <path fill="#9279cc" d="M0 194L143 150l88 37 75-20 55 30 119-71v139H0Z"/>
 <path fill="#6555ad" d="M0 214l189-53 131 60 160-54v98H0Z"/>
 <path fill="#ffd1ad" d="M251 205h176l-106 18 69 9-50 11 48 22H120Z"/>
 <path fill="#ee9da2" d="M260 212h121l-70 5 43 4-112 6Z"/>
 <path fill="#44347e" d="M0 184Q184 151 312 238l-88 27H0ZM480 176L343 239l-57 26h194Z"/>
 <g fill="#302269">{Array.from({length:18},(_,i)=><path key={i} transform={'translate('+(357+i*8)+' '+(249-i*2)+') scale('+(.3+i%4*.15+i/56)+')'} d="M0-68L-11-36H-6L-17-15H-11L-22 0H22L11-15H17L6-36H11Z"/>)}</g>
 <path fill="#302269" d="M282 265L480 203v62Z"/>
 <rect width="480" height="265" fill="url(#dbfade)"/>
 <g transform="translate(280 93)"><g className="db-float"><use href="#dbair"/></g></g>
 <path d="M368 83q7 0 10 5 4-7 12-7m7-10q6 0 8 4 3-5 9-5" stroke="#574580" strokeWidth="2" fill="none" strokeLinecap="round"/>
 </svg>
}

export default function Daybreak({me,date,steps,open,tagline,complete,count,company}){
 const next=steps.find(step=>!step[0])
 const done=steps.filter(step=>step[0]).length
 const pct=next?done/steps.length:count?complete/count:0
 const path=next?next[2]:'Task progress'
 const Action=path.startsWith('/')?Link:'button'
 return <div className="db-top">
 <section className="db-welcome"><Landscape/>
 <div><small><Sunrise size={17}/>{new Date(date+'T12:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</small>
 <h1>Welcome, {me.fullname.trim().split(/\s+/)[0]}</h1>
 <p>{tagline||company+' · '+me.role+' workspace'}</p>
 <div className="db-actions"><button onClick={()=>open('My attendance')}><Clock3/>{me.departure?'Attendance':me.arrival?'Check out':'Check in'}</button><Link to="/home"><CalendarDays/>Planner</Link></div></div></section>
 <section className="db-next">
 <h2>{next?'Workspace setup':'Task progress'}</h2>
 <div><span className="db-circle" style={{'--progress':Math.round(pct*360)+'deg'}}><strong>{Math.round(pct*100)}%</strong></span>
 <span>{next?done+' of '+steps.length+' steps':count?complete+' of '+count+' tasks':'No assignments'}<small>{next?'Next up · '+next[1]:count?count-complete+' still open':'Your queue is clear'}</small></span></div>
 <Action {...(Action===Link?{to:path}:{onClick:()=>open(path)})}>{next?'Continue setup':'View progress'}<ArrowRight size={17}/></Action>
 {next&&<button aria-label="View all setup steps" className="db-list" onClick={()=>open('Setup checklist')}><ListChecks size={19}/></button>}
 </section></div>
}
