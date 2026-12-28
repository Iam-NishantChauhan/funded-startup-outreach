import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {draftWarnings,due,historyChange,metrics,profileRecords,resumeSkills,validateBackup} from './extras.js';
import {parsePage} from './discovery.js';
import {dashboardServer,personalize} from './serve.js';
import {buildDashboard} from './build.js';

test('public contacts from visible text and named leadership blocks, no guessed inboxes',()=>{
  const page=parsePage('<p>jobs@demo.org support@demo.org careers@other.org</p><div>CEO <a href="mailto:ana@demo.org">Ana</a></div><a href="/contact-us">Contact</a>','https://demo.org/');
  assert.deepEqual(page.emails,['jobs@demo.org','ana@demo.org']);
  assert.equal(page.contact,'https://demo.org/contact-us');
});
test('resume matching uses known skills and role vocabulary without substring matches',()=>{
  const skills=resumeSkills('React.js with NodeJS, C++, C#, JavaScript, Elixir. Go to the next task.',[{skills:['React.js','Elixir']}]);
  assert.deepEqual(skills,['React','Node.js','JavaScript','C#','C++','Elixir']);
});
test('manual status transitions retain history and stop follow-up reminders',()=>{
  const time=1000, day=86400000;
  const sent=historyChange({},{status:'Email sent',match:{recipient:'CEO@one.org'}},time);
  assert.equal(due(sent,time+5*day),false);
  assert.equal(due(sent,time+6*day),true);
  assert.equal(due({...sent,followedAt:time+6*day}),false);
  const reply=historyChange(sent,{status:'Replied'},time+7*day);
  assert.equal(due(reply),false);
  const closed=historyChange(reply,{status:'Closed'});
  assert.deepEqual(metrics([closed,{...sent,followedAt:time+6*day},{status:'Draft opened'}]),{sent:2,replies:1,rate:'50%',reminders:[]});
  assert.equal(historyChange(closed,{status:''}).sentAt,undefined);
});
test('duplicates use company and recipient within one profile and distinguish draft opens',()=>{
  const activity=new Map([['["A","startup","one"]',{status:'Draft opened',match:{recipient:'CEO@one.org'}}]]);
  const check=name=>draftWarnings('Subject\nHello','ceo@one.org','Two',profileRecords(activity,name));
  assert.match(check('A')[0],/Draft opened/);
  assert.deepEqual(check('B'),[]);
  assert.equal(metrics(profileRecords(activity,'A')).sent,0);
  assert.match(draftWarnings('Subject\n[Your name]','','One',[])[0],/Your name/);
});
test('reject malformed backups before replacing anything',()=>{
  assert.throws(()=>validateBackup({version:1,profiles:[['A',{skills:[]}]],activity:[]}));
  assert.throws(()=>validateBackup({version:1,profiles:[],activity:[['bad',{}]]}));
  assert.throws(()=>validateBackup({version:2,profiles:[],activity:[]}));
});
test('generated browser bundle parses and escapes embedded data',()=>{
  const html=buildDashboard({companies:['</script><script>']});
  assert.doesNotMatch(html,/<\/script><script>/);
  new Function(html.match(/<script>(.*?)<\/script>/s)[1]);
});
test('AI sends data only to the configured provider and parses a draft',async()=>{
  const draft=await personalize({resume:'example'},{CLAUDE_MODEL:'test',ANTHROPIC_API_KEY:'test'},async(url,opts)=>{
    assert.equal(url,'https://api.anthropic.com/v1/messages');
    assert.ok(opts.body.includes('example'));
    return Response.json({content:[{type:'text',text:'Subject\nHello'}]});
  });
  assert.equal(draft,'Subject\nHello');
});
function post(server,url,origin,user,body={},host=new URL(origin).host){
  return new Promise(resolve=>{
    const req=Object.assign(Readable.from([JSON.stringify(body)]),{method:'POST',url,headers:{host,origin,'x-roundup-user':user,'x-active-user':user,'content-type':'application/json'}});
    const res={setHeader(){},writeHead(code){this.code=code;return this;},end(data){resolve({code:this.code,body:JSON.parse(data)});}};
    server.emit('request',req,res);
  });
}
test('hosted backup reads are isolated and reject missing identity, traversal and cross-origin writes',t=>{
  const dir=mkdtempSync(join(tmpdir(),'roundup-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const origin='https://example.org';
  const server=dashboardServer({ROUNDUP_ORIGIN:origin},undefined,dir);
  const data={version:1,profiles:[['A',{skills:'React'}]],activity:[]};
  const call=(user,body)=>post(server,'/backup',origin,user,body);
  return (async()=>{
    assert.equal((await call('',data)).code,403);
    assert.equal((await call('../B',data)).code,403);
    assert.equal((await post(server,'/backup','https://other.org','alice',data,'example.org')).code,403);
    assert.equal((await call('alice',data)).code,200);
    assert.equal((await call('bob',{load:true})).code,404);
    assert.deepEqual((await call('alice',{load:true})).body,data);
  })();
});
test('refresh starts one fixed command and exposes completion',async()=>{
  const proc=new EventEmitter();
  let calls=0;
  const server=dashboardServer({},(exe,args)=>{calls++;assert.equal(exe,process.execPath);assert.equal(args[1],'--scan');return proc;});
  const call=path=>post(server,path,'http://localhost:4173','');
  assert.equal((await call('/refresh')).body.state,'running');
  await call('/refresh');
  assert.equal(calls,1);
  proc.emit('close',0);
  assert.equal((await call('/status')).body.state,'done');
});

import {actionable,scanSummary} from './extras.js';
import {headlines,news} from './news.js';
test('Explore requires both a working-format contact and a sourced role',()=>{
  const lead={company:'Arc',contact:'jobs@arc.example',roles:[{title:'Engineer',source:'https://arc.example/jobs'}]};
  assert.equal(actionable(lead),true);
  for(const changes of [{roles:[]},{contact:''},{verification:'invalid'},{roles:[{title:'Engineer'}]}])assert.equal(actionable({...lead,...changes}),false);
  const first=scanSummary([lead],{companies:[]},[],1000);
  assert.deepEqual([first.added,first.emails,first.roles],[1,1,1]);
  const again=scanSummary([lead],{companies:[lead],scan:first},[],2000);
  assert.deepEqual([again.added,again.emails,again.roles,again.firstSeen.arc],[0,0,0,1000]);
});
test('news reads dated articles only, excludes loans and keeps cached articles when feeds fail',async()=>{
  const today='2026-12-28';
  const xml='<rss><item><title>Tech startup Demo raises $5M in seed funding</title><link>https://entrackr.com/sample</link><pubDate>2026-12-27</pubDate></item></rss>';
  const rows=headlines('Entrackr',xml,today);
  assert.equal(rows[0].startup,'Demo');
  assert.equal(headlines('Entrackr',xml.replace('seed','debt'),today).length,0);
  assert.equal(headlines('YourStory',xml,today).length,0);
  const fallback=await news(today,rows,async()=>{throw Error()});
  assert.equal(fallback.unavailable.length,4);
  assert.deepEqual(fallback.rows,rows);
});
