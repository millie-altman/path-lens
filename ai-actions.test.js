const {test}=require('node:test')
const assert=require('node:assert/strict')
const {controller,build,applyResult}=require('./ai-actions')
const {create,run}=require('./workspace')
const A=require('./agents')
test('search skips saved jobs across boards and repeated results without touching drafts',()=>{
  const db=create(false)
  const saved={company:'Example Inc.',title:'Senior AI Developer',location:'Springfield, IL',source:'https://redirect.example/abc',description:'Original description'}
  A.add(db,saved)
  Object.assign(db.jobs[0],{stage:'drafted',draft:{resume:'Keep this'}})
  const original=structuredClone(db.jobs[0])
  const mirror={company:'EXAMPLE',title:'Sr. AI Developer (Hybrid)',location:'Springfield, Illinois, USA',description:'Different summary',source:'https://careers.example/jobs/42'}
  const another={...mirror,location:'Madison, WI',source:'https://careers.example/jobs/43'}
  const jobs=[mirror,another,{...another,source:'https://other.example/abc'}, {...saved,location:'',source:'https://other.example/xyz'}]
  const plan={step:'search',mode:'fixture'}
  const result={data:{jobs},urls:jobs.map(j=>j.source)}
  assert.match(applyResult(db,plan,result).message,/1 new job. 3 duplicates skipped/)
  assert.match(applyResult(db,plan,result).message,/0 new jobs. 4 duplicates skipped/)
  assert.equal(db.jobs.length,2)
  assert.deepEqual(db.jobs[1],original)
})
test('configured sources skip existing jobs across all stages',async t=>{
  const connectors=require('./connectors')
  const db=create(true)
  const before=structuredClone(db.jobs)
  t.mock.method(connectors,'allowed',()=>['https://example.test'])
  t.mock.method(connectors,'search',async()=>({jobs:before.map(j=>({...j,source:'https://example.test/'+j.id,description:'Updated summary'})),notes:[]}))
  const result=await run(db,false,{op:'search'})
  assert.equal(result.message,'0 new jobs. 5 duplicates skipped.')
  assert.deepEqual(db.jobs,before)
})
test('search respects different requisitions, employers and levels while ignoring tracking and application links',()=>{
  const db=create(false)
  const job={company:'Example',title:'Analyst I',location:'Remote, US',source:'https://jobs.lever.co/example/one',apply:'https://careers.example/apply/123'}
  A.add(db,job)
  const add=changes=>A.add(db,{...job,apply:'',...changes},{search:true})
  assert.equal(add({source:job.source+'/apply/?lever-source=feed#apply'}),false)
  assert.equal(add({source:job.apply+'/?utm_source=board',title:'Other wording'}),false)
  assert.equal(add({source:'https://board.example/abc',location:'United States, any location'}),false)
  assert.equal(add({source:'https://jobs.lever.co/example/two'}),true)
  assert.equal(add({source:'https://board.example/def',title:'Analyst II'}),true)
  assert.equal(add({source:'https://board.example/ghi',company:'Other'}),true)
})
function fixture(){
  const db=create(true),j=db.jobs[0],ai=controller()
  const prep=(step,query='Designer')=>ai.prepare(db,true,{id:j.id,data:{step,query}})
  const send=ticket=>ai.execute(db,true,{id:j.id,data:{ticket}},()=>db.rev++)
  return {db,j,prep,send,ai}
}
test('every AI step requires its own confirmation and never sends in demo',async()=>{
  const {db,j,prep,send}=fixture()
  for(const step of ['search','analysis','resume','letter','fill']){
    const count=db.activity?.length||0
    const quote=prep(step)
    assert.equal(quote.mode,'mock')
    assert.equal(db.activity?.length||0,count)
    assert.ok(+quote.estimate>0)
    assert.equal(quote.body.max_tool_calls,step==='search'?1:undefined)
    if(step==='search')assert.deepEqual(JSON.parse(quote.body.input),{query:'Designer'})
    assert.equal((await send(quote.ticket)).step,step)
    assert.equal(db.activity.length,count+1)
    assert.equal(db.activity[0].status,'Completed')
    await assert.rejects(send(quote.ticket))
  }
  assert.equal(j.stage,'drafted')
  assert.equal(j.approval,undefined)
  assert.equal(j.receipt,undefined)
  assert.deepEqual(A.verify(j,db.profile,j.draft),[])
})
test('changed revision, wrong job, locked job and unknown steps are rejected',async()=>{
  const {db,j,ai,prep,send}=fixture()
  assert.throws(()=>prep('submit'))
  await assert.rejects(ai.execute(db,true,{id:'other',data:{ticket:prep('analysis').ticket}}))
  const stale=prep('resume')
  db.rev++
  await assert.rejects(send(stale.ticket))
  j.stage='approved'
  assert.throws(()=>prep('letter'))
  assert.equal(db.activity,undefined)
})
test('unknown evidence cannot replace a saved draft, and filling preserves manual answers',async()=>{
  const {db,j}=fixture()
  await run(db,true,{op:'draft',id:j.id})
  const before=structuredClone(j.draft)
  const plan=step=>build(db,true,{id:j.id,data:{step}})
  assert.throws(()=>applyResult(db,plan('letter'),{data:{ids:[999999]}}))
  assert.deepEqual(j.draft,before)
  applyResult(db,plan('fill'),{data:{ids:[-1]}})
  assert.deepEqual(j.draft.answers,before.answers)
  assert.equal(j.draft.resume,before.resume)
  assert.equal(j.draft.letter,before.letter)
})
test('only source-backed search results are added with no submission destination',()=>{
  const {db,j}=fixture()
  const job={title:'Developer',company:'Example',source:'https://example.org/a',apply:'https://example.org/b'}
  const plan=build(db,true,{id:j.id,data:{step:'search',query:'Developer'}})
  const count=db.jobs.length
  applyResult(db,plan,{data:{jobs:[job,job,{...job,source:'https://example.org/unverified'}]},urls:[job.source]})
  assert.equal(db.jobs.length,count+1)
  assert.equal(db.jobs[0].apply,'')
})
