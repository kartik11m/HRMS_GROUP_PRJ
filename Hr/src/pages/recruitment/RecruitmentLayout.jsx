import { NavLink, Routes, Route } from 'react-router-dom'
import Jobs from './Jobs'
import Applications from './Applications'
import Interviews from './Interviews'
import Offers from './Offers'

export default function RecruitmentLayout(){
 if(JSON.parse(localStorage.getItem('user')).role!=='Admin')return <Jobs/>
 return <>
  <nav className="hiring-tabs">
   <NavLink to="/recruitment" end>Jobs</NavLink>
   <NavLink to="/recruitment/applications">Applications</NavLink>
   <NavLink to="/recruitment/interviews">Interviews</NavLink>
   <NavLink to="/recruitment/offers">Offers</NavLink>
  </nav>
  <Routes>
   <Route index element={<Jobs/>}/>
   <Route path="applications" element={<Applications/>}/>
   <Route path="interviews" element={<Interviews/>}/>
   <Route path="offers" element={<Offers/>}/>
  </Routes>
 </>
}

