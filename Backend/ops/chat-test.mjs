import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import express from 'express'
import test from 'supertest'
const {PGlite}=createRequire(import.meta.url)(process.env.PGLITE_PATH||'@electric-sql/pglite')
process.env.DATABASE_URL='postgres://localhost/isolated'
const {rootPool}=await import('../db/db.js')
const {default:connect}=await import('../routes/connect.js')
const db=new PGlite()
const schema=readFileSync('ops/schema.sql','utf8')
await db.exec(schema+';'+schema.split('-- Workspace onboarding')[1]+readFileSync('ops/alerts.sql','utf8'))
await db.exec("INSERT INTO users(fullname,email,password) VALUES('Andy','a@example.org','x'),('Ben','b@example.org','x'),('Cara','c@example.org','x')")
const query=async(sql,args)=>{
 try{const r=await db.query(sql,args);return {...r,rowCount:r.affectedRows||r.rows.length}}
 catch(e){console.error(e.message);throw e}
}
rootPool.query=query
rootPool.connect=async()=>({query,release(){}})
const app=express()
app.use(express.json(),(req,res,next)=>{req.user={id:Number(req.get('member')),fullname:'Fixture'};next()},connect)
const client=test(app)
const post=(member,action,room,props={},code=200)=>client.post('/').set('member',String(member)).send({action,room,...props}).expect(code)
const view=async(member,path)=>(await client.get(path).set('member',String(member)).expect(200)).body
await post(1,'dmPost',2,{body:'test'})
const thread=await view(2,'/direct?room=1')
assert.equal(thread.rooms[0].unread,1)
assert.equal(thread.posts[0].body,'test')
await post(3,'dmReact',1,{id:1,reaction:'Love'},403)
await post(2,'dmEdit',1,{id:1,body:'other'},403)
assert.equal((await query("SELECT owner FROM inbox_items WHERE unique_key='dm:1' AND seen IS NULL")).rows[0].owner,2)
await post(1,'dmEdit',2,{id:1,body:'edited text'})
assert.equal((await view(2,'/direct?room=1&q=edited')).posts.length,1)
assert.equal((await view(2,'/direct?room=1&q=test')).posts.length,0)
await post(2,'dmRead',1,{id:1})
await post(2,'dmReact',1,{id:1,reaction:'Love'})
await post(2,'dmPost',1,{body:'reply',reply:1})
const {posts}=await view(1,'/direct?room=2')
assert.equal(posts[0].status,'read')
assert.equal(posts[0].reactions[0].reaction,'Love')
assert.equal(posts[1].quoted,'edited text')
assert.equal((await query("SELECT owner FROM inbox_items WHERE unique_key='dm:1' AND seen IS NULL")).rows.length,0)
await post(1,'dmRemove',2,{id:1})
assert.equal((await view(2,'/direct?room=1')).posts[1].quoted,null)
await post(1,'create',0,{name:'Launch',members:[2]})
await post(1,'post',1,{body:'group'})
await post(2,'manage',1,{name:'Invalid',members:[3]},403)
await post(1,'manage',1,{name:'Project',members:[3]})
assert.equal((await view(2,'/groups?room=1')).posts.length,0)
assert.equal((await view(3,'/groups?room=1')).rooms[0].preview,'group')
assert.equal((await view(1,'/direct?room=2&q=edited')).posts.length,0)
assert.equal((await query("SELECT owner FROM inbox_items WHERE link='/groups?room=1'")).rows[0].owner,3)
await post(2,'post',1,{body:'denied'},403)
await post(1,'leave',1)
assert.equal((await view(3,'/groups?room=1')).rooms[0].creator,3)
console.log('Messaging integration checks passed')
await db.close()
