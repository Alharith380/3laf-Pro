const fs=require('fs');
const backendRaw = fs.readFileSync('backend/contracts/openapi.yaml','utf8');
const o=JSON.parse(backendRaw);
const backend=[];
for(const [p,methods] of Object.entries(o.paths)){ for(const m of Object.keys(methods)){ if(['get','post','patch','put','delete'].includes(m)) backend.push(m.toUpperCase()+' '+p); } }
const norm = (s)=>{
  let [m,...rest]=s.split(' ');
  let p=rest.join(' ');
  p=p.replace(/\?.*$/,'');
  p=p.replace(/\$\{[^}]*$/,''); // truncated template
  p=p.replace(/\$\{[^}]+\}/g,':p');
  p=p.replace(/:[A-Za-z0-9_]+/g,':p');
  p=p.replace(/\/+/g,'/');
  if(p.length>1) p=p.replace(/\/$/,'');
  return m.toUpperCase()+' '+p;
};
const bset=new Map(); backend.forEach(r=>bset.set(norm(r),r));

// parse web
const webTxt=fs.readFileSync('_tmp_web_out.txt','utf8');
