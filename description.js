// Work terms and durations require placement context. Education and experience
// requirements often contain very similar dates and lengths.
const season=/\b(?:(20\d\d)[ -]+)?(summer|winter|fall|spring|autumn)(?:[ ,/-]+(?:of )?(20\d\d))?\b/ig
const length=/\b(?:\d{1,2}|four|six|eight|ten|twelve|sixteen)(?:(?:, *| *[-–/] *| +to +| +or +)\d{1,2})*[ -]+(?:(?:consecutive|full|working) )?(?:months?|weeks?)\b/ig
const month='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const day=month+'[.]? [0-9]{1,2}(?:st|nd|rd|th)?'
const datePattern='(20[0-9]{2}-[0-9]{2}-[0-9]{2}|'+day+',? 20[0-9]{2}|[0-9]{1,2} '+month+' 20[0-9]{2})'
function labeled(s,label){
 const m=s.match(new RegExp('(?:'+label+')[ :–-]*(?:(?:is|on|by|of|before|until) )?'+datePattern,'i'))
 if(!m)return ''
 const d=Date.parse(m[1].replace(/(\d)(st|nd|rd|th)\b/ig,'$1'))
 return Number.isFinite(d)?new Date(d).toISOString().slice(0,10):''
}
export function parseDescription(title,description){
 const s=String(description||'').replace(/\s+/g,' ').trim()
 let term='',duration='',note='',contact='',email=''
 for(const src of [title,s]){
 for(const m of src.matchAll(season)){
 const left=src.slice(Math.max(0,m.index-70),m.index),right=src.slice(m.index+m[0].length,m.index+m[0].length+54)
 if(src!==title){
 if(/graduat|degree|enrolled|return to school|obtain|complet.*stud|prior to|available after/i.test(left)||/^(?:\s+)(?:graduat|semester of study|break)/i.test(right))continue
 if(!/intern|co-op|placement|program|term|start|join us|position|role|work period/i.test(left+' '+right))continue
 }
 const y=m[1]||m[3]||''
 if(!term||(!/20\d\d/.test(term)&&y))term=m[2][0].toUpperCase()+m[2].slice(1).toLowerCase()+(y?' '+y:'')
 if(y)break
 }
 if(/20\d\d/.test(term))break
 }
 for(const src of [title,s]){
 for(const m of src.matchAll(length)){
 const left=src.slice(Math.max(0,m.index-65),m.index),right=src.slice(m.index+m[0].length,m.index+m[0].length+65)
 if(src!==title){
 if(/^(?: of)?(?: [\w-]+){0,5} (?:experience|exp\.|leave|vacation|benefits|notice|prior|after|before|following|ago|since|coursework|study)\b/i.test(right)||/past |last |graduat|experience|within the|previous|leave|benefits|vacation/i.test(left))continue
 if(!/intern|placement|co-op|duration|length|work term|commit|spend|program|contract|position|assignment|available|role|consecutive|full.time|work for|training|period/i.test(left+' '+m[0]+right))continue
 }
 duration=m[0].replace(/ consecutive /i,' ');break
 }
 if(duration)break
 }
 const dual=title.match(/\b(?:summer|winter|spring|fall)(?: or |\/)(?:summer|winter|spring|fall)\b/i)
 if(dual)term=dual[0]
 const months=s.match(new RegExp('(?:internship|placement|work term|consecutive weeks|period|expected to start)[^.!?]{0,45}?('+month+'(?:/'+month+')?(?: 20[0-9]{2})? *(?:-|–|to|and) *'+month+'(?:/'+month+')?,? 20[0-9]{2})','i'))
 if(months){
 note='Placement window: '+months[1]
 if(!term)term=months[1]
 else if(!/20\d\d/.test(term))term+=' '+months[1].slice(-4)
 }
 const span=s.match(new RegExp('(?:take place|run[s]?|internship dates|work term|program dates|placement dates|duration|start date)[ :]*(?:from )?('+day+' *(?:-|–|to) *'+day+'(?: or '+day+' *(?:-|–|to) *'+day+')?)','i'))
 if(span){
 note='Placement dates: '+span[1]
 const y=term.match(/20\d\d/)?.[0]
 if(!duration&&y){
 const lengths=span[1].split(/ or /i).map(pair=>{
 const [a,b]=pair.split(/ *(?:-|–| to ) */).map(x=>Date.parse(x+' '+y))
 return (b-a)/86400000+1
 })
 if(lengths[0]>0&&lengths.every(n=>n===lengths[0]))duration=lengths[0]+' calendar days'
 }
 }
 const start=labeled(s,'date posted|posted on|posting date|published on')
 const end=labeled(s,'application deadline|deadline to apply|applications? (?:close[s]?|due|accepted until|will be accepted until|must be submitted by)|apply (?:by|before|no later than)|posting (?:ends?|expires?|closing date)|closing date|last day to apply|apply no later than')
 if(!end&&/applications? (?:are |will be )?(?:reviewed|accepted|considered) on a rolling basis|until (?:the )?(?:position is )?filled/i.test(s))note+=(note?' • ':'')+'Rolling applications or open until filled'
 const line=s.match(/\b(?:recruiter|hiring manager|recruiting contact|contact name|application contact|recruiter email|hiring manager email)\s*:\s*([^;|]{1,115})/i)?.[1]||''
 contact=line.match(/^([A-Z][a-z'’-]+ [A-Z][a-z'’-]+)(?=\s*(?:[,.(<|]|$|[\w.+-]+@))/)?.[1]||''
 email=line.match(/^[^@]{0,50}?([\w.+-]+@[\w.-]+\.\w+)/)?.[1]||''
 return {term,duration,start,end,contact,email,note}
}
