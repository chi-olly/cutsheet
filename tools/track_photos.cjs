const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const A=path.join(__dirname,'..'),L=process.cwd();const [a,b,dir='data']=process.argv.slice(2);
const types={'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.html':'text/html','.png':'image/png','.css':'text/css'};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];if(u=='/x')return r.end('<!doctype html>');const f=u.startsWith('/lab/')?L+u.slice(4):A+u;fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;return r.end()}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(d)})}).listen(0);
(async()=>{const br=await chromium.launch(),p=await br.newPage();p.on('pageerror',e=>console.log('ERR',e.message));const o='http://localhost:'+srv.address().port;await p.goto(o+'/x');
await p.evaluate(async()=>{window.T=await import('/js/tracker.js');await T.loadTracker('IMAGE')});
for(let i=+a;i<+b;i++)for(const s of 'fs'){const r=await p.evaluate(async([u])=>{const im=new Image();im.src=u;await im.decode();const r=await T.trackImage(im,im.naturalWidth,im.naturalHeight);if(!r)return null;const m=new Uint8Array(r.mask.length);for(let i=0;i<m.length;i++)m[i]=Math.round(r.mask[i]*255);let t='';for(let i=0;i<m.length;i+=8192)t+=String.fromCharCode(...m.subarray(i,i+8192));return{w:r.w,h:r.h,lm:r.lm,mw:r.mw,mh:r.mh,m:btoa(t)}},[`/lab/${dir}/${i}_${s}.png`]);
if(!r){console.log('none',i,s);continue}fs.writeFileSync(`${L}/${dir}/${i}_${s}.bin`,Buffer.from(r.m,'base64'));delete r.m;fs.writeFileSync(`${L}/${dir}/${i}_${s}.lm.json`,JSON.stringify(r));if(i==+a)console.log(i,s,r.mw,r.mh)}
await br.close();srv.close()})();
