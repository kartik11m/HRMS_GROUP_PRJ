import {attachCalls} from './routes/calls.js'
import {health} from './operations.js'
import {startReminders,signal} from './routes/reminders.js'
import {tenant,scoped,tokenScope} from './db/tenant.js'
import { migrateWorkspace } from './db/workspace.js'
import http from "http"; // server configuration
import app from "./app.js";
import "./db/db.js";
import { createUserTable } from "./models/user.model.js";
import { createBlacklistTable } from "./models/blacklistedTokens.js";
import {
    createAppreciationsTable,
    createLikesTable,
    createCommentsTable
} from "./models/appreciation.model.js";
import {
    createEmployeeOfMonthTable,
    createEmployeeOfMonthTeamTable
} from "./models/employeeOfMonth.model.js";
import { createMessagesTable, createMessage, getMessages, getRecentConversations } from "./models/message.model.js";
import { createJobsTable } from "./models/job.model.js";
import { createApplicationsTable } from "./models/application.model.js";
import { createOffersTable } from "./models/offer.model.js";
import { createInterviewsTable } from "./models/interview.model.js";
import { createEventTable } from "./models/event.model.js";
import { authMiddleware } from "./middleware/auth.middleware.js";
import { heartbeat } from "./controller/user.controller.js";
import { Server } from "socket.io";
import dotenv from "dotenv";
import net from "net";
dotenv.config();
const port = process.env.PORT || 3000;
const MAX_PORT_ATTEMPTS = 1;
const server = http.createServer(app);
// Initialize Socket.io (CORS configured to allow frontend origin and local dev)
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const corsOrigins = [FRONTEND_ORIGIN, process.env.NODE_ENV!=='production' && 'http://localhost:5173'].filter((v, i, a) => a.indexOf(v) === i);
const io = new Server(server, {
    cors: {
        origin: corsOrigins,
        methods: ["GET", "POST"],
        credentials: true,
    },
});
// Expose on global so other modules (controllers) can emit events without circular imports
const presence=new Map()
function usersOnline(){
 if(!presence.has(tenant()))presence.set(tenant(),new Map())
 return presence.get(tenant())
}
Object.defineProperty(global,'onlineUsers',{get:usersOnline})
global.dayflowSignal=(room,ids)=>{
 if(ids?.length===0)return
 io.to(ids?ids.map(id=>room+':inbox:'+id):room).emit('inbox:refresh')
}
global.closeEmployee=id=>io.in(tenant()+':inbox:'+id).disconnectSockets(true)
global.io={emit:(...args)=>io.to(tenant()).emit(...args)}
import pool from './db/db.js';
io.use(async (socket,next)=>{
    const req={header:()=> 'Bearer '+socket.handshake.auth.token}
    const res={status:()=>({json:()=>next(new Error('Sign in required'))})}
    try{socket.data.org=tokenScope(socket.handshake.auth.token)}catch{return next(Error('Sign in required'))}
    await scoped(socket.data.org,()=>authMiddleware(req,res,()=>{
        socket.data.userId=req.user.id
        socket.data.version=req.user.session_version
        next()
    }))
})
io.on("connection", (socket) => {
    const owner=socket.data.userId
    const room=socket.data.org
    socket.join(room)
    socket.join(room+':inbox:'+owner)
    const onlineUsers=scoped(room,usersOnline)
    const listen=(event,fn)=>socket.on(event,(...args)=>scoped(room,()=>fn(...args)))
    const check=setInterval(()=>{
        const req={header:()=> 'Bearer '+socket.handshake.auth.token}
        scoped(room,()=>authMiddleware(req,{status:()=>({json:()=>socket.disconnect(true)})},()=>{}))
    },30000)
    socket.once('disconnect',()=>clearInterval(check))
    socket.use(([event,data],next)=>{
        if(['user_connected','user_active','user_idle'].includes(event) && String(data)!==String(owner)) return
        next()
    })
    console.log(`User Connected: ${socket.id}`);
    attachCalls(socket)
    // Handle user login/online status
    listen("user_connected", async (userId) => {
        const idStr = String(userId); // Force string for consistency
        onlineUsers.set(idStr, socket.id);
        io.to(room).emit("online_users", Array.from(onlineUsers.keys()));
        // Update DB last_activity and check user status so we don't mark resigned users active
        try {
            await pool.query('UPDATE users SET last_activity = NOW() WHERE id = $1', [idStr]);
            const { rows } = await pool.query('SELECT status, last_activity, resigned_at FROM users WHERE id = $1', [idStr]);
            const row = rows[0] || {};
            const status = row.status ? row.status.toString().trim().toUpperCase() : null;
            const last = row.last_activity ? new Date(row.last_activity).toISOString() : new Date().toISOString();
            if (status === 'RESIGNED') {
                // If user is resigned, ensure they're not listed as online and broadcast resigned
                onlineUsers.delete(idStr);
                io.to(room).emit("online_users", Array.from(onlineUsers.keys()));
                const resignedAtIso = row.resigned_at ? new Date(row.resigned_at).toISOString() : null;
                io.to(room).emit('presence:update', { userId: idStr, status: 'RESIGNED', last_activity: resignedAtIso });
                if (process.env.NODE_ENV !== 'test') console.log(`User ${idStr} attempted connect but is resigned.`);
            } else {
                io.to(room).emit('presence:update', { userId: idStr, status: 'ACTIVE', last_activity: last });
                if (process.env.NODE_ENV !== 'test') console.log(`User ${idStr} is online. Total online: ${onlineUsers.size}`);
            }
        } catch (err) {
            console.warn('Failed to update last_activity on connect', err);
            io.to(room).emit('presence:update', { userId: idStr, status: 'ACTIVE', last_activity: new Date().toISOString() });
        }
    });
    // Handle idle notification (client became idle)
    listen('user_idle', (userId) => {
        try {
            const idStr = String(userId);
            // Broadcast IDLE state immediately; don't update DB so last_activity remains last active time
            io.to(room).emit('presence:update', { userId: idStr, status: 'IDLE', last_activity: null });
            if (process.env.NODE_ENV !== 'test') console.log(`User ${idStr} is idle.`);
        } catch (e) {
            console.warn('Error handling user_idle', e);
        }
    });
    // Handle client reporting it became active again (e.g., user moved mouse)
    listen('user_active', async (userId) => {
        try {
            const idStr = String(userId);
                // ensure they are marked online and update DB if not resigned
            const { rows: statusRows } = await pool.query('SELECT status FROM users WHERE id = $1', [idStr]);
            const status = statusRows[0] && statusRows[0].status ? statusRows[0].status.toString().trim().toUpperCase() : null;
            if (status === 'RESIGNED') {
                // If resigned, remove from online users map and broadcast resigned
                onlineUsers.delete(idStr);
                io.to(room).emit("online_users", Array.from(onlineUsers.keys()));
                const { rows: r } = await pool.query('SELECT resigned_at FROM users WHERE id = $1', [idStr]);
                const resignedAtIso = r[0] && r[0].resigned_at ? new Date(r[0].resigned_at).toISOString() : null;
                io.to(room).emit('presence:update', { userId: idStr, status: 'RESIGNED', last_activity: resignedAtIso });
                if (process.env.NODE_ENV !== 'test') console.log(`User ${idStr} attempted to become active but is resigned.`);
            } else {
                onlineUsers.set(idStr, socket.id);
                io.to(room).emit("online_users", Array.from(onlineUsers.keys()));
                // Update DB last_activity to NOW to reflect immediate activity
                await pool.query('UPDATE users SET last_activity = NOW() WHERE id = $1', [idStr]);
                const { rows } = await pool.query('SELECT last_activity FROM users WHERE id = $1', [idStr]);
                const last = rows[0] && rows[0].last_activity ? new Date(rows[0].last_activity).toISOString() : new Date().toISOString();
                io.to(room).emit('presence:update', { userId: idStr, status: 'ACTIVE', last_activity: last });
                if (process.env.NODE_ENV !== 'test') console.log(`User ${idStr} became active (user_active).`);
            }
        } catch (err) {
            console.warn('Failed to handle user_active', err);
        }
    });
    // Handle disconnects and mark users offline immediately
    listen('disconnect', () => {
        // Find any userIds mapped to this socket and remove them
        for (const [uid, sid] of onlineUsers.entries()) {
            if (sid === socket.id) {
                onlineUsers.delete(uid);
                io.to(room).emit("online_users", Array.from(onlineUsers.keys()));
                io.to(room).emit('presence:update', { userId: uid, status: 'INACTIVE', last_activity: null });
                if (process.env.NODE_ENV !== 'test') console.log(`User ${uid} disconnected. Total online: ${onlineUsers.size}`);
            }
        }
    });
    // Handle sending messages
    listen("send_message", async (data) => {
        if(!data || typeof data.message!=='string'||!data.message.trim()||!data.receiverId)return
        data.senderId=owner
        // Data expected: { senderId, receiverId, message, room, id (tempId) }
        // Save to DB
        try {
            if (data.senderId && data.receiverId) {
                const savedMsg = await createMessage(data.senderId, data.receiverId, data.message);
                // Normalize created_at to ISO (UTC) so clients can reliably convert to local time
                signal([Number(data.receiverId)])
                const createdAtIso = savedMsg.created_at ? new Date(savedMsg.created_at).toISOString() : new Date().toISOString();
                // Ack to Sender with Real ID and ISO timestamp
                socket.emit("message_sent", { tempId: data.id, id: savedMsg.id, created_at: createdAtIso });
                console.log(`📤 Server: Emitted message_sent to sender. TempID: ${data.id}, RealID: ${savedMsg.id}`);
                data.id = savedMsg.id; // Add DB id to data
                data.created_at = createdAtIso;
            }
        } catch (err) {
            console.error("Error saving message:", err);
              return socket.emit("send_failed",{id:data.id});
        }
        // Broadcast the message to everyone (simplest for now) or specific room
        // socket.broadcast.emit("receive_message", data);
        // BETTER: Send only to receiver
        const receiverSocketId = onlineUsers.get(String(data.receiverId));
        if (receiverSocketId) {
            io.to(receiverSocketId).emit("receive_message", { ...data, status: 'sent' });
        }
    });
    for (const status of ['read','delivered']) {
        listen('message_'+status,async data=>{
            try {
                const result=await pool.query("UPDATE messages SET status=$1 WHERE id=$2 AND receiver_id=$3 AND status!='read' RETURNING sender_id",[status,data.messageId,owner])
                if(status==='read'&&result.rowCount)signal([owner])
                const target=onlineUsers.get(String(result.rows[0]?.sender_id))
                if(target)io.to(target).emit("message_status_update",{id:data.messageId,status})
            }catch(err){console.warn("Receipt update failed",err.message)}
        })
    }
    listen("disconnect", () => {
        console.log("User Disconnected", socket.id);
        // Remove user from onlineUsers map efficiently
        for (const [userId, socketId] of onlineUsers.entries()) {
            if (socketId === socket.id) {
                onlineUsers.delete(userId);
                io.to(room).emit("online_users", Array.from(onlineUsers.keys()));
                console.log(`User ${userId} went offline.`);
                break;
            }
        }
    });
});
import { createMeeting, createMeetingTable, deleteMeeting, getMeetings } from "./models/meeting.model.js";
import { updateUserProfile } from "./models/user.model.js";
import { createTasksTable } from "./models/task.model.js";
import {
  createTaskController,
  getTasksController,
  updateTaskController,
  deleteTaskController,
  getTasksSummaryController
} from "./controller/task.controller.js";
// ... existing imports ...
// API to get Chat History
app.get("/api/messages/:user1/:user2", authMiddleware, async (req, res) => {
    try {
        const { user1, user2 } = req.params;
        if(Number(user1)!==req.user.id)return res.sendStatus(403);
        const messages = await getMessages(user1, user2);
        res.json(messages);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch messages" });
    }
});
// API for Message Actions (Edit/Delete)
app.put("/api/messages/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        const { message } = req.body;
        const { editMessage } = await import('./models/message.model.js');
        const updated = await editMessage(id, message, req.user.id);
        if(!updated)return res.sendStatus(404);
        const target=usersOnline().get(String(updated.receiver_id))
        if(target)io.to(target).emit('message_updated',{id:updated.id,text:updated.message})
        res.json(updated);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to edit message" });
    }
});
app.delete("/api/messages/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        const { deleteMessage } = await import('./models/message.model.js');
        const deleted = await deleteMessage(id, req.user.id);
        if(!deleted)return res.sendStatus(404);
        const target=usersOnline().get(String(deleted.receiver_id))
        if(target)io.to(target).emit('message_deleted',{id:deleted.id})
        res.json(deleted);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to delete message" });
    }
});
// API to get Recent Conversations
app.get("/api/chats/:userId", authMiddleware, async (req, res) => {
    try {
        const { userId } = req.params;
        if(Number(userId)!==req.user.id)return res.sendStatus(403);
        const recent = await getRecentConversations(userId);
        res.json(recent);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch recent chats" });
    }
});
// --- TASKS API ---
app.post("/api/tasks", authMiddleware, async (req, res) => {
    // create task (admin only)
    return await createTaskController(req, res);
});
app.get("/api/tasks", authMiddleware, async (req, res) => {
    // get tasks (admin sees all, regular users see assigned tasks)
    return await getTasksController(req, res);
});
app.put("/api/tasks/:id", authMiddleware, async (req, res) => {
    return await updateTaskController(req, res);
});
app.delete("/api/tasks/:id", authMiddleware, async (req, res) => {
    return await deleteTaskController(req, res);
});
app.get('/api/tasks/summary', authMiddleware, async (req, res) => {
  return await getTasksSummaryController(req, res);
});
// Heartbeat endpoint (user presence)
app.post('/api/users/heartbeat', authMiddleware, async (req, res) => {
  try {
    return await heartbeat(req, res);
  } catch (err) {
    console.error('Heartbeat route error', err);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});
// --------------------
// Initialize database tables
const initDb = async () => {
    await createUserTable();
    await createBlacklistTable();
    await createAppreciationsTable();
    await createLikesTable();
    await createCommentsTable();
    await createEmployeeOfMonthTable();
    await createEmployeeOfMonthTeamTable();
    await createJobsTable();
    await createApplicationsTable();
    await createInterviewsTable();
    await createOffersTable();
    await createMessagesTable();
    await createMeetingTable();
    await createTasksTable();
    await migrateWorkspace();
    // create points table
    try {
        const { createPointsTable } = await import('./models/points.model.js');
        await createPointsTable();
    } catch (err) {
        console.error('Error creating points table', err);
    }
    // create redemption tables
    try {
        const { createRedemptionTables } = await import('./models/redemption.model.js');
        await createRedemptionTables();
    } catch (err) {
        console.error('Error creating redemption tables', err);
    }
    // create promotions tables
    try {
        const { createPromotionsTable } = await import('./models/promotion.model.js');
        await createPromotionsTable();
    } catch (err) {
        console.error('Error creating promotions tables', err);
    }
    await createEventTable(); // Create events and event_attendees tables
    // create dashboard stats table
    try {
        const { createDashboardStatsTable } = await import('./models/dashboard.model.js');
        await createDashboardStatsTable();
    } catch (err) {
        console.error('Error creating dashboard stats table', err);
    }
};
if(process.env.AUTO_MIGRATE!=='false')await initDb();
if(process.env.NODE_ENV==='production'){
 const {mailer,mailEnabled}=await import('./operations.js')
 if(mailEnabled())await mailer().verify()
}
const startServer = async () => {
    const preferred = parseInt(port, 10);
    for (let p = preferred; p < preferred + MAX_PORT_ATTEMPTS; p++) {
        try {
            await new Promise((resolve, reject) => {
                const onListening = () => {
                    server.off('error', onError);
                    resolve();
                };
                const onError = (err) => {
                    server.off('listening', onListening);
                    reject(err);
                };
                server.once('listening', onListening);
                server.once('error', onError);
                server.listen(p, process.env.HOST);
            });
            console.log(`Server is running on port ${p}`);
            return;
        } catch (err) {
            if (err && err.code === 'EADDRINUSE') {
                console.warn(`Port ${p} is in use, trying next port...`);
                continue;
            } else {
                console.error('Error while trying to listen on port', p, err);
                process.exit(1);
            }
        }
    }
    console.error(`No available ports found in range ${preferred}-${preferred + MAX_PORT_ATTEMPTS - 1}.`);
    process.exit(1);
};
server.on('error', (err) => {
    console.error('Server error:', err);
});
if(process.env.MIGRATE_ONLY==='1'){await pool.end();process.exit(0)}
function drain(){
 if(health.draining)return
 health.draining=true
 const deadline=setTimeout(()=>process.exit(1),25000)
 deadline.unref()
 io.close(async()=>{
  await pool.end()
  clearTimeout(deadline)
  process.exit(0)
 })
}
process.once('SIGTERM',drain)
process.once('SIGINT',drain)
startReminders()
startServer().catch(err => {
    console.error('Failed to start server', err);
    process.exit(1);
});


