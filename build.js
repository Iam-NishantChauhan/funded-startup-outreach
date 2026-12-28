import {readFileSync} from 'node:fs';
const read=path=>readFileSync(path,'utf8');
export function buildDashboard(payload){
  const icons={};
  for(const name of ['search','compass','bookmark','columns-3','chevron-down','sliders-horizontal','arrow-down-wide-narrow','x','save','map-pin','coins','briefcase-business','copy','external-link','arrow-right']){
    icons[name]=read('node_modules/lucide-static/icons/'+name+'.svg');
  }
  const licenses=['lucide-static','@fontsource-variable/dm-sans'].map(pkg=>read('node_modules/'+pkg+'/LICENSE')).join('\n');
  const font=readFileSync('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2').toString('base64');
  const css=read('dashboard.css').replace('/*FONT*/',font);
  const script=['filters.js','outreach.js','extras.js'].map(file=>read(file).replace(/^import .*;$/gm,'').replaceAll('export ', '')).join('\n')+'\n'+read('dashboard.js').replace('/*ICONS*/{}',()=>JSON.stringify(icons));
  return read('dashboard.html').replace('/*CSS*/',()=>css).replace('/*SCRIPT*/',()=>script)
    .replace('/*DATA*/',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
    .replace('</html>',()=>'<template id="licenses">'+licenses.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></html>');
}
