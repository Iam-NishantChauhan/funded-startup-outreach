import {fundingLeads} from './leads.js';
const normalized=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const fresh=(checked,today,days)=>checked<=today && Date.parse(today)-Date.parse(checked)<days*86400000;
const unique=items=>[...new Set(items.filter(Boolean))];

export function startups(rows,young,sites,manual,contacts,{days,today}){
  const funded=fundingLeads(rows,{days,today,reviewed:Object.keys(contacts)});
  const byName=new Map();
  for(const company of funded)byName.set(normalized(company.company),company);
  for(const entry of young){
    if(!(entry.year>=Number(today.slice(0,4))-1 && entry.year<=Number(today.slice(0,4))))continue;
    const key=normalized(entry.company);
    byName.set(key,{...entry,...byName.get(key)});
  }
  const result=[];
  for(const item of byName.values()){
    const site=sites.find(s=>s.company===item.company && fresh(s.checked,today,7));
    const profile=Object.hasOwn(contacts,item.company)?contacts[item.company]:{};
    const roleMap=new Map();
    const add=({title,source,skills,locations,minYears,maxYears,detail})=>{
      roleMap.set(normalized(title),{title,source,skills:skills||[],locations:locations||[],minYears,maxYears,detail});
    };
    if(fresh(item.checked,today,7))for(const r of item.roles||[])add(r);
    for(const r of site?.notes||[])add(r);
    for(const r of manual)if(r.company===item.company && r.reported===item.reported && fresh(r.checked,today,30))add(r);
    const roles=[...roleMap.values()];
    const people=profile.people||item.people||(site?.people||[]).map(label=>{
      const [name,role]=label.split(' · ');
      return {name,role};
    });
    people.sort((a,b)=>Number(/CTO|CPTO/i.test(b.role))-Number(/CTO|CPTO/i.test(a.role)));
    const email=profile.email || site?.emails?.find(e=>/^founders@/i.test(e)) || site?.emails?.[0] || '';
    const kind=profile.kind || (email?(/^(founders?|ceo|cto)@/i.test(email)?'Leadership inbox':'Published work email'):'');
    const additionalEmails=(site?.emails||[]).filter(e=>e!==email && site.emailSources?.[e]).map(address=>({address,url:site.emailSources[address]}));
    const locations=unique([...(profile.locations||[]),...(item.locations||[]),...roles.flatMap(r=>r.locations)]);
    const about=profile.about || item.about || site?.about;
    const emailSource=profile.emailSource || (email?site?.emailSources?.[email] || site?.careers || site?.start:'');
    const source=about||item.funding;
    result.push({...item,...profile,about,source,people,locations,roles,
      summary:profile.summary||item.summary||'',contact:email,emailSource,kind,additionalEmails,
      greeting:profile.greeting||item.company+' team',website:item.website||site?.start,
      careers:profile.careers||site?.careers||item.careers,checked:site?.checked||item.checked,
      founderSearch:'https://www.google.com/search?q='+encodeURIComponent('"'+item.company+'" India ("co-founder" OR "CTO" OR "CEO")'),
      skills:unique(roles.flatMap(r=>r.skills)),track:'startup'});
  }
  return result;
}
