import {parseDescription} from './description.js'
import {parseDocument,DomUtils as D} from 'htmlparser2'
const configs={
 td:['TD','TD_Bank_Careers','jobFamily','de769652963501ab29a8b80c0704c3aa'],
 bmo:['BMO','External','company','99ba898c88ac011c8a873c01f2016c06'],
 cibc:['CIBC','search','jobFamilyGroup','4bbe6c74e8a7013edb3931a881012710']
}
const text=h=>D.textContent(parseDocument(h.replace(/<[^>]*>/g,' $& '))).replace(/\s+/g,' ').trim()
const find=(s,re)=>s.match(re)?.[0]||''
const date=s=>s&&!isNaN(Date.parse(s))?new Date(s).toISOString().slice(0,10):''
export function detail(name,title,description,location,start,end,url){
 if(!title)return {error:name+' • No title found'}
 const t=title+' '+description
 const facts=parseDescription(title,description)
 const {term,duration,contact,email}=facts
 start=start||facts.start
 end=end||facts.end
 const info=[name,location,facts.note,find(t,/\b(?:hybrid|remote|on-site)\b/i)].filter(Boolean).join(' • ')
 return {row:[term,title,duration,date(start),date(end),url,info,contact,email]}
}
const headers={'User-Agent':'Posting Desk/1.0',Accept:'application/json','Accept-Language':'en-US'}
async function request(url,options={}){
 const res=await fetch(url,{redirect:'follow',headers,...options})
 if(!res.ok)throw Error('HTTP '+res.status)
 return res
}
async function workday(u,key,only){
 const [name,site,filter,value]=configs[key]||[key,u.pathname.split("/").filter(Boolean).filter(x=>!/^\w\w-\w\w$/.test(x))[0]]
 if(!/^[\w-]+$/.test(site||""))return {error:"Missing Workday board name"}
 const origin=u.hostname.endsWith('.myworkdayjobs.com')?u.origin:'https://'+key+'.wd3.myworkdayjobs.com'
 const base=origin+'/wday/cxs/'+key+'/'+site
 const root=origin+'/en-US/'+site
 const job=u.pathname.match(/\/job\/.+/i)?.[0]
 if(job&&u.hostname.endsWith('.myworkdayjobs.com')){
 const j=(await (await request(base+job)).json()).jobPostingInfo
 if(!j||j.canApply===false&&j.isExpired)return {error:name+' • Posting unavailable'}
 return detail(name,j.title,text(j.jobDescription||''),j.location,j.startDate,j.endDate,root+job)
 }
 const params=u.searchParams
 const appliedFacets={}
 for(const [k,v] of params)if(/^[a-zA-Z_]+$/.test(k)&&/^[a-f0-9]{32}$/i.test(v))(appliedFacets[k]??=[]).push(v)
 let searchText=params.get('q')||params.get('keywords')||''
 const req=key==='bmo'&&u.pathname.match(/R\d{8,}/i)?.[0]
 if(req)searchText=req
 if(!filter&&!searchText&&!Object.keys(appliedFacets).length&&only) return {error:"Paste a filtered Workday student search or a direct posting, or deselect the student filter."}
 if(filter&&!searchText&&!Object.keys(appliedFacets).some(k=>/jobFamily|workerSubType|company/i.test(k)))appliedFacets[filter]=[value]
 const links=new Set(),summaries={}
 let total=0
 for(let offset=0;offset<500;offset+=20){
 const data=await (await request(base+'/jobs',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({appliedFacets,searchText,limit:20,offset})})).json()
 if(!offset)total=data.total
 for(const j of data.jobPostings){
 const url=root+j.externalPath
 links.add(url)
 summaries[url]=detail(name,j.title,'',j.locationsText,'','',url).row
 }
 if(!data.jobPostings.length||offset+20>=total)break
 }
 return {links:[...links],total,bank:name,summaries}
}
async function scotia(u){
 const read=async v=>parseDocument(await (await request(v,{headers:{...headers,Accept:'text/html'}})).text())
 if(u.pathname.includes('/job/')){
 const doc=await read(u.href)
 const prop=k=>D.findOne(e=>e.attribs.itemprop===k,doc.children)
 const val=k=>{const e=prop(k);return e?.attribs.content||(e?D.textContent(e).trim():'')}
 return detail('Scotiabank',val('title'),prop('description')?text(D.getOuterHTML(prop('description'))):'',[val('addressLocality'),val('addressRegion'),val('addressCountry')].filter(Boolean).join(', '),val('datePosted'),val('validThrough'),u.origin+u.pathname)
 }
 if(!/^\/(go|search)\//.test(u.pathname))u=new URL('https://jobs.scotiabank.com/go/Student-&-New-Grad-Jobs/2298417/')
 const go=u.pathname.startsWith('/go/')
 if(go)u.pathname=u.pathname.replace(/(\/go\/[^/]+\/\d+\/)\d+\/?$/,'$1')
 else u.searchParams.delete('startrow')
 const links=new Set()
 let total=0
 for(let n=0;n<500;n+=25){
 const v=new URL(u)
 if(n){if(go)v.pathname+=n+'/';else v.searchParams.set('startrow',n)}
 const doc=await read(v.href)
 const label=D.findOne(e=>e.attribs.class==='paginationLabel',doc.children)
 if(!n&&label)total=Number(D.textContent(label).match(/of\s+([\d,]+)/i)?.[1]?.replaceAll(',',''))||0
 const prev=links.size
 for(const a of D.getElementsByTagName('a',doc.children,true)){
 const h=a.attribs.href
 if(h?.startsWith('/job/'))links.add(u.origin+h.split('?')[0])
 }
 if(links.size===prev||links.size>=total)break
 }
 return {links:[...links],total:total||links.size,bank:'Scotiabank'}
}
export async function bank(u,only){
 const h=u.hostname
 let key=h.match(/^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/)?.[1]
 if(h==='jobs.bmo.com'||h==='careers.bmo.com')key='bmo'
 if(h==='careers.td.com'&&!u.pathname.includes('/job/'))key='td'
 if(h==='www.cibc.com'&&/students|careers/i.test(u.pathname))key='cibc'
 const sc=h==='jobs.scotiabank.com'||h==='www.scotiabank.com'&&/students|careers/i.test(u.pathname)
 if(!key&&!sc)return
 try{
 const result=await (sc?scotia(u):workday(u,key,only))
 if(result.links&&!result.links.length)return {error:'No matching openings returned. Check the listing.'}
 return result
 }catch(e){return {error:(sc?'Scotiabank':configs[key]?.[0]||key)+' • '+e.message.slice(0,100)}}
}
