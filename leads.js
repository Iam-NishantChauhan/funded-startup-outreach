import Papa from 'papaparse';

export const feed = 'https://bharat.digital/startups/funding.csv';

export function indiaToday(now = new Date()) {
  return now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
}

export function readFunding(csv) {
  const { data, errors, meta } = Papa.parse(csv.replace(/^\uFEFF/, ''), {
    header: true, skipEmptyLines: 'greedy', delimiter: ',', transform: s => s.trim()
  });
  // Records with fewer than three sources omit trailing source columns.
  const required = ['first_reported', 'startup', 'finance', 'stage', 'category', 'url_1', 'amount_first_reported'];
  if (!required.every(k => meta.fields?.includes(k)) || !data.length ||
      errors.some(e => e.code !== 'TooFewFields')) {
    throw Error('Invalid funding feed. Check the source and column headers.');
  }
  return data.filter(r => r.startup && /^\d{4}-\d\d-\d\d$/.test(r.first_reported)
    && Number.isFinite(Date.parse(r.first_reported)) && /^https?:\/\//i.test(r.url_1));
}

function eligible(r) {
  return r.finance === 'equity' && !/\b(debt|buyout)\b/i.test(r.stage)
    && !/\b(bank|fund|NaBFID|IREDA)\b/i.test(r.startup)
    && !/[-/](loan|debentures|bonds|fund-iii)(?:[-/]|$)/i.test(r.url_1);
}

const key = name => name.toLowerCase().trim().replace(/\s+/g, ' ');
export function fundingLeads(rows,{days,today,reviewed=[]}){
  const seen=new Set(),results=[];
  for (const r of rows.toSorted((a,b)=>b.first_reported.localeCompare(a.first_reported))) {
    const age=(Date.parse(today)-Date.parse(r.first_reported))/86400000;
    const company=key(r.startup);
    if(age<0 || age>=days || !eligible(r) || seen.has(company) || company.length<2)continue;
    // Require a startup round or a reviewed startup source before including an unclassified deal.
    if(!/seed|series|angel|venture|bridge/i.test(r.stage) && !r.publisher && !reviewed.includes(r.startup) && !/startup/i.test(r.url_1))continue;
    seen.add(company);
    results.push({company:r.startup,reported:r.first_reported,stage:r.stage,amount:r.amount_first_reported,
      publisher:r.publisher,sector:r.category,funding:r.url_1,locations:r.city?[r.city]:[]});
  }
  return results;
}

export function spreadsheet(rows, fields) {
  return Papa.unparse({ fields, data: rows.map(row => fields.map(k => String(row[k] ?? ''))) },
    { escapeFormulae: /^[\s]*[=+@-]|^[\t\r\n]/ }) + '\r\n';
}
