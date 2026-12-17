"""Individual requisitions from employer graduate recruitment pages."""
import datetime,json,re,subprocess,shutil
from urllib.parse import urljoin,urlsplit,parse_qs
import requests
from bs4 import BeautifulSoup

TCS='Tata Consultancy Services (TCS)'
pages={'Bain':'https://www.bain.com/careers/work-with-us/internships-programs/',
       'Infosys':'https://www.infosys.com/careers/americas/graduates.html',
       'IBM Consulting':'https://www.ibm.com/jp-ja/careers/career-opportunities',
       TCS:'https://www.tcs.com/jp-ja/careers/solution-engineer'}
def read(url):
 r=requests.get(url,timeout=20)
 r.raise_for_status()
 return r.content
def page(url):return BeautifulSoup(read(url),'html.parser')
def text(node):return node.get_text(' ',strip=True)
def role(title,url,location,term='',duration='',body=''):
 return dict(individual=True,title=title,url=url,location=location,term=term,duration=duration,body=body,start='',end='')
def links(name):
 root=pages[name]
 doc=page(root)
 if name=='Bain':
  paths=set()
  for a in doc.select('a[href*="internships-programs/"]'):
   path=a['href']
   if re.fullmatch('/careers/work-with-us/internships-programs/[^/]*(?:intern|summer-associate)[^/]*/',path):paths.add(path)
  for path in sorted(paths):
   landing=page(urljoin(root,path))
   for a in landing.select('a[href*="folderId="]'):
    req=parse_qs(urlsplit(a['href']).query).get('folderId',[''])[0]
    if not req.isdigit():continue
    url='https://www.bain.com/careers/find-a-role/position/?jobid='+req
    job=page(url)
    if not job.select_one('a[href*="folderId='+req+'"]'):continue
    for tag in job.select('script[type="application/ld+json"]'):
     j=json.loads(tag.string,strict=False)
     if j.get('@type')!='JobPosting' or not re.search('intern|summer associate',j['title'],re.I):continue
     cities=[v['address']['addressLocality'] for v in j['jobLocation']]
     item=role(j['title'],url,', '.join(cities)+' • Internship • Office-specific deadlines','Summer',body=text(BeautifulSoup(j['description'],'html.parser')))
     item['start']=j.get('datePosted','')
     item['end']=j.get('validThrough','')
     if j['title']=='Associate Consultant Internship' and re.search(r'10 weeks, full.time Associate Consultant Internship',text(doc),re.I):item['duration']='10 weeks'
     yield item
    break
 if name=='Infosys':
  found=set()
  for a in doc.select('a[href*="Areq="]'):
   url=a['href']
   if url in found or urlsplit(url).hostname!='sjobs.brassring.com':continue
   found.add(url)
   rid=parse_qs(urlsplit(url).query)['Areq'][0]
   job=page(url)
   title=text(job.title).split(' | ')[0].strip()
   body=text(job).rsplit(rid,1)[-1][:8000]
   if not title or title=='Job Details' or rid not in text(job) or 'Job Description' not in body or not re.search('recent graduates|students graduating|internship|new graduate',body,re.I):continue
   location=body.split('Job Description')[0].strip()[:160]
   yield role(title,url,location+' • US graduate role • '+rid,body=body)
 if name==TCS:
  for url in sorted(set(a['href'] for a in doc.select('a[href]') if re.fullmatch(re.escape(root)+'/20[0-9]{2}',a['href']))):
   y=url[-4:]
   job=page(url);body=text(job)
   if 'ソリューションエンジニア' not in text(job.title) or '募集終了' in body or not job.select_one('a[href*="tcs'+y+'"]'):continue
   if datetime.date.today()>=datetime.date(int(y),4,1):continue
   term='April '+y if y+'年4月入社' in body else ''
   yield role('Solution Engineer — '+y+' New Graduate',url,'Japan • Japanese-language requirement • Graduate position',term)
 if name=='IBM Consulting':
  names={'戦略コンサルタント':'Strategy Consultant','デジタルビジネスコンサルタント':'Digital Business Consultant','ITスペシャリスト（コンサルティング事業本部）':'IT Specialist','データサイエンティスト（コンサルティング事業本部）':'Data Scientist','デザイナー（コンサルティング事業本部）':'Designer'}
  for a in doc.select('a[href^="https://www.ibm.com/downloads/documents/jp-ja/"]'):
   label=next((text(p) for p in a.parents if len(text(p))>16),'')
   title=next((v for k,v in names.items() if label.startswith(k)),None)
   year=re.search(r'(20\d\d)年度募集',label)
   if not title or not year:continue
   y=year[1];url=a['href'];pdf=read(url)
   if not pdf.startswith(b'%PDF'):continue
   term=''
   if shutil.which('pdftotext'):
    desc=subprocess.run(['pdftotext','-layout','-','-'],input=pdf,stdout=subprocess.PIPE,timeout=12,check=True).stdout.decode()
    pattern=y+r'\s*年\s*4\s*月'
    if re.search(pattern,desc):term='April or October '+y if re.search(pattern+r'\s*/\s*10\s*月',desc) else 'April '+y
   if datetime.date.today()>=datetime.date(int(y),10,1):continue
   yield role(title+' — '+y+' New Graduate',url,'Japan • Graduate role • Japanese job specification (PDF) • Apply via '+root,term)
def fetch_roles(name):
 result=list(links(name))
 if not result:raise ValueError('No individual posting verified')
 return result
if __name__=='__main__':
 import concurrent.futures
 with concurrent.futures.ThreadPoolExecutor(4) as pool:
  out=dict(zip(pages,pool.map(fetch_roles,pages)))
 for n,rows in out.items():print(n,[(r['title'],r['term'],r['duration']) for r in rows]) 
