const aiLabels={search:'Search the web',analysis:'Analyze fit',resume:'Tailor resume',letter:'Tailor cover letter',fill:'Fill application'}
function aiButton(step){
  return button('ai-'+step,aiLabels[step],'sparkles','ai-button')
}
function aiPanel(j){
  if(j.pending||['approved','submitted'].includes(j.stage))return ''
  const methods=j.draft?.methods||{}
  const prior=Object.entries(methods).map(([k,v])=>aiLabels[k]+' · '+v)
  return `<section class="ai-panel"><header><strong>AI tools</strong><span>${h(db.aiMode)} · review first</span></header>
    <div class="actions">${aiButton('analysis')}${j.fit?['resume','letter','fill'].map(aiButton).join(''):''}</div>
    ${prior.length?'<p>'+h(prior.join(' / '))+'</p>':''}</section>`
}
function activity(){
  show('API usage',`<p>Mode · ${h(db.aiMode)}. No background requests or automatic retries. Each run needs its own confirmation.</p>
    ${db.demo?'<p>This sample workspace always uses mock mode.</p>':'<p>Live mode requires OPENAI_API_KEY and ALLOW_API_CALLS=true in your local .env file. Set ALLOW_API_CALLS=false to turn it off. Settings are checked again before sending.</p>'}
    <h3>Recent attempts</h3>${(db.activity||[]).map(a=>`<section class="evidence"><strong>${h(a.action)} · ${h(a.mode)}</strong><p>${h(a.job)}<br>${h(new Date(a.at).toLocaleString())} · ${h(a.status)}<br>${h(a.model)} · ${a.mode==='mock'?'$0 · no request':a.estimatedUSD?'~$'+h(a.estimatedUSD)+' · '+h(a.input)+' input / '+h(a.output)+' output tokens':'Cost unknown · check provider usage'}</p></section>`).join('')||'<p>No API actions yet.</p>'}
    <p>Last 100 attempts. Cost estimates use published standard rates. Check OpenAI usage for actual charges.</p>`)
}
async function previewAI(step){
  if(busy)return
  if(step==='fill'&&!job()?.questions?.trim()){
    return show('Fill application','<p>Name and email come from your profile. Add screening questions under Edit posting or use Check form on a supported form. No API request is needed yet.</p>')
  }
  const query=$('#ai-query')?.value
  busy=true
  try{
    const r=await fetch(location.pathname,{method:'POST',headers:{'X-Path-Lens':db.csrf},body:JSON.stringify({op:'previewAI',id,rev:db.rev,data:{step,query}})})
    if(!r.ok)throw Error(await r.text())
    const quote=await r.json()
    if(modal.open)modal.close()
    const live=quote.mode==='live',missing=quote.mode==='missing key'
    const details={
      search:'Sends only the query below. One web search tool call at most. New sourced results go to My jobs.',
      analysis:'Sends this posting and resume facts. Replaces the fit assessment. Leaves your draft untouched.',
      resume:'Sends this posting and resume facts. Replaces the resume using ranked source lines.',
      letter:'Sends this posting and resume facts. Replaces the cover letter using selected evidence in a verified template.',
      fill:'Sends posting, resume facts and screening questions. Fills blank answers in your local draft. Does not touch an employer website or submit anything.'
    }
    show(quote.title,`<div class="notice"><strong>${live?'Live request':missing?'Missing API key':'Mock mode · $0 · no external call'}</strong><br>${h(quote.body.model)} · 1 request if live · ~$${h(quote.estimate)} estimated</div>
    <p>${h(details[step])}${['resume','letter','fill'].includes(step)&&!job()?.draft?' The remaining draft fields start from the free local template.':''}</p>
    <p>${live?'The estimate is not a spending cap. No automatic retries.':db.demo?'Sample mode always runs locally.':'Live use requires OPENAI_API_KEY and ALLOW_API_CALLS=true in .env. Preview again after changes.'}</p>
    <details class="payload"><summary>Review exact request data</summary><pre>${h(JSON.stringify({...quote.body,input:JSON.parse(quote.body.input)},null,2))}</pre></details>
    <input type="hidden" name="ticket" value="${h(quote.ticket)}">`,missing?'':'runAI',live?'Send 1 request':'Run mock step')
  }catch(e){notify(e.message)}finally{busy=false}
}
