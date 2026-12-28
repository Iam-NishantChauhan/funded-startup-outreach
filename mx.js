import { Resolver } from 'node:dns/promises';

export async function checkMailDomains(emails){
  const mailDomains={};
  const resolver=new Resolver({timeout:2500,tries:1});
  for(const domain of [...new Set(emails.map(x=>x.split('@')[1]))].slice(0,5)) {
    try {
      const mx=await resolver.resolveMx(domain);
      mailDomains[domain]=mx.some(r=>r.exchange && r.exchange!=='.') ? 'MX found' : 'MX unconfirmed';
    } catch { mailDomains[domain]='MX unconfirmed'; }
  }
  return mailDomains;
}
