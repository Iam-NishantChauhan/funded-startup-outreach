import { load } from 'cheerio';
import {checkMailDomains} from './mx.js';

const clean = s => (s || '').replace(/\s+/g, ' ').trim();
const developer = /\b(?:software|front[ -]?end|back[ -]?end|full[ -]?stack|web|mobile|react|node\.?js|data|cloud|ios|android|platform|devops|security|founding|AI|ML|application|infrastructure)\b.{0,38}\b(?:developers?|engineers?|programmer|SDE|lead)\b|\b(?:SDE|SE\/SSE|engineer|developer)\b.{0,10}\b(?:front[ -]?end|back[ -]?end|software|full[ -]?stack)\b/i;
const position = s => s.length < 108 && developer.test(s) && !/intern\b|internship|freelance|contract\b|part.time|closed|expired|hardware/i.test(s);
const allowedBoard = /^(?:[\w-]+\.)?(?:keka\.com|freshteam\.com|turbohire\.co|zohorecruit\.com|jobs\.lever\.co|job-boards\.greenhouse\.io|jobs\.ashbyhq\.com)$/;
const normalize = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const textOf = (element) => element.find('*').addBack().contents().toArray()
  .filter(n=>n.type==='text').map(n=>n.data).join(' ').replace(/\s+/g,' ').trim();
const hiring = /\b(?:careers?|open positions|job openings|jobs|open roles|join us|join our team)\b/i;
const vocab = ['React.js','Node.js','Next.js','Express.js','JavaScript','TypeScript','MongoDB','SQL','Azure','.NET','C#','Python','Linux','Java','Go','Rust','Kotlin','Swift','Django','AWS','GCP','Docker','Kubernetes','Angular','Vue','PostgreSQL','MySQL','Redis','Flutter','PHP','Ruby','Spring Boot','GraphQL','TensorFlow','PyTorch'];
const patterns = vocab.map(s=>[s,new RegExp('(?<![a-z0-9])'+(['React.js','Express.js'].includes(s) ? s.slice(0,-3)+'(?:[. ]?js)?' : s.replace('.js','JS').replaceAll('.','\\.').replace('JS','[. ]?js'))+'(?![a-z0-9])','i')]);
const cities = ['Bengaluru','Bangalore','Delhi','Gurugram','Gurgaon','Mumbai','Noida','Chennai','Pune','Hyderabad','Ahmedabad','Kolkata','Remote','Jaipur','Kochi','Indore','Chandigarh','Coimbatore','Surat'];

export function attributes(text) {
  const range = text.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:[-–—]|to)\s*(\d{1,2}(?:\.\d+)?)\s*(?:years?|yrs?)\b/i);
  const min = text.match(/\b(\d{1,2}(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b(?: of)?(?: relevant)?(?: professional)? experience|\b(\d{1,2})\+\s*(?:years?|yrs?)\b/i);
  const skills = patterns.filter(([s,re])=>s==='Go'? /\bGolang\b|\bGo\s+(?:programming|developer)/i.test(text) : re.test(text)).map(([s])=>s);
  return { skills, locations:cities.filter(c=>new RegExp('\\b'+c+'\\b','i').test(text)),
    ...(range ? {minYears:+range[1],maxYears:+range[2]} : min ? {minYears:+(min[1]||min[2])} : {}) };
}

function resolve(href, root) {
  try {
    const u = new URL(href, root);
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port) {
      u.hash = '';
      return u.href;
    }
  } catch {}
}

export function parsePage(html, url, isBoard = false) {
  const $ = load(html);
  const openings = new Map(), links = new Map(), emails = new Set(), people = new Set();
  const home = new URL(url);
  const domain=home.hostname.replace(/^www\./,'');
  function published(text,context=''){
    if(domain==='ycombinator.com'||domain==='binary.so'||allowedBoard.test(domain))return;
    for(const mail of text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi)||[]){
      const [local,host]=mail.toLowerCase().split('@');
      if(host!==domain && !host.endsWith('.'+domain))continue;
      if(/^(?:support|privacy|sales|press|legal|help|info|hello|no-?reply|admin)$/.test(local))continue;
      if(/^(?:founders?|ceo|cto|hr|jobs|careers?|talent|hiring|recruiting|recruitment|join|people|workwithus)$/.test(local) ||
        context.length<160 && /\b(?:co-?founder|CEO|CTO|recruiter|send (?:your )?(?:resume|cv)|apply (?:at|via|by)|join us|write to us|reach out|hiring manager)\b/i.test(context))
        emails.add(mail.toLowerCase());
    }
  }
  function add(title, href, text = '') {
    title = clean(title);
    if (!position(title) || !isBoard || openings.has(title)) return;
    openings.set(title,{title, source:resolve(href || url,url) || url, text:clean(text)});
  }
  $('script[type="application/ld+json"]').each((_,s)=>{
    try {
      const obj=JSON.parse($(s).text());
      for(const x of [obj['@graph'] || obj].flat()) if(x['@type']==='JobPosting') {
        add(x.title,x.url,load(x.description || '').text()+' '+(x.jobLocation?.address?.addressLocality || ''));
      }
    } catch {}
  });
  $('style,script,noscript,svg').remove();
  $('body').find('*').addBack().contents().each((_,n)=>{
    if(n.type==='text' && n.data.includes('@'))published(n.data,textOf($(n).parent()));
  });
  $('a[href]').each((_,a)=>{
    const link = $(a), href = link.attr('href'), label=clean(link.attr('aria-label') || link.text());
    const mail = href.match(/^mailto:([\w.+-]+@[\w.-]+\.[a-z]{2,})/i)?.[1];
    if(mail)published(mail,textOf(link.parent()));
    if (mail && (isBoard && /apply|join|write in|resume|hiring/i.test(label) || /^(?:founders|hr|jobs|careers?|talent|hiring|recruitment)@/i.test(mail))) emails.add(mail.toLowerCase());
    const target=resolve(href,url);
    if (!target || href.startsWith('#')) return;
    const u=new URL(target);
    if (hiring.test(label) || /\/(?:jobs|careers)\/?$/i.test(u.pathname)) {
      if (!/cdn-cgi|login|sign.in|authenticate|account\.ycombinator/.test(target) && label.length < 65 && target!==url) {
        links.set(target,/positions|open roles|\/jobs\/?$/i.test(label+' '+u.pathname) ? 2 : 1);
      }
    }
    add(label,target);
  });
  $('h1,h2,h3,h4,h5').each((_,a)=>{
    const h=$(a), title=clean(h.text());
    const container=h.parent();
    const anchor=h.closest('a').attr('href') || h.find('a').attr('href') || (container.find('a').length===1 ? container.find('a').first().attr('href') : null);
    const description=container.find('.jd-text').length ? textOf(container) : clean(h.next('p').text());
    if (anchor || description || h.parent().find('a').length) add(title,anchor,description);
    if (h.closest('header,footer,nav').length || /matching|startup school/i.test(h.parent().text())) return;
    const role=textOf(h.parent());
    if (role.length<100 && /\b(?:CEO|CTO|CPTO|co-founder|talent acquisition)\b/i.test(role) && title.length<60) people.add(role);
  });
  // Many team pages put the job title and name in one heading or sibling elements.
  if(!isBoard) $('h2,h3,h4,h5,a[href*="linkedin.com/in/"]').each((_,a)=>{
    const name=textOf($(a));
    if(!/^[A-Z][a-zA-Z.-]+(?: [A-Z][a-zA-Z.-]+){1,3}$/.test(name))return;
    const role=clean($(a).next().text() || $(a).parent().next().text());
    if(role.length<50 && /^(?:co-founder|founder|CEO|CPTO|CTO|talent acquisition)\b/i.test(role)) people.add(name+' · '+role);
  });
  const next = [...links.keys()].sort((a,b)=>links.get(b)-links.get(a)).find(href=>{
    const u=new URL(href);
    return u.origin===home.origin || allowedBoard.test(u.hostname) || u.hostname==='www.linkedin.com';
  });
  const about=$('a[href]').toArray().map(a=>resolve($(a).attr('href'),url)).find(u=>u && new URL(u).origin===home.origin && /^\/(?:company\/)?(about|about-us|team)\/?$/.test(new URL(u).pathname));
  const contact=$('a[href]').toArray().map(a=>resolve($(a).attr('href'),url)).find(u=>u && new URL(u).origin===home.origin && /^\/(contact|contact-us|leadership|founders)\/?$/i.test(new URL(u).pathname));
  return {contact,about,next, emails:[...emails],people:[...people].slice(0,4),openings:[...openings.values()]};
}

const timeoutMs=16000;
export function failureReason(error){
  if(error.name==='TimeoutError'||error.name==='AbortError')return 'Timed out after 16 seconds';
  if(error.cause?.code && /^[A-Z0-9_]+$/.test(error.cause.code))return error.cause.code;
  if(error instanceof SyntaxError)return 'Unexpected data format';
  return (error.message||'Network error').slice(0,120);
}

async function download(start,limit,request){
  const signal=AbortSignal.timeout(timeoutMs);
  const domain=new URL(start).hostname.replace(/^www\./,'');
  let url=start;
  for(let hop=0;hop<=3;hop++){
    const res=await request(url,{signal,redirect:'manual'});
    if(!res.ok){
      await res.body?.cancel();
      const target=res.headers.get('location');
      if([301,302,303,307,308].includes(res.status)&&target){
        const next=resolve(target,url);
        if(!next||new URL(next).hostname.replace(/^www\./,'')!==domain)throw Error('Redirect outside approved HTTPS host');
        url=next;
        continue;
      }
      const error=Error('HTTP '+res.status);
      error.retry=[408,500,502,503,504].includes(res.status);
      throw error;
    }
    const reader=res.body?.getReader();
    if(!reader)throw Error('Empty response');
    const decoder=new TextDecoder();
    let size=0,text='';
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();throw Error('Source too large');}
      text+=decoder.decode(value,{stream:true});
    }
    return {url,text:text+decoder.decode()};
  }
  throw Error('Too many redirects');
}

export async function fetchPage(url,limit=3_000_000,request=fetch){
  try{return await download(url,limit,request);}
  catch(error){
    if(!error.retry && !(error instanceof TypeError) && !['TimeoutError','AbortError'].includes(error.name))throw error;
    await new Promise(resolve=>setTimeout(resolve,350));
    return download(url,limit,request);
  }
}
export async function page(url,limit){
  return (await fetchPage(url,limit)).text;
}

export function mergeSites(previous,found){
  const byName=new Map(previous.map(site=>[site.company,site]));
  for(const site of found){
    if(site.status==='checked'||!byName.has(site.company))byName.set(site.company,site);
  }
  return [...byName.values()];
}

// Directory names are untrusted. Only use the YC slug to construct a fetch URL.
export function directorySources(directory, companies) {
  const sources={};
  for (const name of companies) {
    const hits=directory.filter(c=>normalize(c.name || '')===normalize(name) &&
      /\bIndia\b/i.test(c.all_locations || '') && /^[a-z0-9-]+$/.test(c.slug));
    if(hits.length===1) sources[name]='https://www.ycombinator.com/companies/'+hits[0].slug+'/jobs';
  }
  return sources;
}

async function inspect(company,start,today) {
  const home=await fetchPage(start);
  start=home.url;
  const board = /\/careers?\b|\/jobs\b|build-together|life-at-|binary\.so/i.test(start);
  const first=parsePage(home.text,start,board);
  if(new URL(start).hostname==='www.ycombinator.com') {
    first.about=undefined;
    first.people=[];
  }
  let info=first, careers=board?start:'', status='checked';
  if(first.next && !first.openings.length && !start.endsWith('/open-positions') && !start.includes('ycombinator.com')) {
    careers=first.next;
    if(new URL(careers).origin===new URL(start).origin || allowedBoard.test(new URL(careers).hostname)) {
      try {
        const boardPage=await fetchPage(careers);
        careers=boardPage.url;
        info=parsePage(boardPage.text,careers,true);
      }catch(error){status='Careers page · '+failureReason(error);}
    }
  }
  const emailSources={};
  const collect=(data,source)=>{
    for(const email of data.emails)emailSources[email] ||= source;
  };
  collect(first,start);
  collect(info,careers||start);
  const people=new Set(first.people);
  for(const url of new Set([first.about,first.contact])){
    if(!url||url===start||url===careers||start.includes('ycombinator.com'))continue;
    try{
      const details=parsePage(await page(url),url);
      collect(details,url);
      for(const person of details.people)people.add(person);
    }catch{}
  }
  const emails=Object.keys(emailSources);
  const notes=[];
  for(const opening of info.openings.slice(0,12)) {
    const {title, source}=opening;
    let description=opening.text;
    if(source!==careers && new URL(source).origin===new URL(start).origin && notes.length<5) {
      try {
        const html=await page(source);
        const detail=parsePage(html,source,true);
        collect(detail,source);
        for(const email of detail.emails)if(!emails.includes(email))emails.push(email);
        const $=load(html);
        $('style,script,nav,footer,header').remove();
        const body=textOf($('body'));
        if(/no longer accepting|position is closed|role has been filled|job has expired/i.test(body)) continue;
        if(!description && body.length<18000 && body.toLowerCase().includes(title.toLowerCase())) description=clean(description+' '+body);
      } catch {}
    }
    const attrs=attributes(title+' '+description);
    notes.push({company,track:'jobs',title,source,context:careers || start,checked:today,automated:true,...attrs,
      contact:emails.join(', ') || 'Use the company application page',
      detail:'Found on a public job board. Confirm employment type and requirements on the source page.',
      greeting:company+' team',pitch:'I’d love to share a project that relates to your work.'});
  }
  const mailDomains=await checkMailDomains(emails);
  return {company,start,careers,emails,emailSources,mailDomains,people:[...people].slice(0,6),about:first.about,checked:today,notes,status};
}

export async function readDirectory(){
  const result=JSON.parse(await page('https://yc-oss.github.io/api/companies/all.json',35000000));
  if(!Array.isArray(result))throw Error('Unexpected startup directory format');
  return result;
}

export async function discover(companies,sources,today,entries=[],missing=[]) {
  const directory=directorySources(entries,companies);
  const lookup={...directory,...sources}, results=[];
  const queue=companies.filter(name=>Object.hasOwn(lookup,name));
  async function worker() {
    while(queue.length) {
      const name=queue.shift();
      try {
        const site=await inspect(name,lookup[name],today);
        console.log(name,site.careers || 'No board',site.notes.length,'roles',site.status);
        if(site.status!=='checked')missing.push(name+' · '+site.status);
        results.push(site);
      } catch(e) { missing.push(name+" · "+failureReason(e));console.warn(name,failureReason(e)); }
    }
  }
  await Promise.all(Array.from({length:4},worker));
  return results.sort((a,b)=>a.company.localeCompare(b.company));
}
