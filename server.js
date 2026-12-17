import reports from './reports.json'
import watch from './watch.json'
import daily from './daily.json'
import sheets from './sheets.txt'
import {parseDescription} from './description.js'
import {board} from './boards.js'
import {bank} from "./banks.js"

import html from './index.html'
import lib from './node_modules/exceljs/dist/exceljs.min.js'
import client from './excel.txt'
import sample from './RBC.xlsx'
import {parseDocument,DomUtils} from 'htmlparser2'
const txt=h=>DomUtils.textContent(parseDocument(h||'')).replace(/\s+/g,' ').trim()
const match=(s,r)=>s.match(r)?.[1]||''
function safe(u){
 return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname)&&!/(\.local|\.internal|\.localhost)$/.test(u.hostname)
}
function extract(h,u){
 const root=parseDocument(h),tags=name=>DomUtils.getElementsByTagName(name,root.children,true)
 const scripts=tags('script')
 const meta=key=>tags('meta').find(el=>(el.attribs.property||el.attribs.name)?.toLowerCase()===key)?.attribs.content?.trim()||''
 const structured=node=>{
 if(Array.isArray(node))return node.flatMap(structured)
 if(!node||typeof node!=='object')return []
 if([node['@type']].flat().some(type=>typeof type==='string'&&/(^|[/#])JobPosting$/.test(type)))return [node]
 return [node['@graph'],node.mainEntity].flatMap(structured)
 }
 let j={},rbc=u.hostname==='jobs.rbc.com'
 if(rbc){
 const raw=scripts.map(s=>DomUtils.textContent(s)).find(s=>s.includes('phApp.ddo = '))
 if(raw){
 const a=raw.split('phApp.ddo = ')[1]
 let obj
 for(const part of a.matchAll(/}\s*;/g)){try{obj=JSON.parse(a.slice(0,part.index+1));break}catch{}}
 const l=obj?.eagerLoadRefineSearch
 if(l?.data?.jobs?.length){
 const links=l.data.jobs.map(x=>'https://jobs.rbc.com/ca/en/job/'+x.jobId)
 const n=Number(u.searchParams.get('from'))+links.length
 if(n<l.totalHits){u.searchParams.set('from',n);links.unshift(u.href)}
 return {links,total:l.totalHits}
 }
 j=obj?.jobDetail?.data?.job||{}
 }
 }
 for(const el of scripts){
 if(el.attribs.type?.split(';')[0].trim().toLowerCase()==='application/ld+json'&&!j.title)try{
 const d=JSON.parse(DomUtils.textContent(el))
 const postings=structured(d);if(postings.length===1)j=postings[0];else if(postings.length>1){const links=postings.map(x=>x.url).filter(x=>x&&safe(new URL(x,u))).map(x=>new URL(x,u).href);if(links.length)return {links,total:postings.length,bank:u.hostname,partial:true,note:'Check for additional results on the source page.'}}
 }catch{}
 }
 const prop=k=>DomUtils.findOne(e=>e.attribs.itemprop===k,root.children)
 const val=k=>{const e=prop(k);return e?.attribs.content||(e?DomUtils.textContent(e).trim():'')}
 if(!j.title&&val('title')&&prop('description'))j={title:val('title'),description:val('description'),datePosted:val('datePosted'),validThrough:val('validThrough'),location:val('addressLocality'),hiringOrganization:{name:val('hiringOrganization')}}
 const main=tags('main')[0]||tags('article')[0]||root
 const heading=DomUtils.getElementsByTagName('h1',main.children,true)[0]||tags('h1')[0]
 scripts.forEach(s=>DomUtils.removeElement(s))
 const visible=txt(DomUtils.getOuterHTML(main).replace(/<[^>]+>/g,' $& '))
 const description=txt(String(j.description||meta('og:description')||meta('description')).replace(/<[^>]+>/g,' $& '))
 const body=[...new Set([description,visible])].join(' ')
 const headingText=heading&&DomUtils.textContent(heading).replace(/\s+/g,' ').trim()
 const metadataTitle=meta('og:title')||meta('twitter:title')
 const detailSections=body.match(/\b(?:job description|responsibilities|qualifications|what you['\u2019]ll do|what you['\u2019]ll need|about (?:the|this) (?:job|role)|application deadline|requirements)\b/gi)||[]
 const distinctSections=new Set(detailSections.map(label=>label.toLowerCase()))
 const apply=tags('a').concat(tags('button')).some(el=>/^(?:apply(?: now| for (?:this|the) (?:job|position|role))?|submit (?:your )?application)$/i.test(DomUtils.textContent(el).replace(/\s+/g,' ').trim()))
 const genericHeading=/^(?:jobs?|careers?|opportunities|open positions|job openings|search(?: jobs)?|join (?:our|the) team|apply now|job details|access denied|sign in)(?:\s*[|:]|$)/i
 const title=[j.title,headingText,metadataTitle].find(value=>typeof value==='string'&&value.trim()&&(value===j.title||!genericHeading.test(value)))?.trim()
 const closed=/\b(?:this (?:job|posting|position|opening) (?:has been filled|is no longer available|has expired)|no longer accepting applications|posting has expired)\b/i
 if(closed.test(visible.slice(0,3000)))return {error:'Expired posting'}
 const inferred=!j.title
 const looksLikePosting=distinctSections.size>=2||(apply&&distinctSections.size>=1)
 if(title&&(!inferred||looksLikePosting)){
 const t=title+' '+body
 const facts=parseDescription(title,body)
 const {term,duration}=facts
 const iso=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toISOString().slice(0,10):''
 const start=iso(j.postedDate||j.datePosted)||facts.start
 const end=iso(j.postingEndDate||j.validThrough)||facts.end
 const info=[rbc?"RBC":j.hiringOrganization?.name||u.hostname,j.location||[j.jobLocation].flat()[0]?.address?.addressLocality,facts.note,match(t,/\b(hybrid|remote|on-site)\b/i)]
 if(end&&/day prior to the application deadline/i.test(t)&&Date.parse(end))info.push('Apply by '+new Date(Date.parse(end)-86400000).toISOString().slice(0,10)+' at 11:59 PM (day before expiry)')
 return {note:inferred?'Details extracted from the public page. Verify missing fields against the source.':undefined,row:[term,title,duration,start.slice(0,10),end,u.href,info.filter(Boolean).join(' • '),facts.contact,facts.email]}
 }
 if(/\/(?:jobs?|positions?)\/(?:\d{4,}|[\da-f-]{25,})(?:\/|$)/i.test(u.pathname)||/job (?:has been filled|is no longer available)|posting has expired/i.test(body.slice(0,1000)))return {error:'No active job details found at this link.'}
 const links=new Set()
 for(const s of scripts)if(s.attribs.type==='application/ld+json')try{
 const data=JSON.parse(DomUtils.textContent(s))
 for(const item of [data].flat().flatMap(x=>x['@graph']||x).flatMap(x=>x.itemListElement||[])){
 const href=item.url||item.item?.url||item.item
 if(typeof href==='string'&&/job|careers|position|opening/i.test(href)){const v=new URL(href,u);if(safe(v)&&v.href!==u.href)links.add(v.href)}
 }
 }catch{}
 for(const a of tags('a'))try{
 if(!a.attribs.href)continue;const v=new URL(a.attribs.href,u);v.hash=''
 if(safe(v)&&v.href!==u.href&&(/\/(jobs?|positions?|postings?|vacancies|openings?)\/[^/?]+|[?&](jobid|gh_jid)=/i.test(v.href)||a.attribs.rel==='next'||(/^next(?: page)?/i.test(a.attribs['aria-label']||DomUtils.textContent(a).trim())&&v.origin===u.origin)||/^(?:jobs\.(?:ashbyhq\.com|lever\.co|smartrecruiters\.com)|job-boards\.greenhouse\.io|[\w-]+\.wd\d+\.myworkdayjobs\.com)$/.test(v.hostname)||/\b(?:co-op|internship|intern|student)\b/i.test(DomUtils.textContent(a))&&/careers?|openings|positions/i.test(v.pathname)))links.add(v.href)
 }catch{}
 return links.size?{links:[...links].slice(0,500),partial:true,note:"Only visible links could be checked. Verify coverage on the original page."}:{error:'No readable posting found. Check for a closed or interactive page.'}
}
export default {async fetch(req){
 const path=new URL(req.url).pathname
 if(path==='/backups.json'){
 const all={...reports}
 for(const name of Object.keys(watch)){
 const rows=daily.rows.filter(r=>r[6].split(' • ')[0]===name)
 if(!all[name]&&rows.length&&!daily.issues.some(v=>v.startsWith(name+' listing')))all[name]={checked:daily.checked,rows}
 }
 return Response.json(all,{headers:{'Cache-Control':'no-store'}})
 }
 if(path==='/daily.json'){const {seen,...report}=daily;return Response.json(report,{headers:{'Cache-Control':'no-store'}})}
 if(path==='/sheets.txt')return new Response(sheets,{headers:{'Content-Type':'text/plain;charset=utf-8'}})
 if(path==='/')return new Response(html,{headers:{'Content-Type':'text/html;charset=utf-8','X-Robots-Tag':'noindex'}})
 if(path==='/excel.js')return new Response(lib+'\n;'+client,{headers:{'Content-Type':'application/javascript;charset=utf-8'}})
 if(path==='/static/RBC.xlsx')return new Response(sample.slice(),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}})
 if(path!='/read'||req.method!=='POST'||!req.headers.get('content-type')?.includes('application/json'))return new Response('Missing',{status:404})
 try{
 const {url,only=true,pageOnly=false}=await req.json();let u=new URL(url)
 for(const name of ['IBM Consulting','Bain','Infosys','Tata Consultancy Services (TCS)']){
 const d=reports[name]
 if(!d||Date.now()-Date.parse(d.checked)>36*3600000)continue
 const row=d.rows.find(r=>r[5].split('#')[0]===u.href.split('#')[0])
 if(!row)continue
 const response=await fetch(row[5],{headers:{'User-Agent':'Posting Desk/1.0'}})
 if(!response.ok)return Response.json({error:'HTTP '+response.status})
 const pdf=name==='IBM Consulting'
 const body=pdf?'':await response.text()
 if(/this (job|position) (has been filled|is no longer available)|募集終了/i.test(body))return Response.json({error:'Expired posting'})
 const verified=pdf?new TextDecoder().decode((await response.arrayBuffer()).slice(0,5))==='%PDF-':
 name==='Bain'?body.includes('folderId='+u.searchParams.get('jobid')):
 name==='Infosys'?body.includes(row[1])&&body.includes(u.searchParams.get('Areq')):
 body.includes('ソリューションエンジニア')&&body.includes('tcs'+u.pathname.slice(-4))
 return Response.json(verified?{row,individual:true}:{error:'Could not verify individual listing'})
 }
 for(let i=0;i<5&&safe(u);i++){
 if(!pageOnly&&/^[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com$/.test(u.hostname)&&! /^(td|bmo|cibc)\./.test(u.hostname)&&u.pathname.includes('/job/')){
 try{
 const page=await fetch(u.href,{redirect:'manual',headers:{Accept:'text/html','User-Agent':'Posting Desk/1.0'}})
 if(page.ok){
 const h=await page.text()
 if(h.includes('JobPosting')){
 const result=extract(h,u)
 if(result.row)return Response.json(result)
 }
 }
 }catch{}
 }
 if(!pageOnly){
 const special=await board(u,only)||await bank(u,only)
 if(special)return Response.json({...special,inspect:!!(special.rows||special.row)&&!special.error})
 }
 const isRBC=u.hostname==='jobs.rbc.com'
 const listing=isRBC&&u.pathname.replace(/\/$/,'')==='/ca/en/featuredopportunities/student-early-talent-jobs'
 const id=isRBC&&u.pathname.match(/^\/ca\/en\/job\/(R-\d+)/)?.[1]
 const backup=()=>Response.json({error:'RBC did not return complete live results. Try again later.'})
 let r
 try{r=await fetch(u.href,{redirect:'manual',headers:{'User-Agent':'Posting Desk/1.0',Accept:'text/html'}})}catch{if(listing||id)return backup();throw Error()}
 if(!r.ok&&(listing||id)&&r.status>=400)return backup()
 if(r.status>=300&&r.status<400&&r.headers.has('location')){const next=new URL(r.headers.get('location'),u);if(/\/jobs?\/\d{4,}/i.test(u.pathname)&&!next.href.includes(u.pathname.match(/\/jobs?\/(\d{4,})/i)[1]))return Response.json({error:'Job redirected away from its posting. Check whether it closed.'});u=next;continue}
 if(!r.ok)return Response.json({error:'HTTP '+r.status+' • Page unavailable'})
 if(!r.headers.get('content-type')?.includes('html'))break
 let h='',decoder=new TextDecoder()
 for await(const b of r.body){h+=decoder.decode(b,{stream:true});if(h.length>6000000)throw Error()}
 const result=extract(h,u)
 if(pageOnly&&!result.row)return Response.json({error:'No readable detail page'})
 if(listing&&(!result.total||new Set(result.links.filter(x=>x.includes('/job/'))).size!==Number(result.total)))return backup()
 if(id&&!result.row)return backup()
 return Response.json(result)
 }
 }catch{}
 return Response.json({error:'Unable to read this page. Check the public HTTPS link.'})
}}