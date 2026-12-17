const {createHash,randomUUID}=require('node:crypto')
const R=require('./resume')
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const lines=s=>String(s||'').split(/\n+/).map(x=>x.trim()).filter(Boolean)
const norm=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu,' ').trim()
const contains=(text,term)=>!!norm(term)&&(' '+norm(text)+' ').includes(' '+norm(term)+' ')
function check(ok,message){if(!ok)throw Error(message)}
function url(s){
  const u=new URL(s)
  check(u.protocol==='https:'&&!u.username&&!u.password,'Use a valid HTTPS URL.')
  return u
}
function canonical(s){
  const u=url(s)
  for(const key of [...u.searchParams.keys()])if(/^(utm_|(?:ref|source|gh_src|gclid|fbclid|trackingid|refid|lever-source|lever-origin|trk)$)/i.test(key))u.searchParams.delete(key)
  u.searchParams.sort()
  u.hostname=u.hostname.replace(/^www\./,'')
  u.pathname=u.pathname.replace(/\/+$/,'')
  if(u.hostname==='jobs.lever.co')u.pathname=u.pathname.replace(/\/apply$/,'')
  if(/^#(?:apply|description|job-description|overview)$/i.test(u.hash))u.hash=''
  // Hash-based career sites may encode the job ID in the fragment.
  return u.href
}
const employer=s=>norm(s).replace(/(?: (?:incorporated|inc|llc|ltd|limited|corp|corporation|co))+$/,'')
const role=s=>norm(s).replace(/\b(sr|jr)\b/g,m=>m==='sr'?'senior':'junior')
  .replace(/ (?:remote eligible|remote|hybrid|on site|onsite|full time)$/,'')
const states='AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming'.toLowerCase().split('|')
function place(s){
  let value=norm(s).replace(/\b(united states(?: of america)?|u s a|usa|u s)\b/g,'us')
    .replace(/\b(remote eligible|remote|hybrid|on site|onsite|any location)\b/g,'').trim()
    .replace(/ us$/,'').replace(/\s+/g,' ')
  for(const state of states){
    const name=state.slice(3)
    if(value===name||value.endsWith(' '+name))return value.slice(0,-name.length)+state.slice(0,2)
  }
  return value
}
function postingId(u){
  for(const param of ['gh_jid','jobId','job_id','jk','currentJobId','requisitionId']){
    const id=u.searchParams.get(param)
    if(id)return id
  }
  if(u.hostname==='jobs.lever.co')return u.pathname.split('/')[2]
  return u.pathname.match(/\/(?:jobs?|postings?|requisitions?)\/(?:[^/]*-)?(\d+)$/i)?.[1]
}
function sameListing(a,b){
  if(employer(a.company)!==employer(b.company)||role(a.title)!==role(b.title))return false
  const left=new URL(a.source),right=new URL(b.source)
  const first=postingId(left),second=postingId(right)
  if(left.hostname===right.hostname&&first&&second)return first===second
  const x=place(a.location),y=place(b.location)
  return !x||!y||x===y
}
function searchSummary(count,duplicates){
  return count+' new job'+(count===1?'':'s')+'. '+duplicates+' duplicate'+(duplicates===1?'':'s')+' skipped.'
}
function add(db,record,{search=false}={}){
  const get=k=>typeof record[k]==='string'?record[k].trim():''
  const job=Object.fromEntries(['title','company','location','salary','date','source','description','requirements','questions','apply'].map(k=>[k,get(k)]))
  check(job.title&&job.company&&job.source,'Title, company and source URL are required.')
  const key=canonical(job.source)
  if(job.apply)url(job.apply)
  const existing=db.jobs.find(j=>canonical(j.source)===key||(search
    ? (j.apply&&canonical(j.apply)===key)||sameListing(j,job)
    : job.description&&norm(job.description)===norm(j.description)&&['title','company','location'].every(k=>norm(job[k])===norm(j[k]))))
  if(existing)return false
  db.jobs.unshift({...job,id:randomUUID(),found:new Date().toISOString(),stage:'found'})
  return true
}
function queries(profile){
  return lines(profile.goals).map(role=>[role,profile.location].filter(Boolean).join(' '))
}
function relevant(profile,j){
  return lines(profile.goals).some(goal=>contains(j.title,goal))&&(!profile.location||contains(j.location,profile.location))
}
const ignore=new Set('a an the and or of to in for with at on as is you have your required preferred experience ability strong skills knowledge proficiency years year working must using work be'.split(' '))
const terms=s=>[...new Set(norm(s).split(' ').filter(t=>t&&!ignore.has(t)))]
function fit(j,p){
  const resume=R.sources(p).flatMap(s=>s.rows).filter(r=>r.section!=='Contact')
  check(resume.length,'Add your resume in Profile first.')
  const requirements=lines(j.requirements||j.description)
  check(requirements.length,'Add one requirement per line from the posting before analyzing.')
  const rows=requirements.map(quote=>{
    const words=terms(quote)
    const ranked=resume.map(({source,evidence})=>({source,evidence,hits:words.filter(w=>contains(evidence,w))})).sort((a,b)=>b.hits.length-a.hits.length||Number(R.uncertain(a.evidence))-Number(R.uncertain(b.evidence)))
    const {source,evidence,hits}=ranked[0]
    const missing=words.filter(t=>!hits.includes(t))
    const uncertain=/\b(no|not|never|without|lack|lacking|learning|beginner|limited|unfamiliar|none|cannot)\b/i.test(evidence+' '+quote)||/\d/.test(quote)
    const match=words.length>0&&!missing.length&&!uncertain
    return {quote,evidence:hits.length?evidence:null,source:hits.length?source:null,kind:match?'Match':'Gap',
      why:match?'All key terms appear together in this resume line.':missing.length?'Missing together: '+missing.join(', '):'Needs manual review of wording or quantity.'}
  })
  for(const rule of lines(p.avoid)){
    const quote=lines([j.location,j.description,j.requirements].join('\n')).find(x=>contains(x,rule))
    const hit=resume.find(x=>contains(x.evidence,rule))
    if(quote)rows.push({quote,evidence:hit?.evidence||null,source:hit?.source,kind:'Dealbreaker',why:'Profile exclusion: '+rule})
  }
  const matches=rows.filter(r=>r.kind==='Match').length
  return {rows,matches,total:requirements.length,score:Math.round(100*matches/requirements.length)}
}
function letter(job,p,evidence){
  return ['Dear '+job.company+' hiring team,','I am applying for the '+job.title+' position at '+job.company+'.',
    evidence.length?'Relevant experience from my resume:\n'+evidence.slice(0,3).join('\n'):'',
    'Thank you for considering my application.','Sincerely,\n'+p.name].filter(Boolean).join('\n\n')
}
function writer(job,p){
  const evidence=[...new Set(job.fit.rows.filter(r=>r.kind==='Match').map(r=>r.evidence))]
  const {resume,...ats}=R.tailor(job,p)
  const letterFacts=evidence.slice(0,3)
  return {name:p.name,email:p.email,resume,ats,letterFacts,letter:letter(job,p,letterFacts),answers:lines(job.questions).map(q=>{
    const hits=job.fit.rows.filter(r=>r.kind==='Match'&&contains(q,r.quote))
    return /experience|describe|example/i.test(q)&&hits.length===1?hits[0].evidence:''
  })}
}
function verify(job,p,d){
  const issues=[]
  if(!p.name||!p.email||d.name!==p.name||d.email!==p.email)issues.push('Check your name and email in Profile.')
  if(!d.resume.trim())issues.push('Resume is empty.')
  const allowed=new Set(R.sources(p).flatMap(s=>s.rows.map(r=>r.evidence)))
  const unsupported=txt=>lines(txt).some(line=>!allowed.has(R.clean(line)))
  const facts=lines(d.resume).filter(line=>line!==p.name&&line!==p.email&&!Object.hasOwn(R.headings,line))
  if(!facts.length||facts.some(line=>!allowed.has(R.clean(line))))issues.push('Unsupported resume claim. Use exact lines from your saved resumes.')
  if(!d.letter.startsWith('Dear '+job.company+' hiring team,\n')||!d.letter.includes('I am applying for the '+job.title+' position at '+job.company+'.'))issues.push('Check company name and role in the letter.')
  const expected=d.letterFacts?letter(job,p,d.letterFacts):writer(job,p).letter
  if(d.letter!==expected||d.letterFacts?.some(s=>!allowed.has(s)))issues.push('Edited letter is unverified. Restore the source-based draft or update your profile.')
  lines(job.questions).forEach((q,i)=>{
    const answer=d.answers[i]
    if(!answer?.trim())issues.push('Unanswered: '+q)
    else if(unsupported(answer))issues.push('Unsupported answer to “'+q+'”. Add the fact to your profile first.')
  })
  if(d.answers.length!==lines(job.questions).length)issues.push('Question list changed.')
  return issues
}
function reset(j){
  for(const k of ['fit','draft','issues','approval','schema'])delete j[k]
  j.stage='found'
}
function snapshot(j,p){
  return hash([p,j.id,j.title,j.company,j.source,j.apply,j.location,j.date,j.salary,j.description,j.requirements,j.questions,j.schema,j.draft])
}
function approve(j,p,token){
  check(j.stage==='drafted'&&token===snapshot(j,p),'Review the latest saved draft first.')
  check(!verify(j,p,j.draft).length,'Resolve verification flags first.')
  check(j.schema,'Check the application form first.')
  j.approval={digest:token,at:new Date().toISOString()}
  j.stage='approved'
}
async function submit(j,p,adapter,save){
  check(!j.pending&&j.stage==='approved'&&j.approval?.digest===snapshot(j,p)&&!verify(j,p,j.draft).length,'This version has not been approved.')
  const current=await adapter.inspect(j)
  if(hash(current)!==hash(j.schema)){
    j.stage='drafted';delete j.approval;delete j.schema
    j.issues=['Form changed. Check the form and review the draft again.']
    return
  }
  const fields=current.fields.map(f=>[f.name,f.key==='answers'?j.draft.answers[f.index]:j.draft[f.key]])
  check(fields.every(([,value])=>value?.trim()),'Missing field. Review the form.')
  // Persist before the irreversible operation. Never automatically retry an uncertain submission.
  j.pending=true
  save()
  try{
    const receipt=await adapter.send(current,fields)
    check(receipt,'No confirmation')
    j.receipt={confirmation:receipt,at:new Date().toISOString(),digest:j.approval.digest}
    j.stage='submitted'
    delete j.pending
  }catch{j.issues=['No confirmed response. Check with the employer before doing anything else. Automatic retries are blocked.']}
}
module.exports={add,searchSummary,queries,relevant,fit,writer,letter,verify,reset,snapshot,approve,submit,check,lines,url,hash}
