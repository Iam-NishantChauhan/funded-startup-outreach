export function canonical(s) {
  const word = s.toLowerCase().trim().replace(/[ .-]/g, '');
  return new Map([
    ['reactjs','react'], ['nextjs','next'], ['nodejs','node'], ['expressjs','express'],
    ['js','javascript'], ['ts','typescript'], ['dotnet','net'], ['mongo','mongodb'],
    ['bangalore','bengaluru'], ['gurgaon','gurugram'], ['newdelhi','delhi']
  ]).get(word) || word;
}

export function tokens(value) {
  return value.split(',').map(v => v.trim()).filter(Boolean);
}

export function assess(row, profile) {
  const missing = [], conflicts = [], matches = [];
  const skills = tokens(profile.skills);
  const locations = tokens(profile.locations);
  const years = profile.years;
  if (skills.length) {
    if (!row.skills?.length) missing.push('skills');
    else {
      const wanted = new Set(skills.map(canonical));
      matches.push(...row.skills.filter(s => wanted.has(canonical(s))));
      if (!matches.length) conflicts.push('skills');
    }
  }
  if (locations.length) {
    if (!row.locations?.length) missing.push('location');
    else if (!locations.some(x => row.locations.map(canonical).includes(canonical(x)))) conflicts.push('location');
  }
  if (years !== '' && row.track === 'jobs') {
    if (row.minYears == null && row.maxYears == null) missing.push('experience');
    else if (Number(years) < (row.minYears ?? 0) || Number(years) > (row.maxYears ?? Infinity)) conflicts.push('experience');
  }
  return { matches, missing, conflicts };
}

// Evaluate one role at a time so requirements from separate roles never combine.
export function startupFit(row,p){
  const options=(row.roles.length?row.roles:[{}]).map(role=>{
    const info={...role,track:'jobs',locations:role.locations?.length?role.locations:row.locations};
    const fit=assess(info,p);
    const web=/front.?end|back.?end|full.?stack|web developer/i.test(role.title||'') &&
      tokens(p.skills).some(s=>['react','node','next','javascript','typescript','express','net'].includes(canonical(s)));
    const exact=fit.matches.length>0 && !fit.conflicts.length;
    const possible=web && !fit.conflicts.length && !role.skills?.length;
    const score=(exact?80:possible?55:0)+Math.min(fit.matches.length,5)*3
      +(row.contact?26:0)+(row.people.length?9:0)+(role.title?4:0)-fit.conflicts.length*12-fit.missing.length;
    return {...fit,score,exact,possible,role:role.title?role:null};
  });
  return options.sort((a,b)=>b.score-a.score)[0];
}

export function startupDraft(row,profile={}){
  const fit=startupFit(row,{skills:'',years:'',locations:'',...profile});
  const name=profile.sender||'[Your name]';
  const skills=tokens(profile.skills||'');
  const chosen=[...new Map([...fit.matches,...skills].map(s=>[canonical(s),s])).values()].slice(0,3);
  const opening=row.hook || (row.reported ?
    'I saw the news about '+row.company+'’s '+(row.stage?row.stage.toLowerCase()+' ':'')+'funding round. I’m curious about what your engineering team plans to build next.' :
    'I came across '+row.company+' through YC. '+(row.summary?'Your work caught my attention — '+row.summary.replace(/[.]+$/,'')+'.':'I’m interested in joining an early engineering team.'));
  const background=Number(profile.years)>0?'I have '+profile.years+(Number(profile.years)===1?' year':' years')+' of development experience':'I’m a developer';
  const stack=chosen.length?' and work with '+new Intl.ListFormat('en').format(chosen):'';
  const ask=fit.role && (fit.exact||fit.possible)?
    'I’m interested in the '+fit.role.title+' role. Would you be open to a short conversation about joining the team full-time?':
    'Are you considering a full-time developer for your team? I’d be glad to walk you through a relevant project.';
  return ['Full-time developer interest at '+row.company,'','Hi '+row.greeting+',','',opening,'',
    background+stack+'. '+(profile.project||'[Add a relevant project and its outcome]'),
    profile.portfolio||'[Portfolio URL]','',ask,'','Thanks,',name].join('\n');
}
