import {news,mergedRows} from './news.js';
import {scanSummary,actionable} from './extras.js';
import { startups } from './startups.js';
import { youngStartups } from './young.js';
import { startupDraft } from './filters.js';
import { buildDashboard } from './build.js';
import { parseArgs } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { discover, readDirectory, mergeSites, failureReason } from './discovery.js';
import { refreshFunding, verifyContacts } from './refresh.js';
import { fundingLeads, indiaToday, readFunding, spreadsheet } from './leads.js';

const read = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const { values } = parseArgs({ options: {
  days: { type:'string', default:'30' }, input: { type:'string' },
  verify: {type:'boolean'}, scan: {type:'boolean'}, share: { type:'boolean' }, help: { type:'boolean' }
}});
if (values.help) {
  console.log('npm start -- [--days 30] [--input path/to/funding.csv] [--share] [--scan] [--verify]');
  process.exit();
}

async function main() {
  const days = Number(values.days);
  if (!Number.isSafeInteger(days) || days < 1) throw Error('Use a positive whole number of days.');
  const funding=values.input ? {csv:read(values.input),source:'file'} :
    await refreshFunding(existsSync('out/funding.csv') ? read('out/funding.csv') : '');
  const {csv,source:fundingSource}=funding;
  if(funding.warning)console.warn('Using cached funding after two attempts:',funding.warning);
  let rows = readFunding(csv);
  if (!rows.length) throw Error('No valid funding rows found.');
  const today = indiaToday();
  const file='out/sites.json';
  let sites = existsSync(file) ? json(file) : [];
  const contacts=json('contacts.json');
  let young=existsSync('out/young.json')?json('out/young.json'):[];
  mkdirSync('out',{recursive:true});
  const previous=existsSync('out/share/index.html')?JSON.parse(read('out/share/index.html').match(/<script id="data"[^>]*>(.*?)<\/script>/s)[1]):null;
  const cache=existsSync('out/news.json')?json('out/news.json'):[];
  const press=values.input?{rows:cache,unavailable:[]}:await news(today,cache);
  if(!values.input)writeFileSync('out/news.json',JSON.stringify(press.rows));
  rows=mergedRows(rows,press.rows);
  const missing=press.unavailable;
  if(funding.warning)missing.push('Bharat.digital · '+funding.warning);
  if(values.scan) {
    const companies=fundingLeads(rows,{days,today,reviewed:Object.keys(contacts)}).map(r=>r.company);
    const directory=await readDirectory().catch(e=>{missing.push('YC · '+failureReason(e));return [];});

    const recent=await youngStartups(directory,today,missing);
    if(recent.length){
      young=[...recent,...young.filter(old=>!recent.some(row=>row.company===old.company))];
      writeFileSync('out/young.json',JSON.stringify(young,null,2));
    }
    const sources=json('sources.json');
    const extra=young.map(item=>item.company).filter(name=>Object.hasOwn(sources,name));
    const found=await discover([...new Set([...companies,...extra])],sources,today,directory,missing);
    sites=mergeSites(sites,found);
    writeFileSync(file,JSON.stringify(sites,null,2));
  }
  const companies=startups(rows,young,sites,json('opportunities.json'),contacts,{days,today});
  if(values.verify)console.log('Hunter checks requested:',await verifyContacts(companies,process.env.HUNTER_API_KEY));
  const newest = rows.map(r => r.first_reported).sort().at(-1);
  const initial = !values.share && existsSync('profile.json') ? json('profile.json') : {};
  const defaults = {skills:initial.skills || '', locations:initial.locations || '', years:String(initial.years ?? '')};
  const fields=['company','sector','locations','reported','stage','amount','funding','year','summary','team','contact','kind','emailSource','verification','about','website','careers','openings','skills','draft'];
  const output=values.share?'out/share':'out';
  mkdirSync(output,{recursive:true});
  const records=companies.filter(actionable).map(row=>({...row,team:row.people.map(p=>[p.name,p.role].filter(Boolean).join(' · ')).join(', '),
    openings:row.roles.map(r=>r.title).join(', '),draft:startupDraft(row,defaults)}));
  writeFileSync(output+'/startups.csv',spreadsheet(records,fields));
  const scan=values.scan?scanSummary(companies,previous,missing):previous?.scan;
  const payload={companies,defaults,days,newest,today,fundingSource,scan};
  console.log(records.length,'with email and openings',missing.length?'Unavailable: '+missing.join(', '):'');
  writeFileSync(output+'/index.html',buildDashboard(payload));
  if(fundingSource==='live')writeFileSync('out/funding.csv',csv);
  if(!values.share){
    mkdirSync('out/share',{recursive:true});
    writeFileSync('out/share/index.html',buildDashboard({...payload,defaults:{}}));
  }
  console.log(companies.length,'startups ·',companies.filter(c=>c.contact).length,'published inboxes');
  console.log('Latest report '+newest+' · Open '+output+'/index.html');
}
main().catch(e=>{console.error(e.message,e.cause?.message||'');process.exitCode=1;});
