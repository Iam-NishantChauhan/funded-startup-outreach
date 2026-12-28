import test from 'node:test';
import assert from 'node:assert/strict';
import { attributes, directorySources, parsePage } from './discovery.js';

test('detect stack and fractional years without matching ordinary words',()=>{
  assert.deepEqual(attributes('Go to the next generation of Node.js, NextJS, React and .NET in Pune, 2.5–4 years'),{
    skills:['React.js','Node.js','Next.js','.NET'],locations:['Pune'],minYears:2.5,maxYears:4
  });
  assert.deepEqual(attributes('Go to the next task. NoSQL').skills,[]);
  assert.equal(attributes('6+ years in security').minYears,6);
});
test('career link is constrained and only job-specific public inboxes are captured',()=>{
  const site=parsePage('<a href="https://random.example/">Open roles</a><a href="/careers">Careers</a><a href="mailto:support@example.org">Support</a><a href="mailto:jobs@example.org">Apply</a>','https://example.org/');
  assert.equal(site.next,'https://example.org/careers');
  assert.deepEqual(site.emails,['jobs@example.org']);
});
test('board links use accessible names, exclude closed roles and deduplicate',()=>{
  const site=parsePage('<a href="/open" aria-label="SE/SSE - Backend"></a><a href="/open">SE/SSE - Backend</a><a href="/old">Software engineer - closed</a><a href="/sales">Sales lead</a>','https://example.org/jobs',true);
  assert.deepEqual(site.openings,[{title:'SE/SSE - Backend',source:'https://example.org/open',text:''}]);
});
test('job schema and team navigation noise',()=>{
  const site=parsePage('<footer><h3>Programs</h3>Co-Founder Matching</footer><script type="application/ld+json">{"@type":"JobPosting","title":"Full-stack developer","description":"Node.js","url":"/one"}</script>','https://example.org/jobs',true);
  assert.equal(site.openings[0].text,'Node.js');
  assert.equal(site.people.length,0);
});
test('directory requires one Indian company and an unambiguous valid slug',()=>{
  const company={name:'Apples',all_locations:'Pune, India',slug:'apples'};
  const find=arr=>directorySources(arr,['Apples']);
  assert.equal(find([company]).Apples,'https://www.ycombinator.com/companies/apples/jobs');
  for(const list of [[company,company],[{...company,slug:'../other'}],[{...company,all_locations:'London'}]])assert.deepEqual(find(list),{});
});

import {fetchPage,mergeSites} from './discovery.js';
test('follow same-host HTTPS redirects, retaining the canonical page URL',async()=>{
  const request=async url=>url==='https://demo.org/'?Response.redirect('https://www.demo.org/work',308):new Response('Open roles');
  assert.deepEqual(await fetchPage('https://demo.org/',100,request),{url:'https://www.demo.org/work',text:'Open roles'});
});
test('redirects cannot change the site, downgrade HTTPS, include credentials or loop forever',async()=>{
  for(const url of ['https://demo.org.other.org/','http://demo.org/','https://u@demo.org/','https://demo.org:8080/']){
    await assert.rejects(fetchPage('https://demo.org/',100,async()=>Response.redirect(url)),/outside approved/);
  }
  await assert.rejects(fetchPage('https://demo.org/',100,async url=>Response.redirect(url)),/Too many/);
});
test('retry temporary failures once and report permanent failures without a retry',async()=>{
  let calls=0;
  const result=await fetchPage('https://demo.org/',100,async()=>++calls===1?new Response(null,{status:503}):new Response('ok'));
  assert.equal(result.text,'ok');
  assert.equal(calls,2);
  await assert.rejects(fetchPage('https://demo.org/',100,async()=>{calls++;return new Response(null,{status:403});}),/HTTP 403/);
  assert.equal(calls,3);
  await assert.rejects(fetchPage('https://demo.org/',2,async()=>new Response('large')),/too large/);
});
test('a failed careers page preserves the last successful result and its original date',()=>{
  const old={company:'A',status:'checked',checked:'2026-12-20',notes:[{title:'Engineer'}]};
  const failed={company:'A',status:'Careers page · HTTP 503',checked:'2026-12-21',notes:[]};
  assert.deepEqual(mergeSites([old],[failed]),[old]);
  const closed={...failed,status:'checked'};
  assert.deepEqual(mergeSites([old],[closed]),[closed]);
});
