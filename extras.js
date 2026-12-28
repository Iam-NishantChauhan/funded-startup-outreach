import { canonical } from './filters.js';
// Shared by browser, server and tests. Keep this file independent of the DOM.
export function resumeSkills(text,companies) {
  const vocabulary = ['React','Node.js','Next.js','Express.js','JavaScript','TypeScript','MongoDB','SQL','Azure','.NET','C#','C++','Python','Linux','Java','Go','Rust','Kotlin','Swift','Django','AWS','GCP','Docker','Kubernetes','Angular','Vue','PostgreSQL','MySQL','Redis','Flutter','PHP','Ruby','Spring Boot','GraphQL','TensorFlow','PyTorch','FastAPI','Tailwind','Git','React Native','HTML','CSS','Scala','Kafka','Pandas','NumPy',...companies.flatMap(c=>c.skills)];
  const aliases={react:'react(?:[. ]?js)?',node:'node[. ]?js',next:'next[. ]?js',express:'express(?:[. ]?js)?',go:'golang|go(?=\\s*[,;/]| programming| developer|$)',postgresql:'postgres(?:ql)?',javascript:'java[. ]?script|js',typescript:'type[. ]?script|ts'};
  const found=new Map();
  for(const skill of vocabulary){
    const key=canonical(skill);
    const term=Object.hasOwn(aliases,key)?aliases[key]:skill.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    if(key && !found.has(key) && new RegExp('(?<![a-z0-9])(?:'+term+')(?![a-z0-9])','i').test(text))found.set(key,skill);
  }
  return [...found.values()];
}

export function historyChange(old,change,now=Date.now()){
  const next={...old,...change};
  if(['Email sent','Replied'].includes(old.status) && !old.sentAt){
    next.sentAt=old.match?.started||old.lastOpened||now;
    if(old.status==='Replied')next.repliedAt ||= next.sentAt;
  }
  if(change.status==='')return {saved:old.saved};
  if(['Email sent','Replied'].includes(change.status)||change.sentAt){
    next.sentAt ||= now;
    if(change.status==='Replied')next.repliedAt ||= now;
    const address=next.match?.recipient?.trim().toLowerCase();
    if(address)next.addresses=[...new Set([...(old.addresses||[]),address])];
  }
  return next;
}
export function profileRecords(activity,name){
  return [...activity].filter(([key])=>JSON.parse(key)[0]===name).map(([key,value])=>({
    ...value,company:JSON.parse(key)[2]
  }));
}
export function due(record,now=Date.now()){
  return record.status==='Email sent' && !record.repliedAt && !record.followedAt &&
    !!record.sentAt && now-record.sentAt>=6*86400000;
}
export function metrics(records){
  const sent=records.filter(r=>r.sentAt||['Email sent','Replied'].includes(r.status));
  const replies=sent.filter(r=>r.repliedAt||r.status==='Replied').length;
  return {sent:sent.length,replies,rate:sent.length?Math.round(100*replies/sent.length)+'%':'—',reminders:records.filter(r=>due(r))};
}
export function draftWarnings(text,to,company,records){
  const issues=[];
  const gaps=text.match(/\[[^\]\n]+\]|\{\{[^}\n]+\}\}/g);
  if(gaps)issues.push('Replace '+[...new Set(gaps)].join(', '));
  if(!text.split('\n')[0].trim()||!text.slice(text.indexOf('\n')+1).trim()||!text.includes('\n'))issues.push('Add a subject on line one and a message below.');
  const address=to.trim().toLowerCase();
  const prior=records.find(r=>(r.sentAt||['Email sent','Replied','Interview','Closed','Draft opened'].includes(r.status)) &&
    (r.company===company.toLowerCase() || address && (r.addresses?.includes(address)||r.match?.recipient?.toLowerCase()===address)));
  if(prior)issues.push('Previous outreach for '+prior.company+' ('+(prior.status||'tracked')+'). Check Sent before continuing.');
  return issues;
}
export function validateBackup(data){
  const check=value=>{if(!value)throw Error('Invalid Roundup backup.');};
  const string=x=>typeof x==='string';
  const object=x=>!!x && typeof x==='object' && !Array.isArray(x);
  check(data?.version===1);
  for(const entries of [data.profiles,data.activity]){
    check(Array.isArray(entries));
    for(const pair of entries)check(Array.isArray(pair)&&pair.length===2&&string(pair[0])&&object(pair[1]));
    check(new Map(entries).size===entries.length);
  }
  for(const [name,p] of data.profiles){
    check(name.trim()&&name.length<=48);
    for(const field of ['skills','locations','years','sender','project','portfolio','resume'])check(string(p[field]??''));
    for(const field of ['unknown','hiring'])check(typeof (p[field]??true)==='boolean');
  }
  for(const [key,r] of data.activity){
    const parts=JSON.parse(key);
    check(Array.isArray(parts)&&parts.length===3&&parts.every(string)&&parts[1]==='startup');
    check(['','Viewed','Shortlisted','Draft opened','Email sent','Applied','Replied','Interview','Closed'].includes(r.status??''));
    check(typeof (r.saved??false)==='boolean');
    if(r.match!=null)check(object(r.match)&&string(r.match.recipient)&&string(r.match.subject)&&string(r.match.person??''));
    check(Number.isSafeInteger(r.match?.started??0));
    if(r.addresses!=null)check(Array.isArray(r.addresses)&&r.addresses.every(string));
    for(const t of ['sentAt','repliedAt','followedAt','lastOpened'])check(Number.isSafeInteger(r[t]??0));
  }
  return data;
}

export function actionable(row){
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.contact||'') &&
    !['invalid','disposable'].includes(row.verification) &&
    row.roles.some(role=>role.title && /^https?:\/\//i.test(role.source));
}
export function scanSummary(companies,previous,unavailable=[],now=Date.now()){
  const keys=rows=>{
    const companies=new Set(),emails=new Set(),roles=new Set();
    for(const row of rows.filter(actionable)){
      const name=row.company.toLowerCase();
      companies.add(name);
      for(const address of [row.contact,...(row.additionalEmails||[]).map(e=>e.address)])emails.add(address.toLowerCase());
      for(const role of row.roles)roles.add(name+'|'+role.title.toLowerCase().trim());
    }
    return {companies,emails,roles};
  };
  const before=keys(previous?.companies||companies),after=keys(companies);
  const added=field=>[...after[field]].filter(k=>!before[field].has(k));
  const firstSeen={};
  for(const name of after.companies){
    const since=before.companies.has(name)?previous?.scan?.firstSeen?.[name]:now;
    if(since && now-since<7*86400000)firstSeen[name]=since;
  }
  return {finished:now,unavailable,firstSeen,added:added('companies').length,emails:added('emails').length,roles:added('roles').length};
}
