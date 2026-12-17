const $=s=>document.querySelector(s)
let db=JSON.parse($('#state').textContent),id=db.jobs[0]?.id,stage='all',query='',tab='fit',busy=false,timer
const modal=$('dialog')
const job=()=>db.jobs.find(j=>j.id===id)
const h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const icon=n=>'<i data-lucide="'+n+'"></i>'
const button=(op,label,i='',cls='')=>`<button type="button" class="${cls}" data-op="${op}">${i?icon(i):''}${h(label)}</button>`
const steps=['found','analyzed','drafted','approved','submitted']
const title=s=>s[0].toUpperCase()+s.slice(1)
const text=(label,name,value='',multi=false,required=false,type='text')=>`<label>${h(label)}${multi?`<textarea name="${name}" rows="${multi}" ${required?'required':''}>${h(value)}</textarea>`:`<input name="${name}" type="${type}" value="${h(value)}" ${required?'required':''}>`}</label>`
const logo=j=>`<div class="logo l${j.company.charCodeAt(0)%5}">${icon(({'Northstar':'star','Layers':'layers','Orbit Labs':'orbit','Pinecone Studio':'trees','Solstice':'sun'})[j.company]||'building-2')}</div>`
const badge=j=>`<span class="badge ${j.stage}">${j.pending?'Check receipt':title(j.stage)}</span>`
function notify(msg){
  const out=$('output')
  if(modal.open){$('dialog form > .error').textContent=msg;return}
  out.textContent=msg;out.hidden=false;clearTimeout(timer);timer=setTimeout(()=>out.hidden=true,5500)
}
function show(heading,body,op,label){
  modal.innerHTML=`<form data-action="${op||''}"><header><h2>${h(heading)}</h2>${button('close','','x','flat')}</header>${body}<div class="error" role="alert"></div>${op?`<footer>${button('close','Cancel')}<button class="primary">${h(label)}</button></footer>`:''}</form>`
  lucide.createIcons();modal.showModal()
}
function profile(){
  const p=db.profile
  show('My profile',(db.demo?'<p><a href="/">Open My workspace to upload personal resumes</a></p>':'<section id="resumes"></section>')+text('Full name','name',p.name,false,true)+text('Email','email',p.email,false,true,'email')+
    text('Target roles · one phrase per line','goals',p.goals,2)+text('Location or Remote','location',p.location)+
    text('Additional resume facts · one per line','resume',p.resume,4)+text('Dealbreaker phrases · one per line','avoid',p.avoid,2)+
    '<p>Saved locally on this computer. Saving resets all unfinished analyses, drafts and approvals.</p>',db.demo?'':'profile','Save profile')
  if(!db.demo)resumeManager(p.resumes||[])
  if(db.demo)modal.querySelectorAll('input,textarea').forEach(x=>x.readOnly=true)
}
function posting(j={}){
  show(j.id?'Edit posting':'Add a job',
    text('Job title','title',j.title,false,true)+text('Company','company',j.company,false,true)+text('Source URL · HTTPS','source',j.source,false,true,'url')+
    text('Location','location',j.location)+text('Salary as posted','salary',j.salary)+text('Date posted','date',j.date)+text('Description','description',j.description,4)+
    text('Exact requirements · one per line','requirements',j.requirements,5)+text('Screening questions · one per line','questions',j.questions,3)+
    text('Application form URL · optional','apply',j.apply,false,false,'url')+(j.id?'<p>Saving clears this job’s analysis, draft and approval.</p>':''),j.id?'edit':'add','Save job')
}
function search(){
  show('Search jobs',`<section class="ai-panel"><label>Search query<textarea id="ai-query" maxlength="1000" rows="3" placeholder="Role, location, preferences">${h(db.queries.join('\n'))}</textarea></label>${aiButton('search')}<p>Preview the cost and query before sending.</p></section><h3>Local search</h3>
  <p>Search matches job titles and locations against your goals. Missing locations cannot match a location filter.</p>
  ${db.searchEnabled?'<p>This will contact your configured sources.</p>':'<p>You can import jobs or filter saved postings for free.</p>'}
  <div class="actions">${button('goals','Show local matches','list-filter')}${db.demo?'':button('bulk','Import jobs','upload')}</div>`,db.searchEnabled?'search':'','Search configured sources')
}
const intro=()=>`<div class="welcome"><div><small>GET STARTED</small><h2>Find the right fit.</h2><p>Bring your resume and a job posting. Compare requirements, build an application and review every answer before you send it.</p>
<div class="actions">${button('profile',(db.profile.resume||db.profile.resumes?.length)?'Edit profile':'Set up profile','user-round','primary')}<a href="/demo">Try sample jobs ${icon('arrow-up-right')}</a></div></div>
<svg viewBox="0 0 400 320" class="scene" aria-hidden="true"><circle cx="238" cy="122" r="82" fill="var(--gold)"/><path fill="var(--silver)" d="M0 245L160 105 290 231 400 121V320H0"/><path fill="var(--sage)" d="M0 280L92 193 175 246 306 131 400 207V320H0"/><path fill="var(--slate)" d="M0 320Q130 184 258 249T400 225V320"/><path fill="var(--parchment)" d="M97 320Q300 260 188 245Q125 230 223 214Q151 231 202 240Q365 266 211 320"/><path fill="var(--obsidian)" d="M310 320l33-148 35 148m-99 0 23-100 24 100"/></svg></div>
<div class="guide">${[['scan-text','Analyze fit','See matches, gaps and dealbreakers with resume evidence.'],['file-pen-line','Prepare drafts','Build a tailored resume, letter and screening answers.'],['shield-check','Review & approve','Verify every field and approve one specific version.']].map(([i,t,s])=>`<section>${icon(i)}<h3>${t}</h3><p>${s}</p></section>`).join('')}</div>`
function render(){
  $('aside').innerHTML=`<a class="brand" href="${location.pathname}"><img src="/logo.svg" alt="">path-lens</a><nav>
  ${button('all','My jobs','briefcase-business','current')}${button('sources','Search jobs','search')}${button('profile','My profile','user-round')}${button('activity','API usage','gauge')}</nav>
  <div class="bottom"><a href="${db.demo?'/':'/demo'}">${icon(db.demo?'arrow-left':'flask-conical')}${db.demo?'My workspace':'Sample workspace'}</a>
  <div class="offline">${icon('shield-check')}${db.demo?'Simulation only':'API · '+h(db.aiMode)}</div></div>`
  $('main').innerHTML=`<header><div><small>${db.demo?'SAMPLE WORKSPACE · FICTIONAL JOBS':'WORKSPACE'}</small><h1>My jobs</h1></div>
  <div class="actions">${db.demo?'<a href="/">Exit demo '+icon('arrow-up-right')+'</a>':button('add','Add job','plus','primary')}</div></header>
  ${!db.jobs.length?intro():`<nav class="stages">${['all',...steps].map(s=>`<button data-stage="${s}" class="${stage===s?'selected':''}">${s==='all'?'All jobs':title(s)} <b>${db.jobs.filter(j=>s==='all'||j.stage===s).length}</b></button>`).join('')}</nav>
  <div class="grid"><div><div class="filter">${icon('search')}<input placeholder="Filter jobs" aria-label="Filter jobs" value="${h(query)}"></div><div id="list"></div></div><div id="detail"></div></div>`}`
  if(db.jobs.length){$('.filter input').oninput=e=>{query=e.target.value;list()};list()}
  lucide.createIcons()
}
function list(){
  const jobs=db.jobs.filter(j=>(stage==='all'||(stage==='goals'?j.relevant:j.stage===stage))&&[j.title,j.company,j.location].join(' ').toLowerCase().includes(query.toLowerCase()))
  if(!jobs.some(j=>j.id===id))id=jobs[0]?.id
  $('#list').innerHTML=(stage==='goals'?button('all','Clear goal filter','x'):'')+jobs.map(j=>`<button class="card ${id===j.id?'chosen':''}" data-id="${j.id}">${logo(j)}<div><strong>${h(j.title)}</strong><p>${h(j.company)}</p><p>${h(j.location||'Location not listed')}</p><footer>${badge(j)}${j.fit?`<b>${j.fit.score}% fit</b>`:''}</footer></div></button>`).join('')
  $('#detail').innerHTML=job()?detail(job()):'<p>No jobs match this filter.</p>'
  lucide.createIcons()
}
function detail(j){
  if(!j.fit)tab='posting'
  return `<header>${logo(j)}<div><h2>${h(j.title)}</h2>${h(j.company)}</div>${badge(j)}</header>
  <div class="meta">${icon('map-pin')}${h(j.location||'Not listed')}${j.salary?icon('banknote')+h(j.salary):''}</div>
  ${aiPanel(j)}
  <nav class="tabs">${[['posting','Posting'],['fit','Fit analysis'],['application','Application']].map(([k,t])=>button(k,t,'',tab===k?'selected':'')).join('')}</nav>
  ${tab==='posting'?`<p>Posted ${h(j.date||'date unknown')} · Found ${h(j.found.slice(0,10))}</p><p class="pre">${j.fromSearch?'<a class="source" target="_blank" rel="noopener noreferrer" href="'+h(j.source)+'">Open source posting</a>':h(j.source)}</p>
  <p class="pre">${h(j.description)}</p><h3>Requirements</h3><p class="pre">${h(j.requirements||'Not provided')}</p><div class="actions">${!db.demo&&!j.pending&&j.stage!=='submitted'?button('edit','Edit posting','pencil'):''}${!j.fit?button('analyze','Analyze locally','scan-text','primary'):button('fit','View fit','arrow-right')}</div>`:tab==='fit'?fit(j):application(j)}`
}
function fit(j){
  if(!j.fit)return button('analyze','Analyze locally','scan-text','primary')
  const f=j.fit
  return `<section class="score"><div style="--score:${f.score}%"><strong>${f.score}%</strong></div><div><h3>Resume fit</h3>${f.matches} of ${f.total} requirements matched<p>${f.total-f.matches} gaps · ${f.rows.length-f.total} dealbreakers</p></div></section>
  <p>Each requirement counts equally. ${f.method==='live'?'AI assessment using cited resume evidence.':f.method==='mock'?'Mock assessment using local keyword matching.':'Local analysis matches key terms within one resume line.'} Check meaning manually. Exclusions are flagged separately.</p>
  ${button(j.draft?'application':'draft',j.draft?'View application':'Draft locally','file-pen-line','primary')}
  <h3>Requirement breakdown</h3>${f.rows.map(r=>`<section class="evidence"><header><strong>${h(r.quote)}</strong><span class="badge ${r.kind}">${r.kind}</span></header><blockquote>${r.evidence?'“'+h(r.evidence)+'”':'No supporting line in resume.'}</blockquote>${r.source?'<b>'+h(r.source)+'</b>':''}<p>${h(r.why)}</p></section>`).join('')}`
}
function application(j){
  if(!j.fit)return button('analyze','Analyze locally','scan-text','primary')
  if(!j.draft)return button('draft','Draft locally','file-pen-line','primary')
  const d=j.draft,edit=j.stage==='drafted'&&!j.pending
  const qs=j.questions.split(/\n+/).filter(Boolean)
  return `${j.receipt?`<section class="notice">${db.demo?'Simulated receipt':'Confirmed'} · ${h(j.receipt.confirmation)}<p>${h(j.receipt.at)}</p></section>`:''}
  ${j.pending?'<p>Submission unconfirmed. Check with the employer. Retries locked.</p>':''}
  <p>${h(d.name)} · ${h(d.email)}</p>
  ${j.issues?.length?j.issues.map(m=>'<p class="error">'+h(m)+'</p>').join(''):'<p class="notice">Source checks passed. Review for accuracy and relevance.</p>'}
  ${atsPanel(d)}
  ${edit&&!d.ats?button('regenerate','Rebuild as ATS resume','refresh-cw'):''}
  <form data-action="save"><fieldset ${edit?'':'disabled'}>${text('Tailored resume','resume',d.resume,12,true)}
  <label>Cover letter · generated from profile<textarea readonly rows="10">${h(d.letter)}</textarea></label>
  ${qs.length?'<p>Use exact resume lines for answers. Add missing facts in My profile.</p>':''}
  ${qs.map((q,i)=>text(q,'answer',d.answers[i],3)).join('')}</fieldset>
  ${edit?'<button>Save & verify</button>':''}</form>
  ${j.schema?`<h3>Form review</h3><p>${h(j.schema.action)}</p>${j.schema.fields.map(f=>`<p>${h(f.label)} ← ${h(f.key==='answers'?'Answer '+(f.index+1):f.key)}</p>`).join('')}`:''}
  <div class="actions">${edit?button('download','Download draft','download')+(j.enabled?button('inspect','Check form','list-checks'):'<p>External submission is off or this form is not configured.</p>')+(j.schema&&!j.issues.length?button('approve','Review & approve','shield-check','primary'):''):j.stage==='approved'&&!j.pending?button('revoke','Revoke approval')+button('submit',db.demo?'Simulate submission':'Submit approved version','send','primary'):''}</div>`
}
async function act(op,data){
  if(busy)return
  if(op==='runAI'){
    modal.querySelector('footer .primary').disabled=true
    modal.querySelector('footer .primary').textContent='Running…'
  }
  busy=true
  document.body.classList.add('busy')
  try{
    const response=await fetch(location.pathname,{method:'POST',headers:{'X-Path-Lens':db.csrf},body:JSON.stringify({op,id,rev:db.rev,token:job()?.token,data})})
    if(!response.ok)throw Error(await response.text()||'Reload the workspace.')
    const result=await response.json()
    db=result.state;id=result.id||id;modal.close()
    stage='all';query=''
    tab=op==='analyze'?'fit':(['add','edit','profile','search','import'].includes(op)?'posting':'application')
    if(result.step)tab=result.step==='analysis'?'fit':result.step==='search'?'posting':'application'
    render()
    if(result.message)notify(result.message)
    if(op==='save')notify('Draft saved and checked.')
  }catch(e){notify(e.message)}finally{busy=false;document.body.classList.remove('busy')}
}
document.onsubmit=e=>{
  e.preventDefault()
  const f=e.target,op=f.dataset.action
  if(!op)return
  const data=new FormData(f)
  const obj=Object.fromEntries(data)
  if(op==='profile')obj.resumes=reviewedResumes()
  if(op==='save'){obj.answers=data.getAll('answer');obj.letter=job().draft.letter}
  act(op,obj)
}
document.onclick=e=>{
  const b=e.target.closest('button')
  if(!b||!b.type||b.type==='submit'&&b.form)return
  const {op,id:key,stage:s}=b.dataset
  if(busy)return
  if(op==='close')return modal.close()
  if($('fieldset.dirty')&&op!=='save'){notify('Save & verify your edits before continuing.');return}
  if(s||op==='all'||op==='goals'){stage=s||op;query='';modal.close();render();return}
  if(key){id=key;tab='fit';list();if(innerWidth<900)$('#detail').scrollIntoView();return}
  const j=job()
  if(op?.startsWith('ai-'))return previewAI(op.slice(3))
  switch(op){
    case 'activity':return activity()
    case 'profile':return profile()
    case 'sources':return search()
    case 'bulk':
      modal.close()
      return show('Import jobs','<p>Paste a JSON array of postings. Include title, company and source (HTTPS URL). Optional fields include location, salary, date, description, requirements, questions and apply. Use newline-separated strings for requirements and questions.</p>'+text('Postings','records','',9,true),'import','Import jobs')
    case 'add':return posting()
    case 'edit':return posting(j)
    case 'posting':case 'fit':case 'application':tab=op;return list()
    case 'approve':case 'submit':
      return show(op==='approve'?'Approve this exact version?':'Send the approved application?',
      `<p>${h(j.title)} · ${h(j.company)}</p><p>${h(j.schema.action)}</p>${j.schema.fields.map(f=>`<strong>${h(f.label)}</strong><p class="pre">${h(f.key==='answers'?j.draft.answers[f.index]:j.draft[f.key])}</p>`).join('')}<p>${db.demo?'Local simulation. Nothing will be sent.':op==='approve'?'Approval does not send the form.':'This will send the application to the destination above.'}</p>`,op,op==='approve'?'Approve version':db.demo?'Confirm simulation':'Submit application')
    case 'word':return downloadResume(j)
    case 'regenerate':
      if(confirm('Replace this older draft, cover letter and answers with a new application from your saved profile?'))act('draft')
      return
    case 'download':{
      const d=j.draft,a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([[d.resume,d.letter,...d.answers].join('\n\n')],{type:'text/plain'}))
      a.download='application.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return
    }
    default:if(op)act(op)
  }
}
document.oninput=e=>{if(e.target.closest('fieldset'))e.target.closest('fieldset').classList.add('dirty')}
render()

