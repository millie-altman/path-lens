const A=require('./agents')
const C=require('./connectors')
const {check,lines}=A
const blank={name:'',email:'',resume:'',goals:'',location:'',avoid:''}
function create(demo){
  const db={profile:{...blank},jobs:[],rev:0}
  if(!demo)return db
  db.profile={name:'Alex Morgan',email:'alex@example.com',goals:'Product Designer\nUX Designer',location:'Remote',avoid:'On-site',
    resume:'Led product design for a B2B SaaS platform.\nBuilt design systems in Figma for web and mobile.\nConducted user research and usability testing.\nPartnered with engineering on accessible prototypes.'}
  for(const [company,title,location,salary,requirements] of [
    ['Solstice','UX Designer','Chicago · On-site','$95k – $120k','Figma\nMotion design\nUser research'],
    ['Pinecone Studio','Design Lead','New York · Hybrid','$155k – $185k','Design systems\nPeople management\nProduct design'],
    ['Orbit Labs','Product Designer','Remote · US','$125k – $155k','Figma\nPrototypes\nData visualization\nUser research'],
    ['Layers','Senior UX Designer','Remote · US','$130k – $160k','Usability testing\nDesign systems\nFigma\nUX writing'],
    ['Northstar','Senior Product Designer','Remote · US','$140k – $175k','Product design\nFigma\nDesign systems\nUser research\nMotion design']
  ]){
    A.add(db,{company,title,location,salary,requirements,source:'https://example.com/'+company.replaceAll(' ','-'),questions:'Describe your experience with Figma.',
      description:'Work with a cross-functional team to design intuitive tools for growing businesses. Own the design process from early research through launch.'})
    const j=db.jobs[0]
    if(company!=='Solstice'){
      j.fit=A.fit(j,db.profile);j.stage='analyzed'
      if(company==='Orbit Labs'){j.draft=A.writer(j,db.profile);j.stage='drafted';j.issues=[]}
    }
  }
  return db
}
async function run(db,demo,cmd,save){
  const {op,id,data}=cmd
  const p=db.profile
  const adapter=demo?C.demo:C.real
  if(op==='profile'){
    check(!demo,'Switch to My jobs to save your own profile.')
    for(const k of Object.keys(blank))check(typeof data[k]==='string','Invalid profile.')
    const resumes=data.resumes??p.resumes??[]
    check(Array.isArray(resumes)&&resumes.length<=5,'Save up to five resumes.')
    const parsed=resumes.map(({name,text})=>{
      check(typeof name==='string'&&name.length<=255&&typeof text==='string'&&text.trim()&&text.length<=80000,'Check the parsed text for each resume.')
      return {name,text:text.trim()}
    })
    check(parsed.length||data.resume.trim(),'Upload a resume or enter facts first.')
    db.profile={...Object.fromEntries(Object.keys(blank).map(k=>[k,data[k].trim()])),resumes:parsed}
    for(const j of db.jobs)if(!j.pending&&j.stage!=='submitted')A.reset(j)
    return
  }
  if(op==='add'){
    check(!demo,'Switch to My jobs first.')
    check(A.add(db,data),'Already in your job list.')
    return {id:db.jobs[0].id}
  }
  if(op==='import'){
    check(!demo,'Use your personal workspace for imports.')
    const records=JSON.parse(data.records)
    check(Array.isArray(records)&&records.length<=250,'Provide a JSON array of up to 250 jobs.')
    let count=0
    for(const record of records)if(A.add(db,record))count++
    return {message:count+' imported, '+(records.length-count)+' duplicates skipped.',id:db.jobs[0]?.id}
  }
  if(op==='search'){
    check(!demo&&C.allowed('SEARCH_URLS').length&&A.queries(p).length,'Set your goals and enable search sources first.')
    const result=await C.search(p)
    let count=0
    for(const record of result.jobs)if(A.add(db,record,{search:true}))count++
    return {message:[A.searchSummary(count,result.jobs.length-count),...result.notes].join(' ')}
  }
  const j=db.jobs.find(x=>x.id===id)
  check(j&&!j.pending&&j.stage!=='submitted','Job unavailable or locked.')
  switch(op){
    case 'edit':{
      check(!demo,'Sample posting is read-only.')
      const copy={jobs:db.jobs.filter(x=>x!==j)}
      check(A.add(copy,data),'Duplicate posting.')
      Object.assign(j,copy.jobs[0],{id,found:j.found})
      A.reset(j)
      break
    }
    case 'analyze':
      check(j.stage==='found','Already analyzed.')
      j.fit=A.fit(j,p);j.stage='analyzed'
      break
    case 'draft':
      check(['analyzed','drafted'].includes(j.stage),'Analyze first or revoke approval.')
      j.draft=A.writer(j,p);j.stage='drafted'
      j.issues=A.verify(j,p,j.draft)
      break
    case 'save':
      check(j.stage==='drafted','Draft is locked.')
      j.draft={...j.draft,name:p.name,email:p.email,resume:data.resume,letter:data.letter,answers:data.answers}
      j.issues=A.verify(j,p,j.draft)
      break
    case 'inspect':{
      check(j.stage==='drafted','Draft first.')
      const schema=await adapter.inspect(j)
      const questions=schema.fields.filter(f=>f.key==='answers').map(f=>f.label)
      check(questions.every(q=>q&&!q.includes('\n')),'Unsupported question format.')
      if(JSON.stringify(questions)!==JSON.stringify(lines(j.questions))){
        j.questions=questions.join('\n')
        j.draft.answers=questions.map(()=>'')
      }
      j.schema=schema
      j.issues=A.verify(j,p,j.draft)
      break
    }
    case 'approve':A.approve(j,p,cmd.token);break
    case 'revoke':
      check(j.stage==='approved','No approval to revoke.')
      delete j.approval;j.stage='drafted';break
    case 'submit':
      check(cmd.token===j.approval?.digest,'Review this version first.')
      try{await A.submit(j,p,adapter,save)}
      catch(e){
        if(j.pending)throw e
        if(j.stage!=='approved')throw e
        j.stage='drafted';delete j.approval;delete j.schema
        j.issues=['Could not confirm the same form. Check it again.']
      }
      break
    default:throw Error('Unknown action.')
  }
}
module.exports={create,run}
