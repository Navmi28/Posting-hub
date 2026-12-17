import app from './dist/server/index.js'
import {detail} from './banks.js'
import fs from 'node:fs'
const json=p=>JSON.parse(fs.readFileSync(p))
const sources=json('employers.json'),items=json('collected.tmp'),out=fs.existsSync('reports.json')?json('reports.json'):{}
const read=async url=>(await app.fetch(new Request('https://localhost/read',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url})}))).json()
const student=/\b(interns?|internships?|co[- ]?op|students?|trainees?|apprentices?|new grad(?:uate)?s?|stage|stagiaire|placement)\b/i
async function update([name,url]){
 let rows=[],programs=[],via='',seen=new Set()
 if(url.includes('myworkdayjobs')){
 const d=await read(url)
 for(const r of Object.values(d.summaries||{})){
 if(!student.test(r[1])&&!url.includes('workerSubType='))continue
 r[6]=name+' • '+r[6].split(' • ').slice(1).join(' • ')
 rows.push(r)
 }
 }else for(const j of items[name]||[]){
 if(j.program){programs.push([j.title,j.url]);continue}
 if(seen.has(j.url))continue
 seen.add(j.url)
 if(j.via)via=j.via
 const row=detail(name,j.title,j.body||'',j.location,j.start,j.end,j.url).row
 if(j.term&&j.term!=='N/A'){
 const terms=j.term.split(', ').filter(t=>{const [season,y]=t.split(' ');return !Number(y)||Date.now()<Date.UTC(+y,({Winter:4,Spring:6,Summer:9,Fall:12}[season]||12),1)})
 if(!terms.length)continue
 row[0]=terms.join(', ')
 }
 if(j.individual){row[0]=j.term||"";row[2]=j.duration||"";row[7]=row[8]=""}
 if(j.via)row[6]+=' • '+j.via
 rows.push(row)
 }
 if(rows.length||programs.length)out[name]={checked:new Date().toISOString(),rows,programs,via}
 console.log(name,rows.length,programs.length)
}
let next=Object.entries(sources).filter(([n])=>Object.hasOwn(items,n))
await Promise.all(Array.from({length:4},async()=>{while(next.length)await update(next.shift())}))
fs.writeFileSync('reports.json',JSON.stringify(out))
