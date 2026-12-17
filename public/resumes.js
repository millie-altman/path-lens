function resumeManager(initial){
  const root=$('#resumes')
  root.innerHTML=`<header><strong>Resume library</strong><b></b></header>
    <input type="file" id="files" accept=".pdf,.docx,.txt" multiple hidden>
    <button type="button" class="upload">${icon('upload')}Upload resumes</button>
    <p>PDF, DOCX or TXT · 5 MB each. Review the parsed text before saving. Only text and filenames are saved locally.</p>
    <div class="file-status" role="status"></div><div class="files"></div>`
  const input=root.querySelector('input'),choose=root.querySelector('button'),status=root.querySelector('.file-status')
  const save=modal.querySelector('footer .primary')
  const update=()=>{
    const count=root.querySelectorAll('details').length
    root.querySelector('b').textContent=count+' / 5'
    choose.disabled=count>=5||save.disabled
  }
  function append({name,text},open=false){
    const row=document.createElement('details')
    row.innerHTML=`<summary>${h(name)}</summary><textarea aria-label="Parsed text for ${h(name)}" rows="9" maxlength="80000" required></textarea><button type="button">Remove resume</button>`
    row.querySelector('textarea').value=text
    row.querySelector('textarea').oninvalid=()=>row.open=true
    row.querySelector('button').onclick=()=>{row.remove();status.textContent='';update()}
    row.open=open
    root.querySelector('.files').append(row)
  }
  initial.forEach(file=>append(file))
  update()
  lucide.createIcons()
  choose.onclick=()=>input.click()
  input.onchange=async()=>{
    const files=[...input.files]
    input.value=''
    if(!files.length)return
    status.classList.add('error')
    if(files.length+root.querySelectorAll('details').length>5){
      status.textContent='Keep up to five resumes. Remove a file or choose fewer.';return
    }
    if(files.some(f=>!f.size||f.size>5*1024*1024||!/[.](pdf|docx|txt)$/i.test(f.name))){
      status.textContent='Select nonempty PDF, DOCX or TXT files up to 5 MB each.';return
    }
    save.disabled=true;update()
    status.classList.remove('error')
    status.textContent='Parsing locally…'
    try{
      const data=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onerror=()=>reject(Error('Could not read '+file.name))
        reader.onload=()=>resolve({name:file.name,base64:reader.result.split(',')[1]})
        reader.readAsDataURL(file)
      })))
      const response=await fetch(location.pathname,{method:'POST',headers:{'X-Path-Lens':db.csrf,'X-Resume-Upload':'1'},body:JSON.stringify({op:'parse',rev:db.rev,data})})
      if(!response.ok)throw Error(await response.text())
      const parsed=await response.json()
      parsed.forEach((file,i)=>append(file,i===0))
      status.textContent='Parsed '+parsed.length+'. Open each file to review or edit.'
    }catch(e){status.classList.add('error');status.textContent=e.message}
    finally{save.disabled=false;update()}
  }
}
function reviewedResumes(){
  return [...document.querySelectorAll('#resumes details')].map(row=>({name:row.querySelector('summary').textContent,text:row.querySelector('textarea').value}))
}
async function downloadResume(j){
  try{
    const response=await fetch(location.pathname,{method:'POST',headers:{'X-Path-Lens':db.csrf},body:JSON.stringify({op:'word',id:j.id,rev:db.rev})})
    if(!response.ok)throw Error(await response.text())
    const a=document.createElement('a')
    a.href=URL.createObjectURL(await response.blob())
    a.download=(j.company+'-'+j.title).replace(/[^a-z0-9-]+/gi,'-')+'-resume.docx'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }catch(e){notify(e.message)}
}
function atsPanel(d){
  const ats=d.ats
  const words=ats?.keywords.filter(k=>d.resume.toLowerCase().includes(k.toLowerCase()))||[]
  return `<section class="ats"><header><strong>ATS resume</strong>${button('word','Resume .docx','download')}</header>
    ${ats?`<p>Base: ${h(ats.base)} · ${ats.used.length} source(s) used</p>
    <div class="chips">${words.map(w=>'<span>'+h(w)+'</span>').join('')||'No shared keywords detected.'}</div>
    <p>Shared wording from this posting and your resume. Check the final order and contact details before applying.</p>`:'<p>This older draft predates keyword matching.</p>'}</section>`
}
