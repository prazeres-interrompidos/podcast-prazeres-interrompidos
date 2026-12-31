import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const source=await readFile(new URL('./monthly-reach.js',import.meta.url),'utf8');
const {selectReach,monthLabel}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const now=new Date('2027-01-03T12:00:00Z');
const dec={schema_version:1,month:'2026-12',countries:['US','PT','BD','ET','US'],complete:true};
test('Only a confirmed, nonempty closed month with well-formed codes is selected; duplicates removed',()=>{
  assert.deepEqual(selectReach(dec,now),{month:'2026-12',countries:['BD','ET','PT','US']});
  for(const payload of [null,{...dec,complete:false},{...dec,schema_version:2},{...dec,month:'2027-01'},{...dec,month:'2027-02'},{...dec,month:'2026-13'},{...dec,month:'2026-1'},{...dec,countries:[]},{...dec,countries:['PT',null]},{...dec,countries:['XX<script>']}]) assert.equal(selectReach(payload,now),null);
  assert.deepEqual(selectReach({...dec,month:'2026-11'},now).month,'2026-11','Keep the previous closed month until the next publication is complete.');
  assert.equal(selectReach(dec,new Date('2026-12-31T23:59:59Z')),null);
  assert.equal(selectReach(dec,new Date('2027-01-01T00:00:01Z')).month,'2026-12');
  assert.equal(selectReach({...dec,month:'2027-06'},new Date('2027-06-30T23:30:00Z')).month,'2027-06','Lisbon rather than UTC controls closure in summer.');
});
test('Month uses uppercase Portuguese calendar text, never an inferred month',()=>{
  assert.equal(monthLabel('2026-12'),'DEZEMBRO DE 2026');
  assert.equal(monthLabel('2027-01'),'JANEIRO DE 2027');
});
function element(tagName){
  return {tagName,children:[],textContent:'',attributes:{},events:{},replaceChildren(...nodes){this.children=nodes;},setAttribute(name,value){this.attributes[name]=value;},addEventListener(name,fn){this.events[name]=fn;},replaceWith(other){this.replacement=other;}};
}
function fakePage({app=false,installed=true,data=dec,status=200}={}){
  const flags=element('div'), month=element('p');
  const section={hidden:true,classList:{contains:()=>app},querySelector:s=>s==='[data-reach-month]'?month:flags};
  const page={clock:now,data,offline:false,status,requests:0,events:new Map(),intervals:new Map(),section,flags,month};
  class Clock extends Date{constructor(...a){super(...(a.length?a:[page.clock.getTime()]));}static now(){return page.clock.getTime();}}
  const doc={hidden:false,documentElement:{classList:{contains:()=>installed}},querySelectorAll:()=>[section],createElement:element,addEventListener:(e,fn)=>page.events.set(e,fn)};
  const context={document:doc,window:{addEventListener:(e,fn)=>page.events.set(e,fn)},Intl,Date:Clock,AbortController,setInterval:(fn,delay)=>page.intervals.set(delay,fn),setTimeout(){},clearTimeout(){},fetch:async(url,options)=>{page.requests++;page.request={url,options};if(page.offline)throw new Error('Offline');return {ok:page.status===200,status:page.status,json:async()=>page.data};}};
  vm.runInNewContext(source.replaceAll('export function ','function '),context);
  return page;
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('No incomplete or provisional month is shown on the homepage',async()=>{
  const page=fakePage({data:{schema_version:1,month:null,countries:[],complete:false}});await flush();
  assert.equal(page.section.hidden,true);
  assert.equal(page.flags.children.length,0);
  assert.match(page.request.url,/api\/reach\/latest\.json/);
  assert.equal(page.request.options.credentials,'omit');
});
test('Home and installed app show only flag images, not metrics or visible country names',async()=>{
  for(const [app,installed] of [[false,false],[true,true]]){
    const page=fakePage({app,installed});await flush();
    assert.equal(page.section.hidden,false);
    assert.equal(page.month.textContent,'DEZEMBRO DE 2026');
    assert.equal(page.flags.children.length,4);
    assert.deepEqual(Array.from(page.flags.children,x=>x.tagName),['img','img','img','img']);
    const pt=page.flags.children.find(x=>x.src.endsWith('/pt.png'));
    assert.equal(pt.alt,'Portugal');assert.equal(pt.width,24);assert.equal(pt.height,16);
    assert.equal(pt.textContent,'');
    assert.equal(pt.src,'https://prazeres-interrompidos-apple-rankings.oct-nuno.chatgpt.site/flags/pt.png');
    assert.ok(page.flags.children.some(x=>x.src.endsWith('/bd.png')));
    pt.events.error();assert.equal(pt.replacement.tagName,'span');assert.equal(pt.replacement.attributes['aria-label'],'Portugal');assert.equal(pt.replacement.textContent,'🇵🇹');
  }
});
test('App installation page does not fetch or show the installed-app banner',async()=>{
  const page=fakePage({app:true,installed:false});await flush();assert.equal(page.requests,0);assert.equal(page.section.hidden,true);
});
test('Retain a complete result during transient failure and rollover; update when a new verified month arrives',async()=>{
  const page=fakePage();await flush();
  page.clock=new Date('2027-02-01T06:00:00Z');page.offline=true;await page.events.get('online')();
  assert.equal(page.section.hidden,false);assert.equal(page.month.textContent,'DEZEMBRO DE 2026');
  page.offline=false;page.data={...dec,month:'2027-01',countries:['BR','PT']};await page.events.get('online')();
  assert.equal(page.month.textContent,'JANEIRO DE 2027');assert.equal(page.flags.children.length,2);
  page.data=dec;await page.events.get('online')();assert.equal(page.month.textContent,'JANEIRO DE 2027');
  page.data={...dec,complete:false};await page.events.get('online')();assert.equal(page.section.hidden,true);assert.equal(page.flags.children.length,0);
});
test('New empty endpoint or missing endpoint stays hidden; retries can recover',async()=>{
  const page=fakePage({status:404});await flush();assert.equal(page.section.hidden,true);
  page.status=200;await page.events.get('online')();assert.equal(page.section.hidden,false);
  page.status=404;await page.events.get('online')();assert.equal(page.section.hidden,true);assert.equal(page.flags.children.length,0);
});
