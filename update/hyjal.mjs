// Builds the replay of a Hyjal Summit kill from its log (see log.mjs).
export function hyjal(log){const {F,fight,ev,M,code,fid}=log,t0=fight.start_time,end=fight.end_time,has=a=>a.fights&&a.fights.includes('.'+fid+'.');
const frA=F.friendlies.filter(has),fr=new Set(frA.map(a=>a.id)),pets=new Set((F.friendlyPets||[]).map(a=>a.id)),en=(F.enemies||[]).filter(has);
const eng={};for(const e of ev){if(e.type!=='damage')continue;const sf=fr.has(e.sourceID)||pets.has(e.sourceID),tf=fr.has(e.targetID)||pets.has(e.targetID);if(sf&&e.targetIsFriendly===false){const k=e.targetID+'.'+(e.targetInstance||0);(eng[k]=eng[k]||[]).push(e.timestamp)}if(tf&&e.sourceIsFriendly===false){const k=e.sourceID+'.'+(e.sourceInstance||0);(eng[k]=eng[k]||[]).push(e.timestamp)}}
const info={};frA.forEach(a=>info[a.id]={n:a.name,c:a.type,s:(a.icon||'').split('-')[1]||'',f:1});en.forEach(a=>info[a.id]={n:a.name,c:a.type==='Boss'?'Boss':'NPC',f:0});
const pts={};for(const e of ev){if(e.x==null)continue;let id,inst;if(e.resourceActor===2){id=e.targetID;inst=e.targetInstance||0}else{id=e.sourceID;inst=e.sourceInstance||0}if(!info[id])continue;const k=id+'.'+inst;if(!info[id].f&&!eng[k])continue;(pts[k]=pts[k]||[]).push([e.timestamp,e.x,e.y,e.maxHitPoints?Math.round(100*e.hitPoints/e.maxHitPoints):null])}
const dt=250,N=Math.ceil((end-t0)/dt)+1;const deathsRaw=ev.filter(e=>e.type==='death').map(e=>[Math.round((e.timestamp-t0)/dt),e.targetID+'.'+(e.targetInstance||0)]);
const keys=[],A=[],P=[],H=[],V=[],NM=[];const qx=X=>Math.round((X-M.mapMinX)/50),qy=Y=>Math.round((M.mapMaxY-Y)/50);
for(const [k,arr] of Object.entries(pts)){if(arr.length<2)continue;arr.sort((a,b)=>a[0]-b[0]);const id=+k.split('.')[0],I=info[id];
 const first=I.f?arr[0][0]:Math.min(arr[0][0],eng[k][0]);const s0=Math.max(0,Math.floor((first-t0)/dt));const dd=deathsRaw.find(d=>d[1]===k);let s1=I.f?N-1:Math.min(N-1,Math.ceil((Math.max(arr[arr.length-1][0],eng[k][eng[k].length-1])-t0)/dt)+4);if(dd&&!I.f)s1=Math.min(s1,dd[0]);
 const xs=[],hs=[];let j=0,lh=100;for(let s=0;s<N;s++){const t=t0+s*dt;while(j<arr.length-1&&arr[j+1][0]<=t)j++;const a=arr[j],b=arr[Math.min(j+1,arr.length-1)];let x,y;if(t<=arr[0][0]){x=arr[0][1];y=arr[0][2]}else if(b[0]>a[0]&&t<b[0]){const r=(t-a[0])/(b[0]-a[0]);x=a[1]+(b[1]-a[1])*r;y=a[2]+(b[2]-a[2])*r}else{x=a[1];y=a[2]}xs.push(qx(x),qy(y));if(a[3]!=null&&a[0]<=t)lh=a[3];hs.push(Math.round(Math.max(0,Math.min(100,lh))/5))}
 keys.push(k);A.push(I.f?[I.c,I.s]:[I.c,I.n]);P.push(xs);H.push(hs);V.push([s0,s1]);NM.push(I.n)}
const ix=Object.fromEntries(keys.map((k,i)=>[k,i]));
const casts=[],seen={};for(const e of ev){if((e.type==='begincast'||e.type==='cast')&&e.sourceIsFriendly===false&&info[e.sourceID]&&!info[e.sourceID].f&&e.ability&&eng[e.sourceID+'.'+(e.sourceInstance||0)]){if(/^(Melee|Auto Shot|Shoot)$/.test(e.ability.name))continue;const s=Math.round((e.timestamp-t0)/1000),gg=e.ability.guid;if(seen[gg+':'+s]||seen[gg+':'+(s-1)]||seen[gg+':'+(s-2)])continue;seen[gg+':'+s]=1;casts.push([s,info[e.sourceID].n,e.ability.name])}}
const kk=(id,ins)=>id+'.'+(ins||0),tt=ts=>Math.round((ts-t0)/100);const AB={},CS=[],TG=[],MK=[],lastT={},lastM={},mx={};
for(const x of ev){if(x.sourceID==null)continue;const sk=kk(x.sourceID,x.sourceInstance),tk=x.targetID!=null&&x.targetID>=0?kk(x.targetID,x.targetInstance):null;
 if(x.maxHitPoints){const ok=x.resourceActor===2?tk:sk;if(ok)mx[ok]=x.maxHitPoints}
 if(x.type==='cast'&&x.ability&&ix[sk]!=null&&!/^(Melee|Auto Shot|Shoot)$/.test(x.ability.name)){AB[x.ability.guid]=[x.ability.name,x.ability.abilityIcon];CS.push([tt(x.timestamp),ix[sk],tk!=null&&ix[tk]!=null?ix[tk]:-1,x.ability.guid])}
 if((x.type==='cast'||x.type==='damage'||x.type==='heal')&&tk&&tk!==sk&&lastT[sk]!==tk){lastT[sk]=tk;if(ix[sk]!=null&&ix[tk]!=null)TG.push([tt(x.timestamp),ix[sk],ix[tk]])}
 for(const [q,mm] of [[sk,x.sourceMarker],[tk,x.targetMarker]]){if(!q)continue;const m=mm||0;if(lastM[q]!==m&&(m||lastM[q]!==undefined)){lastM[q]=m;if(ix[q]!=null)MK.push([tt(x.timestamp),ix[q],m])}}}
const X=new Set([20007,17152,27499,13494,27775,17528,13168,1337215,1337226]);const isI=x=>X.has(x.ability.guid)||/^(inv_|trade_)/.test(x.ability.abilityIcon);
const open={},BF=[],BAB={};for(const x of ev){if(!/buff/.test(x.type)||/debuff/.test(x.type)||!x.ability||!isI(x)||!x.targetIsFriendly)continue;const g=x.ability.guid;const k=x.targetID+'|'+g,t=tt(x.timestamp);
 if(x.type==='applybuff'){if(open[k]==null)open[k]=t}else if(x.type==='removebuff'){const i=ix[x.targetID+'.0'];if(i!=null){BF.push([open[k]!=null?open[k]:0,t,i,g]);BAB[g]=[x.ability.name,x.ability.abilityIcon.replace('.jpg','')]}delete open[k]}else if(open[k]==null&&(x.type==='refreshbuff'||x.type==='applybuffstack')){open[k]=0}}
for(const k in open){const [tg,g]=k.split('|');const i=ix[tg+'.0'];if(i==null)continue;BF.push([open[k],tt(end),i,+g]);const e2=ev.find(x=>x.ability&&x.ability.guid===+g);BAB[g]=[e2.ability.name,e2.ability.abilityIcon.replace('.jpg','')]}
BF.sort((a,b)=>a[0]-b[0]);
const vw=Math.round((M.mapMaxX-M.mapMinX)/50),vh=Math.round((M.mapMaxY-M.mapMinY)/50);
return {b:fight.boss,r:code,f:fid,dur:Math.round((end-t0)/100)/10,dt,map:'replay/maps/'+M.mapID+'.png',box:[0,0,vw,vh],vw,vh,a:A,p:P,hp:H,v:V,d:deathsRaw.map(d=>[d[0],ix[d[1]]??-1]).filter(d=>d[1]>=0),c:casts,n:NM,mh:keys.map(k=>mx[k]||0),cs:CS,tg:TG,mk:MK,ab:AB,bab:BAB,bf:BF,...XT({F,f:fight,ev})};
}

function XT({F,f,ev}){const has=a=>a.fights&&a.fights.includes('.'+f.id+'.');const pl=new Set(F.friendlies.filter(a=>has(a)&&a.type!=='Pet').map(a=>a.id));const fr=new Set(F.friendlies.map(a=>a.id).concat((F.friendlyPets||[]).map(a=>a.id)));const en={};(F.enemies||[]).forEach(a=>en[a.id]=a);(F.enemyPets||[]).forEach(a=>en[a.id]=a);
const D={};let tot=0;for(const e of ev){if(e.type!=='damage'||!pl.has(e.targetID)||e.sourceIsFriendly!==false||fr.has(e.sourceID)||!e.ability||!en[e.sourceID]||/^(Goblin Sapper Charge|Shadow Word: Death|Hellfire|Hellfire Effect|Dark Rune|Demonic Rune|Dense Dynamite)$/.test(e.ability.name))continue;const v=(e.amount||0)+(e.absorbed||0);if(!v)continue;const g=e.ability.name;const r=D[g]=D[g]||{n:g,ic:e.ability.abilityIcon.replace('.jpg',''),t:0,sc:e.ability.type,boss:0,add:0,an:{}};r.t+=v;tot+=v;const s=en[e.sourceID];if(s&&(s.type==='Boss'||f.name.includes(s.name.split(' ')[0])))r.boss+=v;else{r.add+=v;const nm=s?s.name:'?';r.an[nm]=(r.an[nm]||0)+v}}
const dtk=Object.values(D).sort((a,b)=>b.t-a.t).map(r=>{const isAdd=r.add>r.boss;const an=isAdd?Object.entries(r.an).sort((a,b)=>b[1]-a[1])[0][0]:'';return [r.n,r.ic,r.t,Math.round(r.t/tot*10000)/100,r.sc,an]});
const CN=/sapper|dynamite|grenade|bomb|rocket|healthstone|\brune\b|potion|elixir|flask|scroll|juju|bandage|first aid|restore mana|healing potion|nightmare seed|whipper root/i,CI=/^inv_(potion|misc_rune|stone_0|misc_bomb|misc_food|drink|scroll|misc_bandage|misc_herb)/;
const C={};for(const e of ev){if(e.type!=='cast'||!pl.has(e.sourceID)||!e.ability)continue;const a=e.ability;if(!(CN.test(a.name)||CI.test(a.abilityIcon)))continue;const r=C[a.name]=C[a.name]||{n:a.name,ic:a.abilityIcon.replace('.jpg',''),c:0,p:0,u:new Set()};r.c++;r.u.add(e.sourceID)}
const P={};for(const e of ev){if(e.type!=='combatantinfo'||!e.auras)continue;for(const au of e.auras){const ic=(au.icon||'');if(/protection/i.test(au.name||'')&&/^inv_/.test(ic)){const r=P[au.name]=P[au.name]||{n:au.name,ic:ic.replace('.jpg',''),c:0,p:1,u:new Set()};r.c++;r.u.add(e.sourceID)}}}
const cons=[...Object.values(P),...Object.values(C).sort((a,b)=>b.c-a.c)].map(r=>[r.n,r.ic,r.c,r.p,r.u.size]);cons.forEach(q=>{if(q[1]==='temp')q[1]=q[0]==='Restore Mana'?'inv_potion_76':'inv_potion_54'});dtk.forEach(q=>{if(q[5]===q[0]||q[5]==='?')q[5]=''});return {dtk,cons}}


// Icons of the replay: the page's own small pictures where it has them, otherwise the icon sheet, otherwise the icon by name.
const FIX={1337215:['Reckless Swings','ability_warrior_bloodfrenzy'],1337225:['Death Wish','spell_shadow_deathpact'],1337226:['Arcane Blast','spell_arcane_blast']};
const bare=x=>typeof x==='string'?x.replace(/\.jpg$/,'').replace(/^temp$/,'inv_potion_54'):x;
export function dress(n,{has,spr}){
  for(const L of [n.ab,n.bab])for(const g in FIX)if(L[g])L[g]=FIX[g].slice();
  for(const a of Object.values(n.ab))a[1]=spr(bare(a[1]));
  for(const [L,d] of [[Object.values(n.bab),'bf'],[n.dtk,'dt'],[n.cons,'cn']])for(const a of L){a[1]=bare(a[1]);if(!has(d,a[1]))a[1]=spr(a[1])}
  n.dtk=n.dtk.filter(d=>d[3]>=.5).slice(0,11);return n}
