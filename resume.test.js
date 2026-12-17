const test=require('node:test')
const assert=require('node:assert/strict')
const {parse,exportWord}=require('./documents')
const {run,create}=require('./workspace')
const {fit,writer,verify}=require('./agents')
const profile={name:'Sam Taylor',email:'sam@example.org',resume:'',avoid:'',goals:'',location:'',resumes:[
  {name:'main.docx',text:'Sam Taylor\nsam@example.org\nExperience\nDesigner at Example 2020-2024\n- Built mockups.\n- Led user research in Figma.\nEducation\nBA Fine Arts'},
  {name:'other.txt',text:'Skills\nSQL\nNo Tableau experience\nExperience\n- Led user research in Figma.'}
]}
const job={title:'Designer',company:'Studio',description:'Use SQL for reporting and user research.',requirements:'Figma\nSQL\nTableau'}
test('sources combine, preserve role context and include only supported keywords',()=>{
  const j={...job,fit:fit(job,profile)}
  assert.equal(j.fit.rows[1].source,'other.txt')
  assert.equal(j.fit.rows[2].kind,'Gap')
  const d=writer(j,profile)
  assert.ok(d.ats.keywords.includes('SQL'))
  assert.ok(!d.ats.keywords.includes('Tableau'))
  assert.ok(!d.resume.includes('reporting'))
  assert.ok(d.resume.startsWith('Sam Taylor\nsam@example.org\n'))
  assert.match(d.resume,/SKILLS\nSQL/)
  assert.match(d.resume,/Designer at Example 2020-2024\n- Led user research in Figma.\n- Built mockups./)
  assert.equal(d.resume.split('Led user research').length,2)
  assert.deepEqual(verify(j,profile,d),[])
  assert.match(verify(j,profile,{...d,resume:d.resume+'\nReporting expert'})[0],/Unsupported/)
})
test('description alone can select evidence from an alternate resume',()=>{
  const j={...job,requirements:'Figma'}
  const d=writer({...j,fit:fit(j,profile)},profile)
  assert.match(d.resume,/SQL/)
  assert.deepEqual(d.ats.used,['main.docx','other.txt'])
})
test('DOCX export round trips, preserves special characters and rejects unreadable files',async()=>{
  const text='Sam Taylor\nSKILLS\nR&D <design> + café'
  const bytes=await exportWord(text)
  const [file]=await parse([{name:'sample.docx',base64:bytes.toString('base64')}])
  assert.equal(file.text,text)
  await assert.rejects(parse([{name:'bad.docx',base64:'YWJj'}]),/Cannot parse/)
  await assert.rejects(parse([{name:'empty.txt',base64:'ICAg'}]),/No readable/)
})
test('five files allowed, six rejected at parse and profile boundaries',async()=>{
  const files=Array.from({length:5},(_,i)=>({name:i+'.txt',base64:Buffer.from('Skill '+i).toString('base64')}))
  const resumes=await parse(files)
  assert.equal(resumes.length,5)
  await assert.rejects(parse([...files,files[0]]),/five/)
  const db=create(false)
  await run(db,false,{op:'profile',data:{...profile,resumes}})
  assert.equal(db.profile.resumes.length,5)
  await assert.rejects(run(db,false,{op:'profile',data:{...profile,resumes:[...resumes,resumes[0]]}}),/five/)
})
