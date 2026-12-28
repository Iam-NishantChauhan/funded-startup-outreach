import { readFunding,feed } from './leads.js';
import { addressFor } from './outreach.js';

export async function refreshFunding(cache,request=fetch) {
  let lastError;
  let previous=[];
  try { if(cache)previous=readFunding(cache); } catch { /* A successful download replaces a corrupt cache. */ }
  const latest=rows=>rows.map(r=>r.first_reported).sort().at(-1);
  for(let attempt=0;attempt<2;attempt++){
    try {
      const response=await request(feed,{signal:AbortSignal.timeout(16000)});
      if(!response.ok)throw Error('HTTP '+response.status);
      const csv=await response.text(), rows=readFunding(csv);
      if(!rows.length)throw Error('Empty funding feed');
      if(previous?.length && latest(rows)<latest(previous))throw Error('Feed older than cache');
      return {csv,source:'live'};
    } catch(error){lastError=error;}
  }
  if(!previous?.length)throw lastError;
  return {csv:cache,source:'cache',warning:lastError.message};
}

export async function verifyContacts(rows,key,request=fetch) {
  if(!key)throw Error('Set HUNTER_API_KEY to use --verify. No requests were sent to Hunter.');
  const checks=new Map();
  for(const row of rows){
    const email=addressFor(row).toLowerCase();
    if(!email)continue;
    if(!checks.has(email)){
      const url='https://api.hunter.io/v2/email-verifier?'+new URLSearchParams({email});
      let status='unknown';
      try {
        const response=await request(url,{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000),redirect:'error'});
        if(!response.ok)throw Error('HTTP '+response.status);
        const {data}=await response.json();
        if(data?.accept_all || data?.status==='accept_all')status='catch-all';
        else if(['valid','invalid','disposable','unknown'].includes(data?.status))status=data.status;
      } catch(e){console.warn('Hunter verification unavailable:',e.message);}
      checks.set(email,status);
    }
    row.verification=checks.get(email);
  }
  return checks.size;
}
