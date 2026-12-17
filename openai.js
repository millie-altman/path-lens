const fs=require('node:fs')
const {parseEnv}=require('node:util')
const {check}=require('./agents')
const model='gpt-5.4-mini'
function configuration(demo=false){
  if(demo||process.env.NODE_ENV==='test')return {mode:'mock'}
  const env=fs.existsSync('.env')?parseEnv(fs.readFileSync('.env','utf8')):{}
  const key=env.OPENAI_API_KEY??process.env.OPENAI_API_KEY
  if((env.ALLOW_API_CALLS??process.env.ALLOW_API_CALLS)!=='true')return {mode:'mock'}
  return key?.trim()?{mode:'live',key:key.trim()}:{mode:'missing key'}
}
const cost=(input,output,search)=>((input*.75+output*4.5)/1e6+(search ? 0.01 : 0))
function estimate(body){
  const search=!!body.tools
  const tokens=Math.ceil(JSON.stringify(body).length/3)+(search?8000:0)
  return cost(tokens,body.max_output_tokens,search).toFixed(4)
}
// The sole model transport. Recheck the user's setting immediately before dispatch.
async function requestModel(plan,demo,entry){
  const {mode,key}=configuration(demo)
  check(mode===plan.mode,'API mode changed. Review the request again.')
  if(mode==='mock')return plan.mock()
  check(mode==='live'&&key,'Add OPENAI_API_KEY to .env first.')
  const response=await fetch('https://api.openai.com/v1/responses',{
    method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    redirect:'error',signal:AbortSignal.timeout(120000),body:JSON.stringify(plan.body)
  })
  check(response.ok,'OpenAI returned HTTP '+response.status+'. No retry was made.')
  const result=await response.json()
  const searches=result.output?.filter(o=>o.type==='web_search_call')||[]
  if(result.usage){
    entry.input=result.usage.input_tokens
    entry.output=result.usage.output_tokens
    entry.searches=searches.length
    entry.estimatedUSD=cost(entry.input,entry.output,searches.length>0).toFixed(5)
  }
  check(result.status==='completed','Incomplete response. Review API usage before trying again.')
  const parts=result.output.flatMap(o=>o.content||[]).filter(p=>p.type==='output_text')
  const urls=[...searches.flatMap(s=>s.action?.sources||[]),...parts.flatMap(p=>p.annotations||[])].map(x=>x.url).filter(Boolean)
  const raw=parts.map(p=>p.text).join('').trim().replace(/^```(?:json)?\s*|\s*```$/gi,'')
  try{return {data:JSON.parse(raw),urls}}
  catch{throw Error('Could not read the model response. No automatic retry.')}
}
module.exports={model,configuration,estimate,requestModel}
