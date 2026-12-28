import {load} from 'cheerio';
import {attributes,page,failureReason} from './discovery.js';

export function youngCompany(html,seed,today){
  const $=load(html);
  const data=JSON.parse($('[data-page]').first().attr('data-page') || '{}').props;
  const c=data?.company, year=Number(c?.year_founded);
  if(!year || c.slug!==seed.slug || !['IN','India'].includes(c.country) ||
     year<Number(today.slice(0,4))-1 || year>Number(today.slice(0,4)))return;
  const source='https://www.ycombinator.com/companies/'+seed.slug;
  const people=(c.founders||[]).filter(f=>f.is_active!==false && f.full_name).map(f=>({
    name:f.full_name,role:f.title || 'Founder',profile:/^https:\/\/(?:[a-z]+\.)?linkedin\.com\/in\//i.test(f.linkedin_url)?f.linkedin_url:''
  }));
  const roles=[];
  for(const job of data.jobPostings||[]){
    const title=job.title || '';
    if(!/engineer|developer|full.?stack|software|technical staff/i.test(title) || /intern|contract/i.test(title))continue;
    const location=String(job.location || job.location_string || '');
    if(!/India|Bengaluru|Bangalore|Mumbai|Delhi|Hyderabad|Pune|Noida|Chennai/i.test(location))continue;
    const details=attributes(title+' '+(job.description||''));
    roles.push({title,source:source+'/jobs',...details,locations:attributes(location).locations});
  }
  return {company:c.name,year,people,sector:seed.industry,website:c.website,about:source,
    locations:[c.city || c.location?.split(',')[0]].filter(Boolean),size:c.team_size,
    checked:today,roles,summary:c.one_liner || seed.one_liner || '',careers:source+'/jobs'};
}

export async function youngStartups(directory,today,missing=[]){
  const since=Date.parse((Number(today.slice(0,4))-1)+'-01-01');
  const queue=directory.filter(c=>c.status==='Active' && /\bIndia\b/i.test(c.all_locations) &&
    c.launched_at*1000>=since && /^[a-z0-9-]+$/.test(c.slug)).sort((a,b)=>b.launched_at-a.launched_at).slice(0,40);
  const startups=[];
  async function worker(){
    while(queue.length){
      const c=queue.shift();
      try{
        const data=await page('https://www.ycombinator.com/companies/'+c.slug);
        const result=youngCompany(data,c,today);
        if(result)startups.push(result);
      }catch(e){missing.push('YC '+c.name+' · '+failureReason(e));console.warn(c.name,e.message);}
    }
  }
  await Promise.all([worker(),worker()]);
  return startups.sort((a,b)=>b.year-a.year||a.company.localeCompare(b.company));
}
