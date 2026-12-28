import test from 'node:test';
import assert from 'node:assert/strict';
import {addressFor,composeLinks,eventStatus,gmailResult,gmailThreads} from './outreach.js';
import {verifyContacts,refreshFunding} from './refresh.js';

test('mail clients receive one recipient and preserve punctuation, line breaks and Unicode',()=>{
  const to=addressFor({contact:'Team · A+jobs@example.org · public'});
  const {gmail,mailto}=composeLinks('R&D + C#\r\n\r\n₹20\nhttps://example.org/?a=1&b=2',to);
  const web=new URL(gmail),mail=new URL(mailto);
  assert.equal(to,'A+jobs@example.org');
  assert.equal(web.searchParams.get('to'),to);
  assert.equal(decodeURIComponent(mail.pathname),to);
  assert.equal(web.searchParams.get('su'),'R&D + C#');
  assert.equal(mail.searchParams.get('subject'),'R&D + C#');
  assert.equal(mail.searchParams.get('body'),web.searchParams.get('body'));
  assert.equal(mail.searchParams.get('body'),'₹20\nhttps://example.org/?a=1&b=2');
});
test('clicks never imply an application or send, and do not downgrade advanced stages',()=>{
  assert.equal(eventStatus('','Viewed'),'Viewed');
  assert.equal(eventStatus('Viewed','Draft opened'),'Draft opened');
  assert.equal(eventStatus('Email sent','Draft opened'),'Email sent');
  assert.equal(eventStatus('Replied','Email sent'),'Replied');
  assert.equal(eventStatus('Closed','Replied'),'Closed');
});
const target={recipient:'jobs@example.org',subject:'My portfolio',started:1000000};
function message(labels,headers,time){
  return {labelIds:labels,internalDate:String(time),payload:{headers:Object.entries(headers).map(([name,value])=>({name,value}))}};
}
const sent=message(['SENT'],{To:'Hiring <jobs@example.org>',subject:target.subject},1005000);
const reply=message(['INBOX'],{From:target.recipient},1007000);
test('Gmail match needs a sent label, timestamp, exact subject and recipient',()=>{
  assert.equal(gmailResult({messages:[sent]},target),'Email sent');
  assert.equal(gmailResult({messages:[sent,reply]},target),'Replied');
  assert.equal(gmailResult({messages:[{...sent,labelIds:['DRAFT']},reply]},target),undefined);
  for(const different of [{started:5000000},{subject:'Different'},{recipient:'other@example.org'}]){
    assert.equal(gmailResult({messages:[sent,reply]},{...target,...different}),undefined);
  }
  assert.equal(gmailResult({messages:[sent,{...reply,internalDate:'1001000'}]},target),'Email sent');
});
test('Gmail connector sends only GET requests for recent sent threads and selected headers',async()=>{
  const calls=[];
  await gmailThreads('test',async(url,options)=>{
    calls.push(new URL(url));
    assert.equal(options.method,undefined);
    assert.equal(options.headers.Authorization,'Bearer test');
    return Response.json({threads:[{id:'abc'}]});
  });
  assert.equal(calls[0].searchParams.get('labelIds'),'SENT');
  assert.equal(calls[1].searchParams.get('format'),'metadata');
  assert.deepEqual(calls[1].searchParams.getAll('metadataHeaders'),['To','From','Subject']);
  assert.doesNotMatch(calls[1].searchParams.get('fields'),/body|snippet/);
});
test('Hunter verification deduplicates and distinguishes catch-all domains',async()=>{
  const rows=[{contact:target.recipient},{hiringEmail:target.recipient}];
  await assert.rejects(verifyContacts(rows,''),/HUNTER_API_KEY/);
  let calls=0;
  await verifyContacts(rows,'test',async(url,options)=>{
    calls++;
    assert.equal(new URL(url).searchParams.get('email'),target.recipient);
    assert.equal(options.headers.Authorization,'Bearer test');
    return Response.json({data:{status:'valid',accept_all:true}});
  });
  assert.equal(calls,1);
  assert.ok(rows.every(row=>row.verification==='catch-all'));
});
const csv='first_reported,startup,category,stage,amount_first_reported,finance,url_1\n2026-12-23,Example,AI,Seed,100,equity,https://example.org';
test('refresh retries and recovers without using an older cached report',async()=>{
  let tries=0;
  const result=await refreshFunding(csv,async()=>++tries===1?new Response('',{status:503}):new Response(csv));
  assert.equal(tries,2);
  assert.equal(result.source,'live');
});
test('invalid, older or unreachable feed leaves the previous usable result intact',async()=>{
  for(const response of ['maintenance',csv.replace('12-23','12-22'),'']){
    const result=await refreshFunding(csv,async()=>new Response(response));
    assert.equal(result.csv,csv);
    assert.equal(result.source,'cache');
  }
  await assert.rejects(refreshFunding('',async()=>new Response('down')));
});
