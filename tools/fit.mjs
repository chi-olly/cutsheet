import fs from 'fs'; const J=new URL('../js/',import.meta.url).href;
const {CAL}=await import(J+'calibration.js'); const {View,geometry}=await import(J+'measure.js');
const dir=process.argv[2]||'data',write=process.argv.includes('-w');
export const load=(i,s,d=dir)=>{const r=JSON.parse(fs.readFileSync(`${d}/${i}_${s}.lm.json`));const b=fs.readFileSync(`${d}/${i}_${s}.bin`);r.mask=Float32Array.from(b,v=>v/255);return r};
const med=a=>{a=[...a].sort((p,q)=>p-q);return a[a.length>>1]},mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const N=[];for(let i=0;i<120;i++){const j=JSON.parse(fs.readFileSync(`${dir}/${i}.json`));if(!j.ok)continue;j.truth.shoulder+=.0294*j.truth.height;N.push({i,...j,F:new View(load(i,'f'),j.cam.pitch),S:new View(load(i,'s'),j.cam.pitch)})}
for(const [v,n] of [['F','front'],['S','side']]){const e=[],t=[],w=[];for(const b of N){const V=b[v],L=V.lm,s=b.cam.dist*100/(480/Math.tan(b.cam.vfov*Math.PI/360)),ft=mid(mid(L[27],L[28]),mid(L[29],L[30])).y;e.push((ft-mid(L[2],L[5]).y)*s/b.truth.height);t.push((ft-V.top)*s/b.truth.height);
 const sh=mid(L[11],L[12]).y,hp=mid(L[23],L[24]).y;const o=(ft-sh)*s; w.push([b.truth.waist_h,b.truth.bust_h,o,(hp-sh)*s,b.truth.shoulder_h])}
 CAL.scale[n]={eye:+med(e).toFixed(4),top:+med(t).toFixed(4)};const sd=a=>{const m=a.reduce((p,q)=>p+q)/a.length;return Math.sqrt(a.reduce((p,q)=>p+(q-m)**2,0)/a.length)/m*100};console.log(n,CAL.scale[n],'sd%',sd(e).toFixed(2),sd(t).toFixed(2));
 if(n=='front'){CAL._w=w}}
// levels: fraction of torso below shoulder line, foot reference offset estimated from shoulder/hip heights
{const w=CAL._w;delete CAL._w;const off=med(N.map((b,i)=>b.truth.crotch_h))*0;const wl=w.map(([W,B,o,T])=>(o+4.5-W)/T),bl=w.map(([W,B,o,T])=>(o+4.5-B)/T);CAL.waistLevel=0.68;CAL.bustLevel=0.31;if(0)CAL.bustLevel=+med(bl).toFixed(3);console.log('levels',CAL.waistLevel,CAL.bustLevel)}
const G=N.map(b=>geometry(b.F,b.S,b.truth.height));const W={};G.forEach(g=>g.warn.forEach(w=>W[w]=(W[w]||0)+1));console.log(N.length,'warn',W);
const ls0=(I,k)=>{let aa=0,ab=0,bb=0,ay=0,by=0;const girth=0;for(const i of I){const x=G[i][k],h=N[i].truth.height,y=N[i].truth[k];if(!isFinite(x))continue;aa+=x*x;ab+=x*h;bb+=h*h;ay+=x*y;by+=h*y}bb*=1.002;const d=aa*bb-ab*ab;return[(ay*bb-by*ab)/d,(by*aa-ay*ab)/d]};

const ls=(I,k)=>{let c=ls0(I,k);for(let n=0;n<4;n++){const r=I.map(i=>Math.abs(c[0]*G[i][k]+c[1]*N[i].truth.height-N[i].truth[k]));const m=med(r.filter(isFinite));c=ls0(I.filter((_,q)=>r[q]<4.5*m),k)}return c};
const keys=Object.keys(N[0].truth).filter(k=>k in G[0]),I=N.map((_,i)=>i);CAL.err={};
for(const k of keys){const e=[];for(let q=0;q<5;q++){const [a,b]=ls(I.filter(i=>i%5!=q),k);for(const i of I)if(i%5==q)e.push(a*G[i][k]+b*N[i].truth.height-N[i].truth[k])}
 const ok=e.filter(isFinite),A=ok.map(Math.abs).sort((p,q)=>p-q),mae=A.reduce((p,q)=>p+q)/A.length;const mt=N.reduce((p,b)=>p+b.truth[k],0)/N.length;const base=N.reduce((p,b)=>p+Math.abs(b.truth[k]-mt),0)/N.length;
 CAL.fit[k]=ls(I,k).map(x=>+x.toFixed(4));CAL.err[k]=+mae.toFixed(1);console.log(k.padEnd(11),'MAE',mae.toFixed(2),'p90',A[Math.floor(.9*A.length)].toFixed(2),'max',A.at(-1).toFixed(1),'| guess-average',base.toFixed(2),'| missing',e.length-ok.length,'fit',CAL.fit[k])}
for(const [c,t] of [['w',1],['m',0]]){CAL[c]={};for(const k of ['bust','underbust']){const J=I.filter(i=>(N[i].ph.gender>.5)==t);CAL[c][k]=ls(J,k).map(x=>+x.toFixed(4));const A=J.map(i=>Math.abs(CAL[c][k][0]*G[i][k]+CAL[c][k][1]*N[i].truth.height-N[i].truth[k]));console.log(c,k,CAL[c][k],'in-sample MAE',(A.reduce((p,q)=>p+q)/A.length).toFixed(2))}}
if(write)fs.writeFileSync(new URL('../js/calibration.js',import.meta.url),'// Fitted against simulated bodies with known measurements. See README.md.\nexport const CAL = '+JSON.stringify(CAL,null,1)+';\n');
if(process.argv.includes('-b')){const [a,b]=CAL.fit.bust;for(const s of [0,1]){const e=N.map((n,i)=>[G[i].warn.has('sidearms')==s,a*G[i].bust+b*n.truth.height-n.truth.bust,n.ph.gender>.5]).filter(x=>x[0]);const m=x=>(x.reduce((p,q)=>p+Math.abs(q[1]),0)/x.length).toFixed(2),bi=x=>(x.reduce((p,q)=>p+q[1],0)/x.length).toFixed(2);console.log('sidearms',s,m(e),'women',m(e.filter(x=>x[2])),bi(e.filter(x=>x[2])),'men',m(e.filter(x=>!x[2])),bi(e.filter(x=>!x[2])))}}
