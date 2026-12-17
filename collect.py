"""Build timestamped employer snapshots from public boards. Requires requests and beautifulsoup4."""
import json,re,html,datetime,concurrent.futures,requests,pathlib
from urllib.parse import urljoin,urlsplit
from graduate import pages,fetch_roles
from bs4 import BeautifulSoup
sources=json.load(open('employers.json'))
now=datetime.datetime.now(datetime.timezone.utc)
report={}
student=re.compile(r'\b(?:interns?|internships?|co[- ]?op|students?|new grad(?:uate)?s?|trainees?|apprentice(?:ship)?|stagiaires?|placement|graduate program|iXp|working student)\b',re.I)
def get(u):
 r=requests.get(u,timeout=22,headers={'User-Agent':'Posting Desk/1.0'});r.raise_for_status();return r.content.decode('utf-8','replace')
def data(t,k):return json.JSONDecoder().raw_decode(t.split(k,1)[1].lstrip())[0]
def scan(item):
 name,url=item
 rows={}
 def add(title,href,loc='',date='',end='',desc='',program=False):
  title=' '.join(title.split())
  href=urljoin(url,html.unescape(href))
  if not href.startswith('https://') or not title:return
  rows[href]=dict(title=title,url=href,location=loc,start=date,end=end,body=desc[:12000],program=program)
 try:
  if name in pages:return name,fetch_roles(name)
  if 'myworkdayjobs' in url:return name,[]
  if name=='Oracle':
   u='https://eeho.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs;siteNumber=CX_45001,keyword=internship,limit=100'
   for j in json.loads(get(u))['items'][0]['requisitionList']:
    if student.search(j['Title']):add(j['Title'],'/en/sites/jobsearch/job/'+str(j['Id']),j.get('PrimaryLocation') or j.get('PrimaryLocationCountry'),j['PostedDate'],j.get('PostingEndDate'))
  elif name=='Amazon':
   for j in json.loads(get('https://www.amazon.jobs/en/search.json?base_query=intern&result_limit=100'))['jobs']:
    if student.search(j['title']):add(j['title'],j['job_path'],j['location'],j['posted_date'],'',BeautifulSoup(j['description'],'html.parser').get_text(' ',strip=True))
  elif name in ['Cognizant','Wipro']:
   t=get(urljoin(url,'/sitemap.xml'))
   for v in re.findall('<loc>([^<]+)</loc>',t):
    if ('/global-en/jobs/' in v or '/job/' in v) and student.search(v):
     title=v.strip('/').split('/')[-1 if name=='Cognizant' else -2].replace('-',' ')
     add(title,v)
  elif name=='BCG':
   for j in data(get(url),'phApp.ddo = ')['eagerLoadRefineSearch']['data']['jobs']:
    if student.search(j['title']):add(j['title'],'/global/en/job/'+j['jobSeqNo']+'/'+re.sub('[^A-Za-z0-9]+','-',j['title']).strip('-'),j['location'],j['postedDate'][:10])
  elif name=='MNP':
   for j in data(get(url),'initialFeaturedOpportunities: '):
    if student.search(j['Title']):add(j['Title'],url+'/OpportunityDetail?opportunityId='+j['Id'],j['Locations'][0]['LocalizedDescription'],j['PostedDate'], '',j['BriefDescription'] or '')
  elif name in ['Microsoft','Meta','KPMG','Accenture']:pass
  else:
   t=get(url);s=BeautifulSoup(t,'html.parser')
   if name=='McKinsey':
    for u in [url,'https://www.mckinsey.com/careers/search-jobs/jobs/associateintern-14918']:
     b=s if u==url else BeautifulSoup(get(u),'html.parser')
     if b.h1 and student.search(b.h1.text):add(b.h1.get_text(strip=True),u,desc=b.get_text(' ',strip=True))
   if name=='CGI':
    for tr in s.select('tr'):
     cols=tr.select('td');a=tr.select_one('a[href*="Jobid="]')
     if a and len(cols)>1 and student.search(tr.get_text(' ',strip=True)):add(cols[1].get_text(strip=True),a['href'])
   if name=='Google':
    for a in s.select('a[href^="jobs/results/"]'):
     li=a.find_parent('li');h=li.find(['h3','h2']) if li else None
     if h and student.search(h.text):add(h.get_text(strip=True),'https://www.google.com/about/careers/applications/'+a['href'])
   pattern={'Apple':'/details/','Grant Thornton':'viewRequisition','SAP':'/en/jobs/','Capgemini':'/job/','EY':'/job/','Deloitte':'/JobDetail/'}.get(name)
   if pattern:
    for a in s.select('a[href]'):
     title=a.get_text(' ',strip=True)
     if pattern in a['href'] and student.search(title):add(title,a['href'])
 except Exception as e:print(name,str(e)[:90])
 return name,list(rows.values())
with concurrent.futures.ThreadPoolExecutor(6) as pool:report.update(pool.map(scan,sources.items()))
try:
 jobs=json.loads(get('https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json'))
 for j in jobs:
  name=j['company_name']
  if name not in ['Microsoft','Meta','KPMG','Accenture','Capgemini'] or not j['active'] or not j.get('is_visible') or not student.search(j['title']):continue
  if not j['url'].startswith('https://') or urlsplit(j['url']).hostname not in ['www.metacareers.com','apply.careers.microsoft.com','careers.kpmg.ca','accenture.pinpointhq.com','careers.capgemini.com']:continue
  report[name].append(dict(title=j['title'],url=j['url'],location=', '.join(j['locations']),term=', '.join(j['terms']),via='SimplifyJobs internship index',body=''))
except Exception as e:print('Index unavailable',str(e)[:90])
for name,rows in report.items():print(name,len(rows),rows[0]['title'][:42] if rows else '')
pathlib.Path('collected.tmp').write_text(json.dumps(report))
