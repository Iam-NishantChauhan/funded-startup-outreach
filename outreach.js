// Also embedded in the standalone HTML by build.js.
export function addressFor(row) {
  const text=[row.contact,row.hiringEmail].filter(Boolean).join(' ');
  return text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)?.[0] || '';
}

export function composeLinks(draft,recipient) {
  const [first,...rest]=draft.split(/\r?\n/);
  const subject=first.trim().replace(/[\r\n]/g,' ');
  const body=rest.join('\n').trim();
  const params=new URLSearchParams({view:'cm',fs:'1',su:subject,body});
  if(recipient)params.set('to',recipient);
  return {
    subject,recipient,
    gmail:'https://mail.google.com/mail/?'+params,
    mailto:'mailto:'+encodeURIComponent(recipient).replace('%40','@')+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)
  };
}

export function eventStatus(status,event) {
  if(['Interview','Closed','Replied'].includes(status))return status;
  if(event==='Replied')return event;
  if(['Applied','Email sent'].includes(status))return status;
  if(event==='Email sent')return event;
  if(event==='Viewed' && status)return status;
  return event;
}

// Gmail metadata only. A click by itself never counts as sent.
export function gmailResult(thread, target) {
  if(!target.recipient || !target.subject || !target.started)return;
  const messages=thread.messages || [];
  const header=(m,key)=>m.payload?.headers?.find(h=>h.name.toLowerCase()===key)?.value || '';
  const includes=(m,key)=> (header(m,key).toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g)||[]).includes(target.recipient.toLowerCase());
  const sent=messages.find(m=>m.labelIds?.includes('SENT') && Number(m.internalDate)>=target.started-60000 &&
    header(m,'subject').trim()===target.subject && includes(m,'to'));
  if(!sent)return;
  const reply=messages.some(m=>Number(m.internalDate)>Number(sent.internalDate) &&
    !m.labelIds?.some(x=>['DRAFT','SENT','TRASH','SPAM'].includes(x)) && includes(m,'from'));
  return reply?'Replied':'Email sent';
}

export async function gmailThreads(token,request=fetch) {
  const get=async (path,params)=>{
    const response=await request('https://gmail.googleapis.com/gmail/v1/users/me/'+path+'?'+params,
      {headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000),redirect:'error'});
    if(!response.ok)throw Error('Gmail metadata request failed ('+response.status+').');
    return response.json();
  };
  const {threads=[]}=await get('threads','labelIds=SENT&maxResults=25&fields=threads(id)');
  const query=new URLSearchParams({format:'metadata',fields:'messages(internalDate,labelIds,payload/headers)'});
  for(const k of ['To','From','Subject'])query.append('metadataHeaders',k);
  const result=[];
  for(let i=0;i<threads.length;i+=4){
    const batch=threads.slice(i,i+4);
    result.push(...await Promise.all(batch.map(t=>get('threads/'+encodeURIComponent(t.id),query))));
  }
  return result;
}
