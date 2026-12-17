const {url,check,hash,lines,relevant}=require('./agents')
const {chromium}=require('playwright')
const allowed=key=>(process.env[key]||'').split(',').map(s=>s.trim()).filter(Boolean)
function permit(s,key){
  const u=url(s)
  check(allowed(key).includes(u.href),'External access is off for this URL. See README.')
  return u
}
async function read(response){
  check(response.ok,'Source returned HTTP '+response.status)
  let text=''
  for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
    text+=chunk
    check(text.length<4000000,'Source too large.')
  }
  return text
}
const get=async u=>read(await fetch(u,{redirect:'error',signal:AbortSignal.timeout(15000)}))
async function parse(html,mode){
  const browser=await chromium.launch({channel:'msedge'})
  try{
    const page=await browser.newPage()
    await page.route('**/*',route=>route.abort())
    return await page.evaluate(({html,mode})=>{
      const doc=new DOMParser().parseFromString(html,'text/html')
      const clean=s=>{
        const tree=new DOMParser().parseFromString(String(s||''),'text/html')
        tree.querySelectorAll('br,p,li,h2,h3').forEach(n=>n.after('\n'))
        return tree.body.textContent.trim()
      }
      if(mode==='greenhouse')return JSON.parse(html).jobs.map(j=>({
        company:j.company_name,title:j.title,source:j.absolute_url,location:j.location?.name,
        description:clean(/&lt;/i.test(j.content)?clean(j.content):j.content),date:j.first_published
      }))
      if(mode==='jobs'){
        const list=[]
        function visit(x){
          if(!x||typeof x!=='object')return
          if(x['@type']==='JobPosting'){
            const addr=x.jobLocation?.address
            list.push({company:x.hiringOrganization?.name,title:x.title,source:x.url,
              date:x.datePosted,location:[addr?.addressLocality,addr?.addressRegion,addr?.addressCountry].filter(v=>typeof v==='string').join(', '),
              description:clean(x.description),requirements:typeof x.qualifications==='string'?clean(x.qualifications):''})
          }else Object.values(x).forEach(visit)
        }
        for(const el of doc.querySelectorAll('script[type="application/ld+json"]')){
          try{visit(JSON.parse(el.textContent))}catch{}
        }
        return list
      }
      if(mode==='receipt')return doc.querySelector('[data-confirmation-id]')?.getAttribute('data-confirmation-id')
      if(doc.forms.length!==1||doc.querySelector('script,base,iframe,object,[form],[formaction],[contenteditable]'))throw Error('Only static single forms are supported.')
      const form=doc.forms[0]
      if(form.method!=='post'||form.enctype!=='application/x-www-form-urlencoded')throw Error('Unsupported form encoding or method.')
      const fields=[]
      for(const el of form.elements){
        if(el.type==='submit'&&!el.name)continue
        if(!['text','email','textarea','tel'].includes(el.type)||!el.name||el.disabled||el.value||el.pattern||el.maxLength>=0)throw Error('Unsupported field. Apply manually.')
        fields.push({name:el.name,label:el.labels?.[0]?.textContent.trim()||el.getAttribute('aria-label')||el.name})
      }
      return {action:form.getAttribute('action')||'',fields}
    },{html,mode})
  }finally{await browser.close()}
}
async function search(profile){
  const jobs=[],notes=[]
  for(const s of allowed('SEARCH_URLS')){
    try{
      const u=permit(s,'SEARCH_URLS')
      const data=await get(u)
      const records=await parse(data,u.hostname==='boards-api.greenhouse.io'?'greenhouse':'jobs')
      for(const record of records){
        if(!record.source&&records.length===1)record.source=s
        if(record.source)record.source=new URL(record.source,u).href
        if(!record.source||!record.company||!record.title){notes.push('Incomplete source record skipped.');continue}
        if(relevant(profile,record))jobs.push(record)
      }
    }catch{notes.push('Could not read '+s)}
  }
  return {jobs,notes}
}
function mapFields(fields){
  let index=0
  const aliases={name:'name',full_name:'name',email:'email',resume:'resume',cover_letter:'letter'}
  check(new Set(fields.map(f=>f.name)).size===fields.length,'Duplicate field names.')
  const mapped=fields.map(f=>Object.hasOwn(aliases,f.name)?{...f,key:aliases[f.name]}:{...f,key:'answers',index:index++})
  for(const key of ['name','email','resume','letter'])check(mapped.filter(f=>f.key===key).length===1,'Unsupported form. Missing or ambiguous '+key+' field.')
  return mapped
}
const real={
  async inspect(j){
    const u=permit(j.apply,'FORM_URLS')
    const html=await get(u)
    const form=await parse(html,'form')
    const action=new URL(form.action,u)
    check(action.origin===u.origin&&!action.username&&!action.password,'Unsupported form destination.')
    return {action:action.href,fields:mapFields(form.fields),version:hash(html)}
  },
  async send(schema,fields){
    const response=await fetch(schema.action,{method:'POST',body:new URLSearchParams(fields),redirect:'error',signal:AbortSignal.timeout(20000)})
    const data=await read(response)
    const id=response.headers.get('content-type')?.includes('application/json')?JSON.parse(data).confirmation_id:await parse(data,'receipt')
    check(typeof id==='string'&&id.trim(),'No confirmation received.')
    return id
  }
}
const demo={
  async inspect(j){
    return {action:'Local simulation only',fields:mapFields(['name','email','resume','cover_letter',...lines(j.questions)].map(name=>({name,label:name})))}
  },
  async send(schema,fields){return 'SIM-'+hash(fields).slice(0,10).toUpperCase()}
}
module.exports={real,demo,search,allowed,parse,mapFields}
