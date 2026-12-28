import fs from 'fs';import {measure} from '../js/measure.js';
const [dir,a,b]=process.argv.slice(2);const load=(i,s)=>{const r=JSON.parse(fs.readFileSync(`${dir}/${i}_${s}.lm.json`));r.mask=Float32Array.from(fs.readFileSync(`${dir}/${i}_${s}.bin`),v=>v/255);return r};
const E={},C={},W={};let n=0,ms=0;for(let i=+a;i<+b;i++){const j=JSON.parse(fs.readFileSync(`${dir}/${i}.json`));if(!j.ok)continue;n++;const t=j.truth;t.shoulder+=.0294*t.height;const _=0,t0=performance.now();
const {values:v,warn}=measure(load(i,'f'),load(i,'s'),t.height,j.ph.gender>.5?'w':'m',j.cam.pitch);ms+=performance.now()-t0;warn.forEach(w=>W[w]=(W[w]||0)+1);
const T={...t,bustpoint:t.shoulder_h-t.bust_h,shoulderwaist:t.shoulder_h-t.waist_h,shoulderhip:t.shoulder_h-t.hip_h,shoulderknee:t.shoulder_h-t.knee_h,full:t.shoulder_h,outseam:t.waist_h,inseam:t.crotch_h,rise:t.waist_h-t.crotch_h,waistknee:t.waist_h-t.knee_h};
for(const k in v){if(v[k]==null){C[k]=(C[k]||0)+1;continue}(E[k]??=[]).push(v[k]-T[k])}}
console.log('bodies',n,'warnings',W,'null',C,'ms',(ms/n).toFixed(0));const out={};for(const k in E){const A=E[k].map(Math.abs).sort((p,q)=>p-q),m=A.reduce((p,q)=>p+q)/A.length;out[k]=+m.toFixed(1);console.log(k.padEnd(14),'avg',m.toFixed(1),'9 in 10 within',A[Math.floor(.9*A.length)].toFixed(1),'worst',A.at(-1).toFixed(1),'bias',(E[k].reduce((p,q)=>p+q)/A.length).toFixed(1))}
fs.writeFileSync(dir+'/err.json',JSON.stringify(out));
