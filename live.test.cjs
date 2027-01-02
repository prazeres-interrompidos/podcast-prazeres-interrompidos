const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=readFileSync(__dirname+'/live.js','utf8');
const item=(guid,pubDate)=>({children:[{tagName:'guid',textContent:guid},{tagName:'title',textContent:guid},{tagName:'pubDate',textContent:pubDate}],getElementsByTagName:n=>n==='enclosure'?[{getAttribute:()=> 'https://example.org/'+guid+'.mp3'}]:[],getElementsByTagNameNS:()=>[]});
const old=[item('old','Sun, 27 Dec 2026 06:00:00 GMT')];
const fresh=[item('new','Sat, 02 Jan 2027 06:00:00 GMT'),...old];
async function read(inputs){
 const window={};const PI={};window.PI=PI;
 const DOMParser=class {parseFromString(value,type){if(type==='text/html')return {body:{querySelectorAll:()=>[],innerHTML:''}};const items=value==='new'?fresh:old;return {querySelector:s=>s==='channel'?{getElementsByTagName:()=>items,getElementsByTagNameNS:()=>[]}:null}}};
 runInNewContext(source,{window,PI,DOMParser,document:{addEventListener(){}},fetch:async(url)=>{const v=inputs[url.includes('?')?1:0];if(v instanceof Error)throw v;return {ok:true,text:async()=>v}},AbortController,setTimeout,clearTimeout,Date,Intl,TextEncoder,Uint8Array,crypto:webcrypto,localStorage:{setItem(){}}});
 return PI.getFeed();
}
test('Escolhe o RSS mais recente independentemente do URL',async()=>{for(const variants of [['new','old'],['old','new']]){const data=await read(variants);assert.equal(data.length,2);assert.equal(data[0].title,'new')}});
test('Uma resposta indisponível não impede a outra',async()=>{for(const variants of [['new',Error('offline')],[Error('offline'),'new']]){const data=await read(variants);assert.equal(data[0].title,'new')}});
