const test=require('node:test')
const assert=require('node:assert/strict')
const A=require('./agents')
const C=require('./connectors')
const {create,run}=require('./workspace')
async function setup(){
  const db=create(true),j=db.jobs[0],p=db.profile
  const act=(op,data)=>run(db,true,{op,id:j.id,token:A.snapshot(j,p),data},()=>{})
  await act('draft')
  await act('inspect')
  return {db,j,p,act}
}
test('source tracking parameters deduplicate, unknown dates remain blank',()=>{
  const db=create(false)
  const job={title:'Designer',company:'Test',source:'https://example.com/job/1'}
  assert.ok(A.add(db,job))
  assert.ok(!A.add(db,{...job,source:job.source+'?utm_source=a'}))
  assert.equal(db.jobs[0].date,'')
  assert.ok(db.jobs[0].found)
  assert.ok(A.relevant({goals:'designer'},job))
})
test('fit cites only actual lines and separates exclusions',()=>{
  const db=create(true),j=db.jobs.at(-1)
  const f=A.fit(j,db.profile)
  assert.equal(f.rows.at(-1).kind,'Dealbreaker')
  assert.equal(f.rows[1].kind,'Gap')
  assert.match(f.rows[1].why,/motion/)
  assert.ok(db.profile.resume.includes(f.rows[1].evidence))
  assert.equal(f.rows.at(-1).evidence,null)
  assert.ok(f.rows[0].evidence.includes('Figma'))
  assert.equal(A.fit({requirements:'Figma'},{resume:'I have no Figma experience'}).score,0)
})
test('unsupported edits, incorrect company and blank answers block approval',async()=>{
  const {j,p,act}=await setup()
  const bad={...j.draft,resume:'Invented claim',letter:'Dear wrong company',answers:['']}
  await act('save',bad)
  assert.match(j.issues.join(' '),/company/)
  assert.match(j.issues.join(' '),/Unanswered/)
  assert.match(j.issues.join(' '),/Unsupported/)
  await assert.rejects(act('approve'))
  assert.equal(j.stage,'drafted')
})
test('no submission before approval, no stale approval or edited draft',async()=>{
  const {j,p,act}=await setup()
  await assert.rejects(A.submit(j,p,C.demo,()=>{}))
  assert.throws(()=>A.approve(j,p,'old'))
  await act('approve')
  j.draft.resume+=' changed'
  await assert.rejects(A.submit(j,p,C.demo,()=>{}))
})
test('new question returns to review without sending',async()=>{
  const {j,p,act}=await setup()
  await act('approve')
  let sent=false
  await A.submit(j,p,{inspect:async()=>({...j.schema,fields:[...j.schema.fields,{name:'new'}]}),send:()=>{sent=true}},()=>{})
  assert.equal(sent,false)
  assert.equal(j.stage,'drafted')
  assert.equal(j.approval,undefined)
})
test('exact approved fields sent once and receipt persisted in job',async()=>{
  const {j,p,act}=await setup()
  await act('approve')
  const calls=[]
  const adapter={...C.demo,send:async(_,fields)=>{calls.push(fields);return 'OK'}}
  await A.submit(j,p,adapter,()=>assert.ok(j.pending))
  assert.deepEqual(calls[0].map(x=>x[1]),[p.name,p.email,j.draft.resume,j.draft.letter,...j.draft.answers])
  assert.equal(j.receipt.confirmation,'OK')
  await assert.rejects(A.submit(j,p,adapter,()=>{}))
  assert.equal(calls.length,1)
})
test('uncertain submissions are locked',async()=>{
  const {j,p,act}=await setup()
  await act('approve')
  await A.submit(j,p,{...C.demo,send:async()=>{throw Error()}},()=>{})
  assert.ok(j.pending)
  await assert.rejects(act('submit'))
})
test('profile updates invalidate active drafts and approvals',async()=>{
  const {db,j,p,act}=await setup()
  await act('approve')
  await run(db,false,{op:'profile',data:{...p,name:'Changed'}})
  assert.equal(j.stage,'found')
  assert.equal(j.approval,undefined)
  assert.equal(j.draft,undefined)
})
test('unconfigured form URLs fail closed',async()=>{
  await assert.rejects(C.real.inspect({apply:'https://disabled.invalid/job'}),/off/)
})
test('personal workspace imports, filters, analyzes and drafts offline',async()=>{
  const db=create(false)
  const p=create(true).profile
  await run(db,false,{op:'profile',data:p})
  const record={company:'Sample',title:'Senior Product Designer',source:'https://example.com/jobs/1',location:'Remote',requirements:'Figma\nAnimation',questions:'What is your notice period?'}
  await run(db,false,{op:'import',data:{records:JSON.stringify([record,record])}})
  assert.equal(db.jobs.length,1)
  const j=db.jobs[0]
  assert.ok(A.relevant(p,j))
  const act=op=>run(db,false,{op,id:j.id,token:A.snapshot(j,p)})
  await act('analyze')
  assert.equal(j.fit.score,50)
  await act('draft')
  assert.match(j.issues[0],/Unanswered/)
  await assert.rejects(act('approve'))
  await assert.rejects(act('submit'))
  assert.equal(j.stage,'drafted')
})
