import {load} from 'cheerio';
import {indiaToday} from './leads.js';
import {page,failureReason} from './discovery.js';

const feeds={
  Inc42:'https://inc42.com/buzz/feed/',
  Entrackr:'https://entrackr.com/rss',
  YourStory:'https://yourstory.com/feed',
  VCCircle:'https://www.vccircle.com/'
};
export function headlines(name,text,today){
  const articles=[];
  if(name==='VCCircle'){
    const $=load(text);
    JSON.parse($('#__NEXT_DATA__').text(),(_,v)=>{
      if(v?.publish && v.title && /^[a-z0-9-]+$/i.test(v.slug))
        articles.push([v.title,feeds[name]+v.slug,v.publish.slice(0,10)]);
      return v;
    });
  }else{
    const $=load(text,{xml:true});
    $('item').each((_,item)=>{
      const date=new Date($(item).find('pubDate').text());
      if(Number.isFinite(+date))articles.push([$(item).find('title').text(),$(item).find('link').text().trim(),indiaToday(date)]);
    });
  }
  if(!articles.length)throw Error('Missing dated headlines');
  const rows=[];
  for(const [title,url,date] of articles){
    if(date>today||!/^\d{4}-\d\d-\d\d$/.test(date))continue;
    let link;
    try{link=new URL(url);}catch{continue;}
    if(link.protocol!=='https:'||link.hostname.replace(/^www\./,'')!==new URL(feeds[name]).hostname.replace(/^www\./,''))continue;
    const match=title.replace(/^exclusive:\s*/i,'').match(/^(.{2,85}?)\s+(?:raises|bags|secures|snags|lands|nets|closes)\s+(.+)/i);
    if(!match||!/\$|₹|\b(?:rs\.?|inr|funding|funds|round|investment|capital)\b/i.test(match[2])||/\b(?:debt|loan|bonds?|IPO|buyout|fund|bank|acquisition|mandate|contract|order|profit|revenue)\b/i.test(title))continue;
    const startup=match[1].replace(/^.*\b(?:startup|start-up|platform|brand|company|firm)\s+/i,'').trim();
    if(!/^[a-z0-9][a-z0-9 .&'-]{1,54}$/i.test(startup)||startup.split(/\s+/).length>5)continue;
    rows.push({startup,first_reported:date,finance:'equity',stage:match[2].match(/pre-seed|seed|series [a-z]\b|bridge/i)?.[0]||'Funding',category:'',url_1:link.href,amount_first_reported:match[2].match(/(?:\$|₹|Rs\.?|INR)\s*[\d,.]+\s*(?:million|billion|crore|cr|mn|bn|m|b)?/i)?.[0]?.trim()||'',publisher:name});
  }
  return rows;
}
export async function news(today,cache=[],fetchPage=page){
  const unavailable=[];
  const batches=await Promise.all(Object.entries(feeds).map(async([name,url])=>{
    try{return headlines(name,await fetchPage(url),today);}
    catch(error){unavailable.push(name+" · "+failureReason(error));return [];}
  }));
  const rows=new Map();
  for(const row of [...cache,...batches.flat()]){
    if(Date.parse(today)-Date.parse(row.first_reported)<90*86400000)rows.set(row.url_1,row);
  }
  return {rows:[...rows.values()],unavailable};
}
export function mergedRows(base,extra){
  const seen=new Set(base.map(r=>r.startup.toLowerCase().trim()));
  return [...base,...extra.filter(r=>!seen.has(r.startup.toLowerCase().trim()))];
}
