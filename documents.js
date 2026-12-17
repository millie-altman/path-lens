const {execFile}=require('node:child_process')
const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const {check}=require('./agents')
function convert(binary,args,input){
  return new Promise((resolve,reject)=>{
    const child=execFile(binary,args,{windowsHide:true,encoding:'buffer',timeout:15000,maxBuffer:2000000},(err,out)=>err?reject(err):resolve(out))
    child.stdin.on('error',()=>{})
    child.stdin.end(input)
  })
}
const word=(mode,data)=>convert('python',['-I',path.join(__dirname,'documents.py'),mode],data)
async function pdf(data){
  check(data.subarray(0,5).toString()==='%PDF-','Invalid PDF.')
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'path-lens-'))
  const file=path.join(dir,'input.pdf'),output=path.join(dir,'output.txt')
  try{
    await fs.writeFile(file,data,{mode:0o600})
    const tool=process.env.PDFTOTEXT||(process.platform==='win32'?'C:/Program Files/Git/ucrt64/bin/pdftotext.exe':'pdftotext')
    await convert(tool,['-enc','UTF-8','-nopgbrk',file,output])
    check((await fs.stat(output)).size<1000000,'PDF too long.')
    return await fs.readFile(output)
  }finally{
    await Promise.all([file,output].map(f=>fs.rm(f,{force:true})))
    await fs.rmdir(dir)
  }
}
async function parse(files){
  check(Array.isArray(files)&&files.length>0&&files.length<=5,'Choose one to five resumes.')
  const results=[]
  for(const file of files){
    const {name,base64}=file
    check(typeof name==='string'&&name.length<=255&&/\.(txt|docx|pdf)$/i.test(name),'Choose PDF, DOCX or TXT files.')
    const data=Buffer.from(base64,'base64')
    check(data.length>0&&data.length<=5*1024*1024,'Each file must be nonempty and at most 5 MB.')
    let text
    try{
      const bytes=/\.pdf$/i.test(name)?await pdf(data):/\.docx$/i.test(name)?await word('extract',data):data
      text=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f]/g,' ').trim()
    }catch{throw Error('Cannot parse '+name+'. Use an unlocked text PDF, DOCX or UTF-8 TXT.')}
    check(/[\p{L}\p{N}]/u.test(text),'No readable text in '+name+'. Scanned images need OCR first.')
    check(text.length<=80000,name+' exceeds 80,000 characters.')
    results.push({name,text})
  }
  return results
}
module.exports={parse,exportWord:text=>word('export',text)}
