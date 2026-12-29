import assert from 'node:assert/strict'

// Called only with a temporary loopback server and verified test accounts.
export async function verifyTasks(host,admin,worker,other){
 assert.equal(host,'http://127.0.0.1:45687')
 async function task(token,method,path,body,status=200){
  const r=await fetch(host+'/api/tasks'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
  assert.equal(r.status,status)
  const json=await r.json()
  if(status<300)assert.equal(json.success,true)
  return json.data
 }
 const record=await task(admin,'POST','',{title:'Review notes',assigned_to:3},201)
 assert.ok(record.id)
 assert.ok((await task(admin,'GET','')).some(t=>t.id===record.id))
 assert.ok(!(await task(other,'GET','?assignedTo=3')).some(t=>t.id===record.id))
 const path='/'+record.id
 await task(other,'PUT',path,{status:'completed'},403)
 assert.equal((await task(worker,'PUT',path,{status:'completed',percent_completed:100})).status,'completed')
 const certified=await task(admin,'PUT',path,{status:'completed'})
 assert.equal(certified.certified_by,1)
 assert.ok(certified.certified_at)
 const reopened=await task(worker,'PUT',path,{percent_completed:45})
 assert.equal(reopened.status,'in_progress')
 assert.equal(reopened.certified_at,null)
 await task(worker,'PUT',path,{assigned_to:1},403)
 const edited=await task(admin,'PUT',path,{title:'Check notes',due_date:'2030-01-01'})
 assert.equal(edited.title,'Check notes')
 assert.equal((await task(worker,'GET','')).find(t=>t.id===record.id).deadline,'2030-01-01')
 console.log('Task assignment, visibility, completion and certification passed')
}
