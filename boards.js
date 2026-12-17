import {detail} from './banks.js'
import {parseDocument,DomUtils} from 'htmlparser2'
const clean=h=>DomUtils.textContent(parseDocument(String(h||'').replace(/<[^>]*>/g,' $& '))).replace(/\s+/g,' ').trim()
const student=/\b(?:interns?|internships?|student[s]?|co[- ]?op|work placement|new grad(?:uate)?s?|summer (?:analyst|associate)|stagiaires?|alternance|apprentice(?:ship)?|undergraduate|early talent|campus)\b/i
const get=async url=>{
 const r=await fetch(url,{headers:{Accept:'application/json','User-Agent':'Posting Desk/1.0'}})
 if(!r.ok)throw Error('Job board returned HTTP '+r.status)
 return r.json()
}
export async function board(u,only){
 const h=u.hostname,p=u.pathname.split('/').filter(Boolean),q=u.searchParams
 let [org,id]=p
 const gh=/^(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io$/.test(h)
 const lever=/^jobs(?:\.eu)?\.lever\.co$/.test(h)
 const ash=h==='jobs.ashbyhq.com'
 const smart=/^(?:careers|jobs)\.smartrecruiters\.com$/.test(h)
 if(!gh&&!lever&&!ash&&!smart)return
 if(gh&&org==='embed')org=q.get('for')
 if(!/^[\w.-]+$/.test(org||'')||org==='..')return
 const name=org[0].toUpperCase()+org.slice(1)
 let search=(q.get('q')||q.get('search')||q.get('keyword')||'').toLowerCase()
 let jobs=[],more=false
 const add=(title,body,loc,start,end,url,category='',employer=name)=>{
 if(!title||!url?.startsWith('https://'))return
 const row=detail(employer,title,body,loc,start,end,url).row
 if(category)row[6]+=' \u2022 Employment type: '+category
 jobs.push({row,category,match:student.test(title+' '+category)})
 }
 try{
 if(gh){
 id=q.get('token')||q.get('gh_jid')||(id==='jobs'?p[2]:null)
 const api='https://boards-api.'+(h.includes('.eu.')?'eu.':'')+'greenhouse.io/v1/boards/'+org+'/jobs'
 if(id&&!/^\d+$/.test(id))return
 const data=await get(api+(id?'/'+id:''))
 const link=j=>'https://'+h+'/'+org+'/jobs/'+j.id
 if(!id){
 const links=data.jobs.filter(j=>(!only||student.test(j.title))&&j.title.toLowerCase().includes(search)).map(link)
 return links.length?{links,total:links.length,bank:name,note:'Matched by title. Use a direct link for other roles.'}:{error:'No matching titles found. Try importing all roles.'}
 }
 add(data.title,clean(clean(data.content)),data.location?.name,data.first_published,null,link(data),'',data.company_name||name)
 }else if(lever){
 const api='https://api.'+(h.includes('.eu.')?'eu.':'')+'lever.co/v0/postings/'+org
 const data=await get(api+(id?'/'+encodeURIComponent(id):'')+'?mode=json')
 for(const j of id?[data]:data)add(j.text,[j.descriptionPlain,...(j.lists||[]).map(l=>clean(l.content)),j.additionalPlain].join(' '),j.categories?.location,j.createdAt?new Date(j.createdAt).toISOString():null,null,j.hostedUrl,j.categories?.commitment)
 }else if(ash){
 const data=await get('https://api.ashbyhq.com/posting-api/job-board/'+org)
 for(const j of data.jobs)if(id?j.id===id:j.isListed!==false)add(j.title,j.descriptionPlain||'',j.location,j.publishedAt,null,j.jobUrl,j.employmentType)
 }else{
 const api='https://api.smartrecruiters.com/v1/companies/'+org+'/postings'
 if(id){
 const j=await get(api+'/'+encodeURIComponent(id.split('-')[0]))
 add(j.name,clean(Object.values(j.jobAd?.sections||{}).map(x=>x.text).join(' ')),j.location?.city,j.releasedDate,null,u.origin+u.pathname,'',j.company?.name||name)
 }else{
 const links=[]
 for(let offset=0;offset<1000;offset+=100){
 const data=await get(api+'?limit=100&offset='+offset+'&q='+encodeURIComponent(search))
 for(const j of data.content)if(!only||student.test(j.name+' '+j.typeOfEmployment?.label))links.push('https://jobs.smartrecruiters.com/'+org+'/'+j.id)
 more=offset+data.content.length<data.totalFound
 if(!more||!data.content.length)break
 }
 return links.length?{links,total:links.length,bank:name,note:more?'Partial results. First 1,000 openings checked. Narrow the search.':'Matched by title and employment type.',partial:more}:{error:'No matching roles in the first 1,000 openings. Try a narrower search.'}
 }
 }
 if(id)return jobs.length?{row:jobs[0].row}:{error:'Posting unavailable or closed.'}
 const rows=jobs.filter(x=>(!only||x.match)&&x.row[1].toLowerCase().includes(search)).map(x=>x.row)
 return rows.length?{rows,note:'Matched by title and employment type. Check locations and other filters.'}:{error:'No matching jobs. Try importing all roles or a direct posting.'}
 }catch(e){return {error:name+' • '+e.message.slice(0,100)}}
}
