// Builds the replay of a Barrow Deeps kill from its log. `j` is the log as log.mjs hands it over, one line per event.
// `has(kind, icon)` says whether the page has its own picture of an icon, `spr(icon)` gives its place on the icon sheets, or its name.
// centre of the room picture in log units (after rotation), checked against walls, statues and spawn points
const C={ravus:{img:'06.ravusdarlissa-ort-v80',v:80,rot:(x,y)=>[y,x],c:[57550,12040],spec:{3:'Feral',4:'Fury',8:'Holy'},nf:1},
dellynar:{img:'07.dellynar-ort-v105',v:105,rot:(x,y)=>[y,x],c:[98270,10009],spec:{2:'Enhancement',7:'Feral'},nf:1},
sonya:{img:'08.sonya-ort-v73',v:73,rot:(x,y)=>[-x,y],c:[-44723,104221],spec:{1:'Restoration',602:'Shadow',603:'Retribution',611:'Feral'}},
umbrinoth:{img:'09.umbrinoth-ort-v120',v:120,rot:(x,y)=>[x,-y],c:[44595,-133708],spec:{13:'Restoration',9:'Guardian',7:'Survival',6:'Restoration'},nf:1}};
const SKIPC=/^Melee$|^Mark of (Chaos|Doom)$|^Arcane Vulnerability$|\[DNT\]|Astral Presence|^Stun$|Fiery Remains|Shadow Pool|Fire Shield|Shadow Sphere|Fel Blast|Wicked Discharge|Hellfire|Might of the Legion/;
const NPCC=/Mark of the Raven|Assimilate|Fel Infusion|Arcane Cascade/;
const PROC=/^(Holy Strength|Destiny|Crusader's Wrath|Haste|The Furious Storm|Mighty Rage|Chicken Fury|Fury of Forgewright)$/,NOPROC=/^(Seal of Fury|Execute|Swiftmend|Reckless Swings|Death Wish|Maul|Swipe)$/;
const CONS=/Sapper Charge|Dynamite|Grenade|Dark Rune|Demonic Rune|Potion|Mighty Rage$|Restore Mana|Restore Energy|Healthstone|Replenish Mana|^Resistance$|Crystal Charge|Stoneshield|Elixir|Major Magic/;
const CN={'Restore Mana':'Mana Potion','Restore Energy':'Thistle Tea','Replenish Mana':'Mana Gem','Resistance':'Magic Resistance Potion','Mighty Rage':'Mighty Rage Potion'};
export function barrow(b,j,{has,spr}){const o={...C[b],spec:j.spec||C[b].spec};const ic=g=>(j.ab[g]?.[1]||'').replace(/\.jpg$/,'').replace(/^temp$/,/Mana/.test(nm(g))?"inv_potion_76":/Energy/.test(nm(g))?"inv_drink_milk_05":"inv_potion_54");const nm=g=>j.ab[g]?.[0]||'';
 const dur=Math.round(j.len*10)/10,dt=b==='umbrinoth'?500:250,F=Math.floor(j.len*1000/dt)+1;const hx=o.v*2448/1371;// picture in yards
 const L=j.L.map(l=>l.split('|')).filter(f=>f[1]!=='CI'&&f[1]!=='encounterstart');
 const fr=new Map(j.fr.map(p=>[p[0],p])),en=new Map(j.en.map(e=>[e[0],e]));for(const k in o.add||{})en.set(+k,[+k,o.add[k][0],'NPC',o.add[k][1]]);
 const A=[],key=new Map();const get=(id,ins)=>{id=+id;if(!id)return -1;if(fr.has(id)){if(!key.has(id)){const p=fr.get(id);key.set(id,A.length);A.push({id,a:[p[2],(p[3]||'').split('-')[1]||o.spec[id]||''],n:p[1],S:[],H:[],t0:1e9,t1:0})}return key.get(id)}
  if(en.has(id)){const k=id+'#'+(ins||1);if(!key.has(k)){const e=en.get(id);key.set(k,A.length);A.push({id,ins:+ins||1,host:1,a:[e[2]==='Boss'?'Boss':'NPC',e[1]],n:e[1],S:[],H:[],t0:1e9,t1:0})}return key.get(k)}return -1};
 for(const p of j.fr)get(p[0]);for(const e of j.en)if(e[2]==='Boss')get(e[0],1);
 const D=[],cs=[],tg=[],lt={},mk=[],lm={},cc=[],bfO={},bf=[],bab={},ab={},cons={},dt0={};const uses=new Map();
 const seenBegin={};
 for(const f of L){const t=+f[0],s=get(f[2],f[3]),g=get(f[4],f[5]),sp=f[6],ty=f[1];
  for(const q of [s,g])if(q>=0){if(A[q].t0>t)A[q].t0=t;if(ty!=='removebuff'&&ty!=='removedebuff'&&ty!=='refreshdebuff')A[q].t1=Math.max(A[q].t1,t)}
  if(f[13]){const q=f[13]==='2'?g:s;if(q>=0){if(+f[11]&&!(b==='sonya'&&+f[12]>111000))A[q].S.push([t,+f[11],+f[12]]);if(+f[15])A[q].H.push([t,+f[14],+f[15]])}}
  for(const [q,m] of [[s,f[17]],[g,f[18]]])if(q>=0&&(ty==='cast'||ty==='damage')&&m!==undefined&&m!==''){if((lm[q]||0)!==+m){lm[q]=+m;mk.push([Math.round(t/100),q,+m])}}
  if(ty==='death'&&g>=0&&!(fr.has(+f[4])&&L.some(q=>q[2]===f[4]&&/^(cast|begincast)$/.test(q[1])&&+q[0]>t+200&&+q[0]<t+4000)))/* Feign Death is logged as a death */D.push([Math.round(t/dt),g]);if(ty==='resurrect'&&g>=0){const k=D.findIndex(x=>x[1]===g);if(k>=0)D.splice(k,1)}
  const auto=/^(1|-32|75|5019)$/.test(sp)||/^(Shoot|Melee|Auto Shot)$/.test(nm(sp));
  if(ty==='cast'&&s>=0&&!auto&&!/\[DNT\]|Astral Presence|^Stun$/.test(nm(sp))){cs.push([Math.round(t/100),s,g===s?-1:g,+sp]);ab[sp]=1}
  if(s>=0&&g>=0&&s!==g){const ok=A[s].host?(ty==='damage'&&auto)||(ty==='begincast'):(ty==='cast'||ty==='damage'||ty==='heal');if(ok&&lt[s]!==g){lt[s]=g;tg.push([Math.round(t/100),s,g])}}
  if(s>=0&&A[s].host&&(ty==='cast'||ty==='begincast'||(ty==='applybuff'&&nm(sp)==='Arcane Cascade'))&&!SKIPC.test(nm(sp))&&(A[s].a[0]==='Boss'||NPCC.test(nm(sp)))){const k=A[s].a[1]+nm(sp);const w=ty==='cast'?6.5:1;if(!/^(1310753|1292832)$/.test(sp)&&!(seenBegin[k]!=null&&t/1000-seenBegin[k]<(nm(sp)==='Inexorable Advance'?12:w)))cc.push([+(t/1000).toFixed(1),A[s].a[1],nm(sp)]);if(ty!=='cast'||seenBegin[k]==null||t/1000-seenBegin[k]>=w)seenBegin[k]=t/1000}
  if(g>=0&&!A[g].host&&(ty==='applybuff'||ty==='removebuff')){const n=nm(sp),i=ic(sp);if((/^(inv_|trade_)/.test(i)||PROC.test(n))&&!NOPROC.test(n)&&!/inv_misc_monsterclaw|inv_sword_48/.test(i)){const k=g+':'+sp;if(ty==='applybuff'){if(bfO[k]==null)bfO[k]=t}else{bf.push([Math.round((bfO[k]??0)/100),Math.round(t/100),g,+sp]);if(bfO[k]==null&&CONS.test(n))use(n,i,g);delete bfO[k]}bab[sp]=1}}
  if(ty==='cast'&&s>=0&&!A[s].host&&CONS.test(nm(sp)))use(nm(sp),ic(sp),s);
  if(ty==='damage'&&g>=0&&!A[g].host&&!(s>=0&&!A[s].host)){const v=+f[7]||0;if(v){const add=s>=0&&A[s].a[0]==='NPC'?A[s].a[1]:'';const src=s>=0||+f[2]===-1?add:'';const n=nm(sp);if(n==='Shadow Word: Death')continue;const k=n+'|'+add;const d=dt0[k]??=[n,ic(sp),0,0,j.ab[sp]?.[2]||1,add];d[2]+=v}}
 }
 function use(n,i,g){n=CN[n]||n;const c=cons[n]??={n,i,c:0,u:new Set};c.c++;c.u.add(g)}
 for(const k in bfO){const [g,sp]=k.split(':');bf.push([Math.round(bfO[k]/100),Math.round(j.len*10),+g,+sp])}
 // images of the caster: during Arcane Cascade they stand on the players they hit
 if(b==='dellynar')for(const f of L)if(f[1]==='damage'&&f[6]==='1295641'&&f[11]){const q=get(f[2],f[3]);A[q].S.push([+f[0]-2000,+f[11],+f[12]])}
 // Sonya's barrage and blinks are teleports: handled by the jump rule below
 const keep=A.map((a,i)=>i).filter(i=>A[i].S.length);const ix=new Map(keep.map((k,i)=>[k,i]));const m=i=>i<0?-1:ix.has(i)?ix.get(i):-1;
 let x0=0,y0=0,x1=hx,y1=o.v;const pos=keep.map(i=>{const S=A[i].S.sort((p,q)=>p[0]-q[0]).map(([t,x,y])=>{const [X,Y]=o.rot(x,y);return [t,(X-o.c[0])/100+hx/2,(Y-o.c[1])/100+o.v/2]});const out=[];let k=0;for(let n=0;n<F;n++){const t=n*dt;while(k<S.length-1&&S[k+1][0]<=t)k++;const p=S[k],q=S[k+1];if(t<=p[0]||!q){out.push([p[1],p[2]]);continue}const d=Math.hypot(q[1]-p[1],q[2]-p[2]),g=(q[0]-p[0])/1000;
   if(d/Math.max(g,.05)>22&&d>6){out.push(t>q[0]-dt/2?[q[1],q[2]]:[p[1],p[2]]);continue}// blink, charge, teleport
   const need=Math.min(g,Math.max(d/7.2,.25)),st=g>1.5?q[0]-need*1000:p[0];const u=t<=st?0:(t-st)/(q[0]-st);out.push([p[1]+(q[1]-p[1])*u,p[2]+(q[2]-p[2])*u])}
  return out});
 const all=pos.flat();for(const [x,y] of all){x0=Math.min(x0,x-3);y0=Math.min(y0,y-3);x1=Math.max(x1,x+3);y1=Math.max(y1,y+3)}
 const U=v=>Math.round(v*20)/10;// half yards, one decimal
 const DEC=b==='umbrinoth'?0:1,R=v=>DEC?U(v):Math.round(v*2);
 const p=pos.map(a=>a.flatMap(([x,y])=>[R(x-x0),R(y-y0)]));
 const hp=keep.map(i=>{const H=A[i].H.sort((p,q)=>p[0]-q[0]);let k=0;const o=[];for(let n=0;n<F;n++){const t=n*dt;while(k<H.length-1&&H[k+1][0]<=t)k++;o.push(H.length?H[k][1]>0?Math.max(1,Math.round(20*H[k][1]/H[k][2])):0:20)}return o});
 const mh=keep.map(i=>A[i].H.length?Math.max(...A[i].H.map(h=>h[2])):0);
 const dead=new Map();D.forEach(([s,g])=>dead.set(g,s));
 const v=keep.map(i=>{if(!A[i].host||A[i].a[0]==='Boss')return [0,F-1];const s0=Math.floor(Math.min(A[i].t0,A[i].S[0][0])/dt),e=dead.has(i)?Math.min(F-1,dead.get(i)+4):/Infernal|Effigy|Image/.test(A[i].a[1])?F-1:Math.min(F-1,Math.ceil(A[i].t1/dt)+4);return [Math.max(0,s0),e]});
 const casts=cs.filter(c=>m(c[1])>=0).map(([t,s,g,sp])=>[t,m(s),m(g),sp]);const abO={};for(const c of casts)if(!abO[c[3]])abO[c[3]]=[nm(c[3]),spr(ic(c[3]))];
 const melee={};for(const f of L)if(f[1]==='damage'&&/^(1|-32)$/.test(f[6])){const s=get(f[2],f[3]),g=get(f[4],f[5]);if(s>=0&&A[s].a[0]==='Boss'&&g>=0&&!A[g].host)melee[g]=(melee[g]||0)+1}
 const tk=Object.entries(melee).filter(x=>x[1]>=5).sort((x,y)=>y[1]-x[1]).map(x=>m(+x[0]));
 const tot=Object.values(dt0).reduce((s,d)=>s+d[2],0);const dtk=Object.values(dt0).sort((x,y)=>y[2]-x[2]).map(d=>{d[3]=+(100*d[2]/tot).toFixed(2);return d}).filter(d=>d[3]>=1).slice(0,11);
 for(const d of dtk)if(!has('dt',d[1]))d[1]=spr(d[1]);
 const cn=Object.values(cons).sort((x,y)=>y.c-x.c||x.n.localeCompare(y.n)).map(c=>[c.n,has('cn',c.i)?c.i:spr(c.i),c.c,0,c.u.size]);
 const babO={};for(const g in bab)babO[g]=[nm(g),has('bf',ic(g))?ic(g):spr(ic(g))];
 const out={b,...(b==='ravus'?{sh:'Ravus and Darlissa'}:{}),r:j.c,f:j.fid,dur,dt,map:'',box:[+x0.toFixed(1),+y0.toFixed(1),+x1.toFixed(1),+y1.toFixed(1)],vw:Math.ceil((x1-x0)*2),vh:Math.ceil((y1-y0)*2),a:keep.map(i=>A[i].a),p,hp,v,d:[...dead].map(([g,s])=>[s,m(g)]).filter(x=>x[1]>=0).sort((x,y)=>x[0]-y[0]),c:cc,n:keep.map(i=>A[i].n),mh,tk,cs:casts,tg:tg.map(([t,s,g])=>[t,m(s),m(g)]).filter(x=>x[1]>=0&&x[2]>=0),mk:mk.map(([t,i,k])=>[t,m(i),k]).filter(x=>x[1]>=0),ab:abO,room:['rp/map/'+o.img+'.jpg',+(-x0*2).toFixed(2),+(-y0*2).toFixed(2),+(hx*2).toFixed(2),+(o.v*2).toFixed(2)],bab:babO,bf:bf.map(([a,b,g,s])=>[a,b,m(g),s]).sort((x,y)=>x[0]-y[0]),dtk,cons:cn};
 if(o.nf)out.nf=1;
 return out;
}
// The big cooldowns of a kill, in three groups: [icon, name, [[second, picture, spec], ...]]
const BIG = [['Defensive', ['Shield Wall', 'Last Stand', "Templar's Bulwark", 'Divine Shield', 'Lay on Hands', 'Barkskin', 'Frenzied Regeneration', 'Evasion', 'Ice Block']], ['Healer', ['Mana Tide Totem', 'Innervate', "Nature's Swiftness", 'Divine Favor', 'Inner Focus', 'Power Infusion']], ['Long DPS', ['Death Wish', 'Recklessness', 'Rapid Fire', 'Arcane Power', 'Presence of Mind', 'Rage of the Farseer', 'Combustion', 'Bestial Wrath']]];
const name = r => String(r?.[0] || '').replace(/ \(Rank \d+\)$/, '');
export const cooldowns = r => BIG.map(([h, l]) => [h, l.flatMap(n => {
  const c = r.cs.filter(x => name(r.ab[x[3]]) === n && !/^(Boss|NPC)$/.test(r.a[x[1]][0]) && (n !== 'Inner Focus' || /^(Holy|Discipline)$/.test(r.a[x[1]][1]))); if (!c.length) return [];
  return [[r.ab[c[0][3]][1], n, c.map(x => { const [k, s] = r.a[x[1]]; return [Math.floor(x[0] / 10), s ? k + '-' + s.replace(' ', '') : k, (s ? s + ' ' : '') + k]; })]];
})]);
