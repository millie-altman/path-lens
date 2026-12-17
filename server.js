const fs=require('node:fs')
const http=require('node:http')
const {randomUUID}=require('node:crypto')
const A=require('./agents')
const ai=require('./ai-actions').controller()
const {configuration}=require('./openai')
const docs=require('./documents')
const {create,run}=require('./workspace')
const {allowed}=require('./connectors')
const port=Number(process.env.PORT||3000)
const file='.path-lens.json'
const testMode=process.env.NODE_ENV==='test'
let local=!testMode&&fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):create(false)
let samples=create(true),busy=false
const csrf=randomUUID()
const assets={
 '/ai.js':['text/javascript','public/ai.js'],
 '/resumes.js':['text/javascript','public/resumes.js'],
 '/style.css':['text/css','public/style.css'],
 '/app.js':['text/javascript','public/app.js'],
 '/icons.js':['text/javascript','node_modules/lucide/dist/umd/lucide.min.js'],
 '/logo.svg':['image/svg+xml','public/logo.svg'],
 '/font.woff2':['font/woff2','node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2']
}
function view(db,demo){
  return {...db,demo,csrf,aiMode:configuration(demo).mode,queries:A.queries(db.profile),searchEnabled:!demo&&allowed('SEARCH_URLS').length>0,
    jobs:db.jobs.map(j=>({...j,token:A.snapshot(j,db.profile),enabled:demo||allowed('FORM_URLS').includes(j.apply),relevant:A.relevant(db.profile,j)}))}
}
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  const host=req.headers.host
  if(!['localhost:'+port,'127.0.0.1:'+port].includes(host))return res.writeHead(403).end()
  if(Object.hasOwn(assets,req.url)){
    const [type,path]=assets[req.url]
    return res.writeHead(200,{'Content-Type':type}).end(fs.readFileSync(path))
  }
  if(!['/','/demo'].includes(req.url))return res.writeHead(404).end()
  const demo=req.url==='/demo'
  const current=()=>demo?samples:local
  if(req.method==='GET'){
    const state=JSON.stringify(view(current(),demo)).replaceAll('<','\\u003c')
    return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(fs.readFileSync('public/index.html','utf8').replace('STATE_JSON',()=>state))
  }
  if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-path-lens']!==csrf)return res.writeHead(403).end()
  if(busy)return res.writeHead(409).end('Another action is in progress.')
  busy=true
  try{
    let raw=''
    req.setEncoding('utf8')
    const limit=req.headers['x-resume-upload']==='1'?35000000:1500000
    for await(const part of req){raw+=part;A.check(raw.length<limit,'Input too large.')}
    const cmd=JSON.parse(raw)
    A.check(current().rev===cmd.rev,'Workspace changed. Reload before continuing.')
    if(cmd.op==='previewAI'){
      const quote=ai.prepare(current(),demo,cmd)
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(quote))
    }
    if(cmd.op==='parse'){
      A.check(!demo,'Use My workspace to upload personal resumes.')
      const parsed=await docs.parse(cmd.data)
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(parsed))
    }
    if(cmd.op==='word'){
      const j=current().jobs.find(x=>x.id===cmd.id)
      A.check(j?.draft?.resume,'Save your draft first.')
      const doc=await docs.exportWord(j.draft.resume)
      return res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}).end(doc)
    }
    const db=structuredClone(current())
    function save(){
      db.rev++
      if(demo)samples=structuredClone(db)
      else{
        if(!testMode){
          fs.writeFileSync(file+'.tmp',JSON.stringify(db),{mode:0o600})
          fs.renameSync(file+'.tmp',file)
        }
        local=structuredClone(db)
      }
    }
    const result=cmd.op==='runAI'?await ai.execute(db,demo,cmd,save):await run(db,demo,cmd,save)
    save()
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({state:view(db,demo),...result}))
  }catch(e){res.writeHead(400).end(e.message)}
  finally{busy=false}
}).listen(port,'127.0.0.1',()=>console.log('Path Lens at http://127.0.0.1:'+port))
