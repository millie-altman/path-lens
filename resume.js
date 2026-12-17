const headings={
  'PROFESSIONAL SUMMARY':/^(professional |career |personal )?(summary|profile|objective|overview)$/,
  'SKILLS':/^(technical |key |core |professional |relevant |additional |software )?(skills|competencies|expertise|technologies|tools|proficiencies)$/,
  'PROFESSIONAL EXPERIENCE':/^(professional |relevant |work |employment |career )?(experience|history|employment)$/,
  'EDUCATION':/^education(al background)?$/,
  'PROJECTS':/^(personal |selected |professional )?projects$/,
  'CERTIFICATIONS':/^(licenses and )?(certifications|certificates|licenses)$/,
  'ADDITIONAL INFORMATION':/^(languages|volunteering|volunteer experience|awards|additional information)$/
}
const clean=line=>line.trim().replace(/^[•●▪◦‣*–-]\s*/,'').replace(/\s+/g,' ')
const key=s=>clean(s).toLowerCase().replace(/[.,;:]$/,'')
const uncertain=s=>/\b(no|not|never|without|lack|lacking|learning|beginner|limited|unfamiliar|none|cannot)\b/i.test(s)
const tokens=s=>s.match(/[\p{L}\p{N}]+(?:[.+#/-][\p{L}\p{N}]+)*(?:\+\+|#)?/gu)||[]
const omit=new Set('a about across all also an and are as at be bring by can company develop do for from have help in including into is it join lead looking manage of on or our preferred required role skills strong team that the their this through to using we will with work working years year you your experience ability knowledge must proficiency excellent build create support designations'.split(' '))
function sources(p){
  return [...(p.resumes||[]),{name:'Profile facts',text:p.resume||''}].map(({name,text})=>{
    const rows=[]
    let section='PROFESSIONAL EXPERIENCE',intro=true
    for(const raw of text.split(/\r?\n/)){
      const evidence=clean(raw)
      if(!evidence||[p.name,p.email].some(s=>s&&key(s)===key(evidence)))continue
      const heading=Object.entries(headings).find(([,re])=>re.test(key(evidence)))
      if(heading){section=heading[0];intro=false;continue}
      if(intro&&rows.length<4&&(/[\w.+-]+@|linkedin\.com|github\.com|https?:\/\//i.test(evidence)||/^\+?[\d ().-]{10,22}$/.test(evidence))){
        rows.push({source:name,evidence,section:'Contact'})
        continue
      }
      rows.push({source:name,evidence,section,bullet:/^\s*[•●▪◦‣*–-]/.test(raw)})
    }
    return {name,rows}
  }).filter(s=>s.rows.length)
}
// Use only contiguous words shared with the posting. Never generate experience from a keyword.
function tailor(job,p,priority=[]){
  const docs=sources(p)
  const phrases=new Map()
  for(const [field,weight] of [[job.requirements,5],[job.title,3],[job.description,2]]){
    for(const sentence of (field||'').split(/[\n,;:!?()|]|\.\s/)){
      const words=tokens(sentence)
      for(let i=0;i<words.length;i++){
        for(let size=1;size<=3&&i+size<=words.length;size++){
          const span=words.slice(i,i+size).map(w=>w.toLowerCase())
          if(span.some(w=>omit.has(w)||/^\d+$/.test(w)))break
          const phrase=span.join(' ')
          phrases.set(phrase,Math.max(phrases.get(phrase)||0,weight*size))
        }
      }
    }
  }
  for(const doc of docs){
    const all=new Map()
    for(const row of doc.rows){
      row.hits=new Map()
      const words=tokens(row.evidence)
      if(row.section!=='Contact'&&!uncertain(row.evidence)){
        for(let i=0;i<words.length;i++){
          for(let size=1;size<=3&&i+size<=words.length;size++){
            const original=words.slice(i,i+size).join(' '),term=original.toLowerCase()
            if(phrases.has(term)){
              row.hits.set(term,original)
              all.set(term,phrases.get(term))
            }
          }
        }
      }
      row.score=[...row.hits.keys()].reduce((sum,k)=>sum+phrases.get(k),0)
      const index=priority.indexOf(row.evidence)
      if(index>=0){
        row.score+=(priority.length-index)*100
        all.set('priority:'+index,(priority.length-index)*100)
      }
    }
    doc.score=[...all.values()].reduce((a,b)=>a+b,0)
    doc.chronology=doc.rows.some(r=>r.section==='PROFESSIONAL EXPERIENCE'&&/\b(?:19|20)\d{2}\b/.test(r.evidence))
  }
  // Preserve employer, role and date ordering in one base resume. Other versions
  // supply separate, sourced highlights, never bullets attached to a different job.
  const base=docs.slice(0,p.resumes?.length||1).sort((a,b)=>Number(b.chronology)-Number(a.chronology)||b.score-a.score)[0]
  const body=base?.rows||[]
  const seen=new Set(body.map(r=>key(r.evidence)))
  const covered=new Set(body.flatMap(r=>[...r.hits.keys()]))
  const extra=[]
  for(const row of docs.filter(d=>d!==base).flatMap(d=>d.rows).sort((a,b)=>b.score-a.score)){
    if(!row.score||seen.has(key(row.evidence))||!['PROFESSIONAL SUMMARY','SKILLS','PROFESSIONAL EXPERIENCE'].includes(row.section))continue
    if(row.section==='PROFESSIONAL EXPERIENCE'&&!row.bullet){
      if(row.hits.has(row.evidence.toLowerCase())&&tokens(row.evidence).length<=3&&!/\d{4}/.test(row.evidence)&&!job.title?.toLowerCase().includes(row.evidence.toLowerCase()))row.section='SKILLS'
      else if(!/[.!]$/.test(row.evidence)||/\b(?:19|20)\d\d\b/.test(row.evidence))continue
    }
    if(!priority.includes(row.evidence)&&![...row.hits.keys()].some(k=>!covered.has(k)))continue
    extra.push(row)
    seen.add(key(row.evidence))
    for(const k of row.hits.keys())covered.add(k)
    if(extra.length===6)break
  }
  const rows=[...body,...extra]
  const terms=new Map()
  for(const row of rows)for(const [k,v] of row.hits)terms.set(k,v)
  const keywords=[]
  for(const k of [...terms.keys()].sort((a,b)=>phrases.get(b)-phrases.get(a))){
    if(!keywords.some(v=>(' '+v.toLowerCase()+' ').includes(' '+k+' ')))keywords.push(terms.get(k))
    if(keywords.length===12)break
  }
  const contact=body.filter(r=>r.section==='Contact').map(r=>r.evidence)
  const output=[p.name,...(contact.some(line=>line.includes(p.email))?[]:[p.email]),...contact].filter(Boolean)
  const emitted=new Set()
  const section=(heading,list)=>{
    const content=[]
    for(const row of list){
      const id=key(row.evidence)
      if(emitted.has(id)&&heading!=='PROFESSIONAL EXPERIENCE')continue
      emitted.add(id)
      content.push((row.bullet?'- ':'')+row.evidence)
    }
    if(content.length)output.push('',heading,...content)
  }
  const rank=(a,b)=>b.score-a.score
  const select=s=>body.filter(r=>r.section===s)
  const experience=select('PROFESSIONAL EXPERIENCE')
  const highlights=extra.filter(r=>r.section!=='SKILLS')
  // For standalone pasted facts, promote the most relevant lines directly.
  if(!base?.chronology&&experience.every(r=>r.bullet||/[.!]$/.test(r.evidence)))experience.sort(rank)
  section('PROFESSIONAL SUMMARY',[...select('PROFESSIONAL SUMMARY'),...highlights])
  section('SKILLS',[...select('SKILLS'),...extra.filter(r=>r.section==='SKILLS')].sort(rank))
  // Keep role boundaries intact when a converter strips the bullet markers.
  const achievement=r=>r.bullet||(/[.!]$/.test(r.evidence)&&tokens(r.evidence).length>=5&&!/\b(?:19|20)\d{2}\b/.test(r.evidence))
  for(let i=0;i<experience.length;){
    if(!achievement(experience[i])){i++;continue}
    let end=i+1
    while(end<experience.length&&achievement(experience[end]))end++
    experience.splice(i,end-i,...experience.slice(i,end).sort(rank))
    i=end
  }
  section('PROFESSIONAL EXPERIENCE',experience)
  for(const heading of ['PROJECTS','EDUCATION','CERTIFICATIONS','ADDITIONAL INFORMATION'])section(heading,select(heading))
  return {resume:output.join('\n'),keywords,base:base?.name,used:[...new Set(rows.map(r=>r.source))]}
}
module.exports={sources,tailor,clean,headings,uncertain}
