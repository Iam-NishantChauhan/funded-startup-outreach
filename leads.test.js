import { startups } from './startups.js';
import {youngCompany} from './young.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFunding, spreadsheet, fundingLeads, indiaToday } from './leads.js';
import { assess, startupFit, startupDraft } from './filters.js';

const csv = 'first_reported,startup,category,stage,amount_first_reported,finance,url_1,url_2\r\n' +
  '2026-12-24,"Example, Inc",AI,Seed,"Rs 1,000 Cr",equity,https://example.org';
const [row] = readFunding(csv);
const config = {days:7,today:'2026-12-24'};
const note = {track:'jobs',company:row.startup,reported:row.first_reported,checked:config.today};
test('quoted fields, optional sources and invalid feed',()=>{
  assert.equal(row.startup,'Example, Inc');
  assert.equal(row.amount_first_reported,'Rs 1,000 Cr');
  assert.throws(()=>readFunding('maintenance'));
});
test('India day boundary, date window and deduplication',()=>{
  assert.equal(indiaToday(new Date('2026-12-23T18:30:00Z')),config.today);
  const input = ['17','18','24','25'].map(day=>({...row,first_reported:'2026-12-'+day,startup:day}));
  const out = fundingLeads([...input,...input,{...row,finance:'debt'}],config);
  assert.deepEqual(out.map(x=>x.company),['24','18']);
});
test('startups stay in the feed without a job and expired roles are dropped',()=>{
  for (const change of [{reported:'2026-12-20'},{checked:'2026-11-24'}]){
    const list=startups([row],[],[],[{...note,...change}],{},config);
    assert.equal(list.length,1);
    assert.equal(list[0].roles.length,0);
  }
});
test('prevent formula evaluation in exports',()=>{
  assert.match(spreadsheet([{company:'=43'}],['company']),/'=43/);
});
const profile={skills:'reactjs, Nodejs, .Net, SQL',locations:'Bangalore, Remote',years:'2.5'};
test('aliases, fractional experience and any skill',()=>{
  const result=assess({...note,skills:['React.js','Node.js','dotnet','NoSQL'],locations:['Bengaluru'],minYears:2,maxYears:3},profile);
  assert.deepEqual(result,{matches:['React.js','Node.js','dotnet'],missing:[],conflicts:[]});
});
test('missing data and conflicts are distinct',()=>{
  assert.deepEqual(assess(note,profile).missing,['skills','location','experience']);
  assert.deepEqual(assess({...note,skills:['NoSQL'],locations:['Delhi'],minYears:3},profile).conflicts,['skills','location','experience']);
  assert.deepEqual(assess({...note,minYears:1},{...profile,years:'0'}).conflicts,['experience']);
});
test('one founder message per company with a single best role, no guessed address',()=>{
  const roles=[{...note,title:'Frontend Engineer',skills:['React'],minYears:2},{...note,title:'Senior Engineer',skills:['Node.js'],minYears:6}];
  const list=startups([row,row],[],[],roles,{},config);
  assert.equal(list.length,1);
  assert.equal(list[0].contact,'');
  assert.equal(list[0].roles.length,2);
  assert.equal(startupFit(list[0],profile).role.title,'Frontend Engineer');
  const draft=startupDraft(list[0],profile);
  assert.match(draft,/2.5 years/);
  assert.match(draft,/full-time/);
  assert.doesNotMatch(draft,/Senior Engineer|project estimate/i);
});
test('active Indian founder profile requires a recent founding year, not just a new batch',()=>{
  const sample={slug:'demo',country:'IN',name:'Demo',year_founded:2026,founders:[{full_name:'CEO',title:'Founder/CEO'},{full_name:'Former',is_active:false}]};
  const parse=company=>youngCompany('<div data-page=\''+JSON.stringify({props:{company}})+'\'></div>',{slug:'demo'},config.today);
  assert.equal(parse(sample).people.length,1);
  for(const change of [{slug:'different'},{country:'US'},{year_founded:2023},{year_founded:null}])assert.equal(parse({...sample,...change}),undefined);
});
test('young and funded company deduplicates and keeps both sources',()=>{
  const young=[{company:row.startup,year:2026,roles:[],about:'https://example.org/profile'}];
  const combined=startups([row],young,[],[],{},config);
  assert.equal(combined.length,1);
  assert.equal(combined[0].year,2026);
  assert.equal(combined[0].funding,row.url_1);
  assert.equal(combined[0].about,young[0].about);
});
