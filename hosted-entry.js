import {indiaToday,readFunding,fundingLeads} from './leads.js';
import {refreshFunding} from './refresh.js';
import {discover,readDirectory,mergeSites,failureReason} from './discovery.js';
import {youngStartups} from './young.js';
import {startups} from './startups.js';
import {news,mergedRows} from './news.js';
import cachedNews from './out/news.json';
import {validateBackup,scanSummary} from './extras.js';
import contacts from './contacts.json';
import sources from './sources.json';
import manual from './opportunities.json';
import sites from './out/sites.json';
import young from './out/young.json';
import csv from './out/funding.csv';
import template from './out/share/index.html';

const dataTag=/<script id="data"[^>]*>(.*?)<\/script>/s;
const initial=JSON.parse(template.match(dataTag)[1]);
if(Object.keys(initial.defaults).length)throw Error('Expected blank profile');
const headers={'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const json=(value,status=200)=>Response.json(value,{status,headers});
const html=body=>new Response(body,{headers:{...headers,'content-type':'text/html; charset=utf-8'}});
const read=async(bucket,key)=>(await bucket.get(key))?.json();
const save=(bucket,key,value)=>bucket.put(key,JSON.stringify(value));

async function startScan(bucket,key){
  const previous=await read(bucket,key+'report');
  if(previous && Date.now()-previous.finished<60000)return json({state:'done',reused:true});
  const running=await read(bucket,key+'scan');
  if(running && Date.now()-running.started<600000)return json({state:'running'});
  const today=indiaToday();
  const funding=await refreshFunding(previous?.csv||csv);
  const press=await news(today,previous?.news||cachedNews);
  const missing=press.unavailable;
  if(funding.warning)missing.push('Bharat.digital · '+funding.warning);
  const directory=await readDirectory().catch(e=>{missing.push('YC · '+failureReason(e));return [];});
  const since=Date.parse((Number(today.slice(0,4))-1)+'-01-01');
  const candidates=directory.filter(c=>c.status==='Active'&&/\bIndia\b/i.test(c.all_locations)&&
    c.launched_at*1000>=since&&/^[a-z0-9-]+$/.test(c.slug)).sort((a,b)=>b.launched_at-a.launched_at).slice(0,40)
    .map(({name,slug,industry,all_locations,one_liner,status,launched_at})=>({name,slug,industry,all_locations,one_liner,status,launched_at}));
  const funded=fundingLeads(mergedRows(readFunding(funding.csv),press.rows),{today,days:initial.days,reviewed:Object.keys(contacts)}).map(r=>r.company);
  const queue=[...new Set([...funded,...(previous?.young||young).map(c=>c.company)])].filter(name=>Object.hasOwn(sources,name));
  await save(bucket,key+'scan',{today,started:Date.now(),missing,news:press.rows,csv:funding.csv,fundingSource:funding.source,candidates,queue,young:previous?.young||young,sites:previous?.sites||sites});
  return json({state:'running'});
}

// One bounded chunk per poll keeps Worker subrequests and memory bounded.
async function advance(bucket,key){
  const job=await read(bucket,key+'scan');
  if(!job)return json({state:await bucket.get(key+'report')?'done':'idle'});
  if(job.candidates.length){
    const fresh=await youngStartups(job.candidates.splice(0,4),job.today,job.missing);
    job.young=[...fresh,...job.young.filter(c=>!fresh.some(x=>x.company===c.company))];
  }else if(job.queue.length){
    const names=job.queue.splice(0,3);
    const found=await discover(names,sources,job.today,[],job.missing);
    job.sites=mergeSites(job.sites,found);
  }
  if(job.candidates.length||job.queue.length){
    await save(bucket,key+'scan',job);
    return json({state:'running',remaining:job.candidates.length+job.queue.length});
  }
  const rows=mergedRows(readFunding(job.csv),job.news||[]);
  const {today,fundingSource}=job;
  const companies=startups(rows,job.young,job.sites,manual,contacts,{days:initial.days,today});
  const payload={companies,today,fundingSource,days:initial.days,defaults:{},newest:rows.map(r=>r.first_reported).sort().at(-1)};
  const previous=await read(bucket,key+'report');
  if(job.missing?.length>=6 && job.missing.some(x=>x.startsWith('YC ·')) && job.fundingSource==='cache' &&
      !job.sites.some(site=>site.checked===today)){
    await bucket.delete(key+'scan');
    return json({state:'failed'});
  }
  const baseline=previous?.payload?.scan?.finished>initial.scan?.finished?previous.payload:initial;
  payload.scan=scanSummary(companies,baseline,job.missing);
  await save(bucket,key+'report',{payload,news:job.news,finished:payload.scan.finished,csv:job.csv,sites:job.sites,young:job.young});
  await bucket.delete(key+'scan');
  return json({state:'done'});
}
export default {
  async fetch(request,env){
    const {origin,pathname}=new URL(request.url);
    const id=request.headers.get('oai-authenticated-user-id');
    const user=encodeURIComponent(id||'');
    const key='shared/v2/';
    const account='users/'+user+'/backup';
    try{
      if(request.method==='GET'&&pathname==='/'){
        const report=await read(env.BUCKET,key+'report');
        const content=report?template.replace(dataTag,()=>'<script id="data" type="application/json">'+JSON.stringify(report.payload).replaceAll('<','\\u003c')+'</script>'):template;
        return html(content.replace('<html lang="en">',()=>'<html lang="en" data-server="true" data-user="'+user+'">')
          .replace('Signed in as \'+server.user+\' · Account','Account')
          .replace('</form>',(id?'<a href="/signout-with-chatgpt?return_to=%2F" target="_top">Sign out of Roundup</a>':'<small>Guest data stays in this browser. Download a backup before switching profiles.</small><a href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in for account backups</a>')+'</form>')
          .replace('Checking funding, contacts and openings… You can keep browsing.','Checking funding, contacts and openings… Keep this tab open until the scan finishes.'));
      }
      if(request.method!=='POST'||request.headers.get('origin')!==origin||(request.headers.get('x-active-user')||'')!==user||request.headers.get('content-type')!=='application/json')return json({},403);
      if(pathname==='/backup'){
        if(!id)return json({},401);
        if(Number(request.headers.get('content-length'))>2000000)return json({},413);
        const raw=await request.text();
        if(raw.length>2000000)return json({},413);
        let data;
        try{data=JSON.parse(raw);if(!data?.load)validateBackup(data);}catch{return json({},400);}
        if(data.load){
          const saved=await read(env.BUCKET,account);
          return saved?json(saved):json({},404);
        }
        await save(env.BUCKET,account,data);
        return json({});
      }
      if(pathname==='/refresh'||pathname==='/status'){
        // Guests can request a scan of the fixed source list only. Only one poll can advance it.
        const bucket=env.BUCKET;
        const lock=key+'lock';
        const old=await bucket.get(lock);
        if(old && Date.now()-Number(await old.text())<120000)return json({state:'running'});
        const claimed=await bucket.put(lock,String(Date.now()),{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}});
        if(!claimed)return json({state:'running'});
        try{
          return pathname==='/refresh'?await startScan(bucket,key):await advance(bucket,key);
        }finally{await bucket.delete(lock);}
      }
      return json({},404);
    }catch{return json({},503);}
  }
};
