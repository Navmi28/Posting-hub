"""Refresh the RBC student feed. Requires requests. Run from the site root."""
import requests,json,datetime,re,html,concurrent.futures,pathlib,time
root='https://jobs.rbc.com/ca/en/'
def load(path):
 for n in range(3):
  try:
   r=requests.get(root+path,headers={'User-Agent':'Posting Desk/1.0','Accept':'text/html'},timeout=20)
   r.raise_for_status()
   return json.JSONDecoder().raw_decode(r.content.decode().split('phApp.ddo = ',1)[1])[0]
  except Exception:
   if n==2:raise
   time.sleep(2**n)
def match(p,s):
 m=re.search(p,s,re.I)
 return m[0] if m else ''
def fetch(j):
 path='job/'+j['jobId']
 try:
  job=load(path)['jobDetail']['data']['job']
  assert job['jobId']==j['jobId']
  j=job
  ok=True
 except Exception:ok=False
 t=j['title']
 body=re.sub(r'\s+',' ',re.sub('<[^>]*>',' ',html.unescape(j.get('description') or '')))
 term=match(r'\b(?:20\d\d[ -]+)?(?:summer|fall|winter|spring)(?:[ -]+20\d\d)?\b',t+' '+body)
 duration=match(r'\b\d{1,2}(?:(?:, *| *[-–/] *| +to +| +or +)\d{1,2})*[ -]*(?:months?|weeks?)\b',t+' '+body)
 end=(j.get('postingEndDate') or '')[:10]
 info=[j.get('location'),match(r'\b(?:hybrid|remote|on-site)\b',body)]
 if end and 'day prior to the application deadline' in body.lower():
  info.append('Apply by '+str(datetime.date.fromisoformat(end)-datetime.timedelta(days=1))+' at 11:59 PM (day before expiry)')
 if not ok:info.append('Listing only • verify details')
 return [term,t,duration,j['postedDate'][:10],end,root+path,' • '.join(filter(None,info)),'','']
def listing():
 l=load('featuredopportunities/student-early-talent-jobs?size=500')['eagerLoadRefineSearch']
 jobs={j['jobId']:j for j in l['data']['jobs']}
 assert len(jobs)==int(l['totalHits']) and all(re.fullmatch(r'R-\d+',k) for k in jobs),(len(jobs),l['totalHits'])
 return jobs
jobs=listing()
print('RBC total',len(jobs),flush=True)
with concurrent.futures.ThreadPoolExecutor(5) as pool:rows=list(pool.map(fetch,jobs.values()))
assert jobs.keys()==listing().keys()
data=dict(checked=datetime.datetime.now(datetime.timezone.utc).isoformat(),rows=rows)
pathlib.Path('feed.json').write_text(json.dumps(data))
print(data['checked'],len(rows),sum('Listing only' in r[6] for r in rows))
