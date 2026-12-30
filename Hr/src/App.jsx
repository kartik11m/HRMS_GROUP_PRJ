import './App.css'
const Account=lazy(()=>import('./pages/Account'))
const Plans=lazy(()=>import('./pages/Plans'))
const Studio=lazy(()=>import('./pages/Studio'))
const Inbox=lazy(()=>import('./pages/Inbox'))
const Meetings=lazy(()=>import('./pages/Meetings'))
const Groups=lazy(()=>import('./pages/Groups'))
const HR=lazy(()=>import('./pages/HR'))
const Access=lazy(()=>import('./pages/Access'))

import { Routes, Route } from 'react-router-dom'
import ProtectedRoute from './components/auth/ProtectedRoute'
const Recognition=lazy(()=>import('./pages/Recognition'))
import Layout from './components/layout/Layout'
const EmployeesPage=lazy(()=>import('./pages/EmployeesPage'))
const ArchivedUsers=lazy(()=>import('./pages/ArchivedUsers'))
const Chat=lazy(()=>import('./pages/Chat'))
import Home from './pages/Home'
const SignUp=lazy(()=>import('./pages/SignUp'))
const Dashboard1=lazy(()=>import('./pages/Dashboard1'))
const ProfessionalEventsPage=lazy(()=>import('./pages/ProfessionalEventsPage'))
const Feed=lazy(()=>import('./pages/Feed'))
const Profile=lazy(()=>import('./pages/profile/Profile'))
import ProfileView from './components/Profile/ProfileView'
const Promotion=lazy(()=>import('./pages/Promotion'))
const AppreciationPage=lazy(()=>import('./pages/Appreciation'))
const CreateAppreciation=lazy(()=>import('./pages/CreateAppreciation'))
import LogPage from './pages/LogPage'
const Settings=lazy(()=>import('./pages/Settings'))
const ProfileFeed=lazy(()=>import('./pages/profile/ProfileFeed'))
const ProfileUploads=lazy(()=>import('./pages/profile/ProfileUploads'))
const ProfileLanguages=lazy(()=>import('./pages/profile/ProfileLanguages'))
const ProfileLocation=lazy(()=>import('./pages/profile/ProfileLocation'))
const ProfileFiles=lazy(()=>import('./pages/profile/ProfileFiles'))
const ProfileDisplay=lazy(()=>import('./pages/profile/ProfileDisplay'))
const ProfileDeleted=lazy(()=>import('./pages/profile/ProfileDeleted'))
const ProfileClearHistory=lazy(()=>import('./pages/profile/ProfileClearHistory'))
const ProfileExit=lazy(()=>import('./pages/profile/ProfileExit'))
const ProfileReferrals=lazy(()=>import('./pages/profile/ProfileReferrals'))
const CookiesPolicy=lazy(()=>import('./pages/CookiesPolicy'))
const PrivacyPolicy=lazy(()=>import('./pages/PrivacyPolicy'))
const Terms=lazy(()=>import('./pages/Terms'))
const Contact=lazy(()=>import('./pages/settings/Contact'))
const Feedback=lazy(()=>import('./pages/settings/Feedback'))
const RateApp=lazy(()=>import('./pages/RateApp'))
const RecruitmentLayout=lazy(()=>import('./pages/recruitment/RecruitmentLayout'))
const Development=lazy(()=>import('./pages/Development'))
const Automations=lazy(()=>import('./pages/Intelligence'))
const Exits=lazy(()=>import('./pages/Exits'))
const TasksAdmin=lazy(()=>import('./pages/admin/Tasks'))
const ProfileTasks=lazy(()=>import('./pages/profile/ProfileTasks'))
const RedemptionPage=lazy(()=>import('./pages/Redeem'))




import { useEffect,lazy,Suspense } from 'react';

const Careers=lazy(()=>import('./pages/recruitment/Careers'))
function App() {
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  return (
    <>
      <div>
        <Suspense fallback={<div className="day-loading" role="status">Loading Dayflow…</div>}><Routes>
          <Route path="/careers/:slug/:job?" element={<Careers/>}/><Route path="/account/:purpose" element={<Account/>}/>
          {['assistant','insights','branding'].map(page=><Route key={page} path={'/'+page} element={<ProtectedRoute><Layout><Studio key={page} page={page}/></Layout></ProtectedRoute>}/>)}
          <Route path="/subscription" element={<ProtectedRoute><Layout><Plans key="subscription"/></Layout></ProtectedRoute>}/>
          <Route path="/platform" element={<ProtectedRoute><Layout><Plans key="platform" platform/></Layout></ProtectedRoute>}/>
          <Route path="/inbox" element={<ProtectedRoute><Layout><Inbox/></Layout></ProtectedRoute>}/>
          <Route path="/meetings" element={<ProtectedRoute><Layout><Meetings/></Layout></ProtectedRoute>}/>
          <Route path="/groups" element={<ProtectedRoute><Layout><Groups/></Layout></ProtectedRoute>}/>
          <Route path="/hr" element={<ProtectedRoute><Layout><HR/></Layout></ProtectedRoute>}/>
          <Route path="/access" element={<ProtectedRoute><Layout><Access/></Layout></ProtectedRoute>}/>
          <Route path='/' element={<Home />} />
          <Route path="/home" element={<Home />} />
          <Route path="/login" element={<LogPage />} />
          <Route path="/Signup" element={<SignUp />} />
          <Route path="/dashboard" element={<ProtectedRoute><Layout><Dashboard1 /></Layout></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Layout><Profile /></Layout></ProtectedRoute>} />
          <Route path="/profile/:id" element={<ProtectedRoute><Layout><ProfileView /></Layout></ProtectedRoute>} />
          <Route path="/event" element={<ProtectedRoute><Layout><ProfessionalEventsPage /></Layout></ProtectedRoute>} />
          <Route path="/recognition" element={<ProtectedRoute><Layout><Recognition /></Layout></ProtectedRoute>} />
          <Route path="/feed" element={<ProtectedRoute><Layout><Feed /></Layout></ProtectedRoute>} />
          <Route path="/promotion" element={<ProtectedRoute><Layout><Promotion /></Layout></ProtectedRoute>} />
          <Route path="/redemption" element={<ProtectedRoute><Layout><RedemptionPage /></Layout></ProtectedRoute>} />
          <Route path='/employees' element={<ProtectedRoute><Layout><EmployeesPage /></Layout></ProtectedRoute>} />
          <Route path='/archived-users' element={<ProtectedRoute><Layout><ArchivedUsers /></Layout></ProtectedRoute>} />
          <Route path='/chat' element={<ProtectedRoute><Layout><Chat /></Layout></ProtectedRoute>} />
          <Route path='/settings' element={<ProtectedRoute><Layout><Settings /></Layout></ProtectedRoute>} />
          <Route path='/settings/rate' element={<ProtectedRoute><Layout><RateApp /></Layout></ProtectedRoute>} />
          <Route path='/settings/privacy' element={<ProtectedRoute><Layout><PrivacyPolicy /></Layout></ProtectedRoute>} />
          <Route path='/settings/terms' element={<ProtectedRoute><Layout><Terms /></Layout></ProtectedRoute>} />
          <Route path='/settings/cookies' element={<ProtectedRoute><Layout><CookiesPolicy /></Layout></ProtectedRoute>} />
          <Route path='/settings/contact' element={<ProtectedRoute><Layout><Contact /></Layout></ProtectedRoute>} />
          <Route path='/settings/feedback' element={<ProtectedRoute><Layout><Feedback /></Layout></ProtectedRoute>} />

          <Route path='/profile/feed' element={<ProtectedRoute><Layout><ProfileFeed /></Layout></ProtectedRoute>} />
          <Route path='/profile/uploads' element={<ProtectedRoute><Layout><ProfileUploads /></Layout></ProtectedRoute>} />
          <Route path='/profile/languages' element={<ProtectedRoute><Layout><ProfileLanguages /></Layout></ProtectedRoute>} />
          <Route path='/profile/location' element={<ProtectedRoute><Layout><ProfileLocation /></Layout></ProtectedRoute>} />
          <Route path='/profile/files' element={<ProtectedRoute><Layout><ProfileFiles /></Layout></ProtectedRoute>} />
          <Route path='/profile/display' element={<ProtectedRoute><Layout><ProfileDisplay /></Layout></ProtectedRoute>} />
          <Route path='/profile/deleted' element={<ProtectedRoute><Layout><ProfileDeleted /></Layout></ProtectedRoute>} />
          <Route path='/profile/clear-history' element={<ProtectedRoute><Layout><ProfileClearHistory /></Layout></ProtectedRoute>} />
          <Route path='/profile/exit' element={<ProtectedRoute><Layout><ProfileExit /></Layout></ProtectedRoute>} />
          <Route path='/profile/referrals' element={<ProtectedRoute><Layout><ProfileReferrals /></Layout></ProtectedRoute>} />

          <Route path="/recruitment/*" element={<ProtectedRoute><Layout><RecruitmentLayout /></Layout></ProtectedRoute>} />
          <Route path="/growth" element={<ProtectedRoute><Layout><Development page="growth"/></Layout></ProtectedRoute>} />
          <Route path="/wellbeing" element={<ProtectedRoute><Layout><Development page="wellbeing"/></Layout></ProtectedRoute>} />
          <Route path="/automations" element={<ProtectedRoute><Layout><Automations /></Layout></ProtectedRoute>} />
          <Route path="/exits" element={<ProtectedRoute><Layout><Exits /></Layout></ProtectedRoute>} />
          <Route path="/admin/tasks" element={<ProtectedRoute><Layout><TasksAdmin /></Layout></ProtectedRoute>} />
          <Route path="/profile/tasks" element={<ProtectedRoute><Layout><ProfileTasks /></Layout></ProtectedRoute>} />
          <Route path="/appreciation/new" element={<ProtectedRoute><Layout><CreateAppreciation /></Layout></ProtectedRoute>} />
          <Route path="/appreciation/:id" element={<ProtectedRoute><Layout><AppreciationPage /></Layout></ProtectedRoute>} />
        <Route path="*" element={<div className="day-loading"><a href="/">Page not found. Return to Dayflow</a></div>}/>
        </Routes></Suspense>
      </div>
    </>
  )
}

export default App
