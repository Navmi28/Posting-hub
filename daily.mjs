import app from './dist/server/index.js'
import fs from 'node:fs'
const board=JSON.parse(fs.readFileSync('watch.json'))
const read=async url=>(await app.fetch(new Request('https://localhost/read',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url})}))).json()
const old=fs.existsSync('daily.json')?JSON.parse(fs.readFileSync('daily.json')):{}
const known=new Set(old.seen||[])
const rows=new Map(),issues=[],queue=[],backup=new Map()
for(const [name,url] of Object.entries(board)){
 const r=await read(url)
 if(!r.links||r.total>r.links.length){issues.push(name+' listing incomplete or unavailable');continue}
 console.log(name,r.links.length)
 for(const u of r.links){queue.push(u);if(r.summaries?.[u])backup.set(u,r.summaries[u])}
}
async function consume(){
 while(queue.length){
 const u=queue.shift()
 let r=await read(u)
 if(!r.row){issues.push(u);if(backup.has(u)){r.row=backup.get(u);r.row[6]+=' • Listing only'}}
 if(r.row)rows.set(r.row[5],r.row)
 }
}
await Promise.all(Array.from({length:4},consume))
if(!rows.size)throw Error('No jobs returned')
const fresh=old.checked?[...rows.keys()].filter(x=>!known.has(x)):[]
const result={checked:new Date().toISOString(),rows:[...rows.values()],fresh,issues,seen:[...new Set([...known,...rows.keys()])]}
fs.writeFileSync('daily.json',JSON.stringify(result));console.log(rows.size,issues.length)
// Keep each bank's last complete snapshot if today's upstream check was partial.
const reports=JSON.parse(fs.readFileSync('reports.json'))
for(const name of Object.keys(board)){
 const matched=result.rows.filter(r=>r[6].split(' • ')[0]===name)
 const host=new URL(board[name]).hostname
 const broken=issues.some(v=>v.startsWith(name+' listing')||v.startsWith('https://'+host+'/'))
 if(!broken&&matched.length)reports[name]={checked:result.checked,rows:matched}
}
fs.writeFileSync('reports.json',JSON.stringify(reports))
