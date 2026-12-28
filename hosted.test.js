import test from 'node:test';
import assert from 'node:assert/strict';
import {bundleHosted} from './bundle-hosted.mjs';
import {buildDashboard} from './build.js';

const bundle=await bundleHosted({
  './out/share/index.html':buildDashboard({companies:[],days:60,defaults:{},today:'2026-12-28'}),
  './out/young.json':[], './out/sites.json':[], './out/news.json':[], './out/funding.csv':''
});
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('Roundup hosted guest access, shared reports, restore and refresh completion',async()=>{
  const files=new Map();
  const BUCKET={get:key=>files.has(key)?{json:()=>JSON.parse(files.get(key))}:null,put:(key,text)=>files.set(key,text),delete:key=>files.delete(key)};
  const origin='https://roundup.example';
  const call=(name,path='/',body)=>worker.fetch(new Request(origin+path,{
    method:body?'POST':'GET',headers:{origin,'x-active-user':name,'oai-authenticated-user-id':name,'content-type':'application/json'},
    body:body&&JSON.stringify(body)
  }),{BUCKET});
  const landing=await (await call('')).text();
  assert.match(landing,/signin-with-chatgpt/);
  assert.match(landing,/id="data"/);
  const page=await (await call('alice')).text();
  assert.match(page,/data-user="alice"/);
  assert.doesNotMatch(page,/nishant/i);
  assert.deepEqual(JSON.parse(page.match(/<script id="data"[^>]*>(.*?)<\/script>/s)[1]).defaults,{});
  new Function(page.match(/<script>(.*?)<\/script>/s)[1]);
  const backup={version:1,profiles:[['Me',{skills:'Go'}]],activity:[]};
  assert.equal((await call('alice','/backup',backup)).status,200);
  assert.equal((await call('bob','/backup',{load:true})).status,404);
  assert.deepEqual(await (await call('alice','/backup',{load:true})).json(),backup);
  assert.equal((await call('','/backup',backup)).status,401);
  const csv='startup,first_reported,finance,stage,category,url_1,amount_first_reported\nSampleTest,2026-12-28,equity,seed,tools,https://example.org,10';
  files.set('shared/v2/scan',JSON.stringify({csv,today:'2026-12-28',fundingSource:'live',young:[],sites:[],queue:[],candidates:[]}));
  assert.equal((await (await call('alice','/status',{})).json()).state,'done');
  assert.match(await (await call('alice')).text(),/SampleTest/);
  assert.match(await (await call('')).text(),/SampleTest/);
});
