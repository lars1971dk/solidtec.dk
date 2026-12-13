import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregate,parseView,validSlug,URLS} from '../lib/core.js';
import {createHandler as viewHandler} from '../api/view.js';
import {createHandler as contactHandler} from '../api/contact.js';
const now=new Date('2026-10-13T12:00:00Z');
test('parseView reads page slug; legacy and invalid slugs map to the language front page',()=>{
 assert.equal(parseView('views/2026-10-13/solidtec/da/DK/desktop/plc-programmering/a.json').slug,'plc-programmering');
 assert.equal(parseView('views/2026-10-13/solidtec/da/DK/desktop/a.json').slug,'home-da');
 assert.equal(parseView('views/2026-10-13/solidtec/en/DK/desktop/a.json').slug,'home-en');
 assert.equal(parseView('views/2026-10-13/solidtec/en/DK/desktop/plc-programmering/a.json').slug,'home-en');
 assert.equal(parseView('views/2026-10-13/solidtec/da/DK/desktop/unknown-page/a.json').slug,'home-da');
 assert.equal(parseView('views/2026-10-13/solidtec/da/old.json').slug,'home-da');
});
test('aggregate: per-page views, totals unchanged, enquiries counted per day with previous period',()=>{
 const paths=['views/2026-10-13/solidtec/da/DK/desktop/plc-programmering/a.json','views/2026-10-13/solidtec/da/DK/desktop/plc-programmering/b.json','views/2026-10-12/solidtec/en/DK/mobile/en-beckhoff-twincat/c.json','views/2026-10-12/solidtec/da/DK/mobile/d.json'];
 const contacts=['contacts/2026-10-13/x.json','contacts/2026-10-13/y.json','contacts/2026-10-08/z.json','contacts/2026-10-01/old.json','contacts/2026-10-20/future.json','contacts/bad/path.json'];
 const s=aggregate(paths,7,now,contacts).sites[0];
 assert.equal(s.total,4);
 assert.deepEqual(s.urls.slice(0,3).map(u=>[u.slug,u.views]),[['plc-programmering',2],['home-da',1],['en-beckhoff-twincat',1]]);
 assert.equal(s.urls.length,Object.keys(URLS).length);
 assert.equal(s.pages.find(p=>p.page==='da').views,3);
 assert.equal(s.enquiries.total,3);
 assert.equal(s.enquiries.previous,1);
 assert.equal(s.enquiries.daily.at(-1).count,2);
 assert.equal(aggregate(paths,7,now).sites[0].enquiries.total,0);
});
function res(){return {code:200,headers:{},setHeader(k,v){this.headers[k]=v},status(c){this.code=c;return this},json(b){this.body=b;return this},end(){return this},send(){return this}};}
test('view endpoint: slug decides language; unknown slug falls back to page param',async()=>{
 const calls=[];const h=viewHandler({write:async(...a)=>calls.push(a),settings:async()=>({rules:[]}),exclude:async()=>false});
 await h({method:'GET',query:{site:'solidtec',page:'da',path:'en-beckhoff-twincat'},headers:{}},res());
 await h({method:'GET',query:{site:'solidtec',page:'da',path:'../../etc'},headers:{}},res());
 await h({method:'GET',query:{site:'solidtec',page:'en'},headers:{}},res());
 assert.deepEqual(calls.map(c=>[c[1],c[4]]),[['en','en-beckhoff-twincat'],['da',null],['en',null]]);
 assert.equal(validSlug('__proto__'),false);assert.equal(validSlug('constructor'),false);
});
const body={firma:'ACME',navn:'Test',email:'a@example.test',besked:'En gyldig besked her'};
const post=()=>({method:'POST',headers:{origin:'https://solidtec.dk','content-type':'application/json'},body});
test('enquiry counted only after delivery; failure and excluded IPs not counted; counter failure harmless',async()=>{
 let n=0;const base={ready:()=>true,reserve:async()=>true,send:async()=>({copySent:false}),count:async()=>{n++},exclude:async()=>false};
 let r=res();await contactHandler(base)(post(),r);assert.equal(r.code,200);assert.equal(n,1);
 r=res();await contactHandler({...base,send:async()=>{throw new Error('smtp')}})(post(),r);assert.equal(r.code,503);assert.equal(n,1);
 r=res();await contactHandler({...base,exclude:async()=>true})(post(),r);assert.equal(r.code,200);assert.equal(n,1);
 r=res();await contactHandler({...base,count:async()=>{throw new Error('blob')}})(post(),r);assert.equal(r.code,200);
 r=res();await contactHandler(base)({...post(),body:{...body,website:'spam'}},r);assert.equal(n,1);
});
test('traffic source is parsed, validated and aggregated',async()=>{
 const p=parseView('views/2026-10-13/solidtec/da/DK/desktop/plc-programmering/s-search/a.json');
 assert.equal(p.slug,'plc-programmering');assert.equal(p.source,'search');
 assert.equal(parseView('views/2026-10-13/solidtec/da/DK/desktop/plc-programmering/a.json').source,'unknown');
 assert.equal(parseView('views/2026-10-13/solidtec/da/DK/desktop/plc-programmering/s-evil/a.json').source,'unknown');
 const r=aggregate(['views/2026-10-13/solidtec/da/DK/desktop/plc-programmering/s-search/a.json','views/2026-10-13/solidtec/da/DK/desktop/plc-programmering/s-linkedin/b.json','views/2026-10-13/solidtec/da/DK/desktop/c.json'],7,now);
 const s=Object.fromEntries(r.sites[0].sources.map(x=>[x.source,x.views]));
 assert.deepEqual([s.search,s.linkedin,s.unknown,s.direct],[1,1,1,0]);
 const calls=[];const h=viewHandler({write:async(...a)=>calls.push(a),settings:async()=>({}),exclude:async()=>false});
 const res={setHeader(){},status(){return this},end(){},send(){}};
 await h({method:'GET',query:{site:'solidtec',path:'plc-programmering',src:'search'},headers:{}},res);
 await h({method:'GET',query:{site:'solidtec',path:'plc-programmering',src:'http://x'},headers:{}},res);
 assert.equal(calls[0][5],'search');assert.equal(calls[1][5],null);
});
