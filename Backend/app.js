import {webhook} from './routes/billing.js'
import {scheduleArchives} from './ops/cloud.js'
import {routeTenant,byEmail,initDirectory,tenant} from './db/tenant.js'
import enrollment from './routes/enrollment.js'
import {health,validate,observe,mailer,mailEnabled} from './operations.js'
import {bindOrganization} from './db/db.js'
import express from "express";
import cors from "cors";
import lmsRoutes from "./routes/lms.routes.js";
import userRoutes from "./routes/user.routes.js";
import appreciationRoutes from "./routes/appreciation.routes.js";
import employeeOfMonthRoutes from "./routes/employeeOfMonth.routes.js";
import jobRoutes from "./routes/job.routes.js";
import applicationRoutes from "./routes/application.routes.js";
import interviewRoutes from "./routes/interview.routes.js";
import offerRoutes from "./routes/offer.routes.js";
import { initDb } from "./db/initDb.js";
import meetingRoutes from "./routes/meeting.routes.js";
import eventRoutes from "./routes/event.routes.js";
import workspace from './routes/workspace.js'
import account,{limit} from './routes/account.js'
import pool from './db/db.js'
import {authenticate,authorizeRoles} from './middleware/auth.middleware.js'
import {randomBytes} from 'node:crypto'
if(process.env.RENDER_EXTERNAL_URL)process.env.FRONTEND_ORIGIN=process.env.RENDER_EXTERNAL_URL
validate(process.env)
await bindOrganization()
const app = express()
app.use((req,res,next)=>{
 res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store',
  'Permissions-Policy':'camera=(self), microphone=(self), display-capture=(self), geolocation=()',
  'X-Frame-Options':'SAMEORIGIN',
  'Content-Security-Policy':"base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self'"})
 if(process.env.NODE_ENV==='production')res.set('Strict-Transport-Security','max-age=31536000')
 next()
})
observe(app)
app.get('/api/organization',(req,res)=>res.json({name:process.env.ORG_NAME||process.env.ORG_ID||'Dayflow',signup:true}))
app.disable('x-powered-by')
app.set('json replacer',(key,value)=>['password','password_hash','session_version'].includes(key)?undefined:value)
if(!process.env.JWT_SECRET){
  if(process.env.NODE_ENV==='production')throw Error('JWT_SECRET required')
  process.env.JWT_SECRET=randomBytes(32).toString('hex')
}
app.get('/health/ready',async(req,res)=>{
  if(health.draining)return res.status(503).json({ready:false})
  try{
   const check=await pool.query("SELECT u.session_version FROM public.saas_overview s LEFT JOIN public.users u ON false WHERE s.workspace='public'")
   if(!check.rowCount)throw Error('Workspace unavailable')
   res.json({ready:true})
  }
  catch{res.status(503).json({ready:false})}
})
// CORS + Private Network Access (PNA) handling
// Allow requests from the frontend origin (deploy + local dev) and handle preflight PNA checks.
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const allowedOrigins = [FRONTEND_ORIGIN, process.env.NODE_ENV!=='production' && 'http://localhost:5173'].filter(Boolean);
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Platform-Ticket, Access-Control-Request-Private-Network, X-Requested-With');
  }
  // Handle PNA preflight
  if (req.method === 'OPTIONS') {
    if (allowedOrigins.includes(origin) && req.headers['access-control-request-private-network'] === 'true') {
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    return res.sendStatus(204);
  }
  next();
});
import planner from './routes/planner.js';
app.post('/api/billing/webhook',express.raw({type:'application/json'}),webhook)
app.use('/api',routeTenant)
app.use(['/api/tasks','/api/appreciations','/api/workspace/hr','/api/workspace/people/documents','/api/messages'],(req,res,next)=>{
 const room=tenant()
 if(['POST','PATCH','PUT','DELETE'].includes(req.method))res.once('finish',()=>{
  if(req.user&&res.statusCode<300)global.dayflowSignal?.(room)
 })
 next()
})
app.use('/api/planner', express.json({limit:'2mb'}), planner);
app.use(express.json());
app.use(['/api/users/login','/api/users/signup','/api/users/upload-profile'],limit)
app.use('/api/users/login',byEmail)
app.use('/api/account/request/reset',byEmail)
app.use('/api/enroll',enrollment)
app.use('/api/account',account)
app.use('/api/workspace',workspace)
app.use('/api', (req,res,next)=>{
  if(!['GET','OPTIONS'].includes(req.method))res.once('finish',()=>{
    if(req.user && res.statusCode<300 && !req.path.endsWith('/heartbeat'))
      pool.query('INSERT INTO audit_events(actor,action) VALUES($1,$2)',[req.user.id,req.method+' '+req.originalUrl.split('?')[0].slice(0,120)]).catch(()=>console.error('Audit write failed'))
  })
  next()
})
app.use(express.urlencoded({ extended: true }));
import {createUserTable} from './models/user.model.js'
if(process.env.AUTO_MIGRATE!=='false'){
await createUserTable()
await initDb();
}
await initDirectory()
scheduleArchives()
app.use("/api/lms", lmsRoutes);
app.use("/api/users", userRoutes);
app.use("/api/appreciations", authenticate, appreciationRoutes);
app.use("/api/employee-of-month", employeeOfMonthRoutes);

import hiring from './routes/hiring.js'
app.use('/api',hiring)
app.use("/api/jobs", jobRoutes);
app.use("/api", applicationRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/offers", offerRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/events", eventRoutes);
// activities
import activitiesRoutes from './routes/activities.routes.js';
app.use('/api/activities',authenticate, activitiesRoutes);
// Serve static files
app.use('/assets/uploads',async(req,res,next)=>{
  if(!/^\/[a-zA-Z0-9_.-]+\.(png|jpeg|jpg|gif)$/i.test(req.path))return res.sendStatus(404)
  try{
    const found=await pool.query("SELECT 1 FROM users WHERE right(profile_picture,length($1::text))=$1 LIMIT 1",['/assets/uploads'+req.path])
    if(!found.rowCount)return res.sendStatus(404)
    next()
  }catch{res.sendStatus(503)}
})
app.use('/assets', express.static('assets'));
// uploads routes (file management)
import uploadsRoutes from './routes/uploads.routes.js';
app.use('/api/uploads', uploadsRoutes);
// Redemption routes
import redeemRoutes from './routes/redeem.routes.js';
app.use('/api/redeem', redeemRoutes);
// Promotions routes
import promotionRoutes from './routes/promotion.routes.js';
app.use('/api/promotions', promotionRoutes);
// Dashboard routes
import dashboardRoutes from './routes/dashboard.routes.js';
app.use('/api/dashboard', authenticate,authorizeRoles('Admin'),dashboardRoutes);
if(process.env.SERVE_WEB==='true'){
 const path=await import('node:path')
 const web=path.resolve('../Hr/dist')
 app.use(express.static(web))
 app.get(/^\/(?!api(?:\/|$)|assets\/|health\/|metrics|socket\.io).*/, (req,res)=>res.sendFile(path.join(web,'index.html')))
}
app.get("/", (req, res) => {
    res.send("Hello World");
});
// admin routes (grant points)
import adminRoutes from './routes/admin.routes.js';
app.use('/api/admin', adminRoutes);
// Lightweight contact endpoint — replace with real mailer/service as needed

app.post('/api/contact', limit, async (req, res) => {
    try {
        const { name, email, message } = req.body;
        if (!name || !email || !message) {
            return res.status(400).json({ error: 'Missing fields' });
        }
        // If SMTP configured, send mail
        if(!mailEnabled())return res.status(503).json({message:'Mail delivery unavailable'})
        {
            const transporter=mailer();
            const to = process.env.CONTACT_TO || process.env.SMTP_FROM;
            await transporter.sendMail({
                from: process.env.SMTP_FROM, replyTo:email,
                to,
                subject: `Contact form: ${name}`,
                text: message,
            });
        }
        return res.status(201).json({ success: true, message: 'Received' });
    } catch (err) {
        console.error('Contact error', err);
        return res.status(500).json({ error: 'Server error' });
    }
});
// Lightweight feedback endpoint
app.post('/api/feedback', limit, async (req, res) => {
    try {
        const { rating, comment } = req.body;
        if (!rating) return res.status(400).json({ error: 'Rating required' });
        // If SMTP configured, send a notification email
        if(!mailEnabled())return res.status(503).json({message:'Mail delivery unavailable'})
        {
            const transporter=mailer();
            const to = process.env.FEEDBACK_TO || process.env.SMTP_FROM;
            await transporter.sendMail({
                from: process.env.SMTP_FROM,
                to,
                subject: `New feedback: ${rating} stars`,
                text: `${comment || ''}`,
            });
        }
        // TODO: persist or forward to service
        return res.status(201).json({ success: true });
    } catch (err) {
        console.error('Feedback error', err);
        return res.status(500).json({ error: 'Server error' });
    }
});
app.use((err,req,res,next)=>{
 if(res.headersSent)return next(err)
 const status=err.code==='LIMIT_FILE_SIZE'?413:err.status||500
 res.status(status).json({message:status===413?'File or request too large.':'Could not process request.'})
})
export default app;
