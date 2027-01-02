'use strict';
window.PI=window.PI||{};
PI.sanitize=function(source){const doc=new DOMParser().parseFromString(source||'','text/html');const allowed=new Set(['P','BR','STRONG','EM','B','I','UL','OL','LI','A','BLOCKQUOTE','H2','H3']);for(const el of [...doc.body.querySelectorAll('*')]){if(['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH','FORM','INPUT','IMG'].includes(el.tagName)){el.remove();continue}if(!allowed.has(el.tagName)){el.replaceWith(...el.childNodes);continue}const href=el.getAttribute('href');for(const attr of [...el.attributes])el.removeAttribute(attr.name);if(el.tagName==='A'&&/^https?:\/\//i.test(href||'')){el.href=href;el.target='_blank';el.rel='noopener noreferrer'}}return doc.body.innerHTML};
PI.getFeed=async function(){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);try{
 // O URL com query pode devolver uma versão mais antiga que o URL oficial.
 // Comparar as duas respostas válidas sem acrescentar cabeçalhos CORS.
 const canonical='https://anchor.fm/s/9fd320a8/podcast/rss';
 const variants=await Promise.allSettled([canonical,canonical+'?refresh='+Date.now()].map(async url=>{
  const response=await fetch(url,{cache:'no-store',signal:controller.signal});
  if(!response.ok)throw Error('RSS indisponível');
  const xml=new DOMParser().parseFromString(await response.text(),'application/xml');
  if(xml.querySelector('parsererror'))throw Error('RSS inválido');
  const channel=xml.querySelector('channel');if(!channel)throw Error('RSS sem canal');
  const items=[...channel.getElementsByTagName('item')].filter(item=>/^https?:\/\//i.test(item.getElementsByTagName('enclosure')[0]?.getAttribute('url')||''));
  if(!items.length)throw Error('RSS sem episódios');
  const dates=items.map(item=>Date.parse([...item.children].find(e=>e.tagName==='pubDate')?.textContent||'')).filter(Number.isFinite);
  const ids=new Set(items.map(item=>[...item.children].find(e=>e.tagName==='guid')?.textContent||item.getElementsByTagName('enclosure')[0].getAttribute('url')));
  return {xml,latest:dates.reduce((a,b)=>Math.max(a,b),0),count:ids.size};
 }));
 const valid=variants.filter(v=>v.status==='fulfilled').map(v=>v.value).sort((a,b)=>b.latest-a.latest||b.count-a.count);
 if(!valid.length)throw Error('RSS indisponível');
 const xml=valid[0].xml;
 const channel=xml.querySelector('channel');if(!channel)throw Error('RSS sem canal');const ns='http://www.itunes.com/dtds/podcast-1.0.dtd',content='http://purl.org/rss/1.0/modules/content/';const logo=channel.getElementsByTagNameNS(ns,'image')[0]?.getAttribute('href')||'';
 const text=(item,name)=>[...item.children].find(e=>e.tagName===name)?.textContent||'';const safeURL=s=>/^https?:\/\//i.test(s||'')?s:'';const result=await Promise.all([...channel.getElementsByTagName('item')].map(async item=>{
 const audio=safeURL(item.getElementsByTagName('enclosure')[0]?.getAttribute('url'));if(!audio)return null;const guid=text(item,'guid')||audio;const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(guid));const id='episodio-'+[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,20);const date=new Date(text(item,'pubDate'));const valid=Number.isFinite(date.getTime());let seconds=0;const dur=item.getElementsByTagNameNS(ns,'duration')[0]?.textContent||'';for(const part of dur.split(':'))seconds=seconds*60+Number(part);const duration=dur&&Number.isFinite(seconds)?(seconds>=3600?Math.floor(seconds/3600)+':'+String(Math.floor(seconds/60)%60).padStart(2,'0'):Math.floor(seconds/60))+':'+String(Math.floor(seconds)%60).padStart(2,'0'):'Duração não indicada';
 return {id,spotifyLink:text(item,'link').trim(),title:text(item,'title')||'Episódio',audio,image:safeURL(item.getElementsByTagNameNS(ns,'image')[0]?.getAttribute('href'))||safeURL(logo),dateISO:valid?date.toISOString():'',date:valid?new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',year:'numeric'}).format(date):'Data não indicada',duration,description:PI.sanitize(item.getElementsByTagNameNS(content,'encoded')[0]?.textContent||text(item,'description')||item.getElementsByTagNameNS(ns,'summary')[0]?.textContent||'')};
 }));const unique=[...new Map(result.filter(Boolean).sort((a,b)=>Date.parse(b.dateISO)-Date.parse(a.dateISO)).map(e=>[e.id,e])).values()];if(!unique.length)throw Error('RSS sem episódios');try{localStorage.setItem('pi-rss-cache-v1',JSON.stringify(unique))}catch(_){}return unique;
 }finally{clearTimeout(timer)}};
PI.cached=function(){try{const data=JSON.parse(localStorage.getItem('pi-rss-cache-v1'));return Array.isArray(data)?data:[]}catch(_){return []}};
document.addEventListener('DOMContentLoaded',()=>{
 if(!document.body.hasAttribute('data-live-episode'))return;
 const wanted=new URLSearchParams(location.search).get('id');const message=document.getElementById('live-episode-status');let loaded=false;
 const render=e=>{if(!e||loaded)return;loaded=true;document.querySelector('.episode-info h1').textContent=e.title;document.title=e.title+' | Prazeres Interrompidos';const image=document.querySelector('.episode-cover img');image.src=e.image;image.alt='Capa de '+e.title;const time=document.querySelector('.episode-info time');time.textContent=e.date;time.dateTime=e.dateISO;document.querySelector('.episode-info .meta span').textContent='◷ '+e.duration;document.getElementById('total').textContent=e.duration;const audio=document.getElementById('audio');audio.src=e.audio;document.querySelector('.description>div').innerHTML=PI.sanitize(e.description)||'<p>Este episódio não tem descrição no RSS.</p>';document.querySelector('.episode').hidden=false;document.querySelector('.description').hidden=false;message.textContent='';window.initEpisodePlayer(e.spotifyLink);};
 const attempt=async()=>{try{const episodes=await PI.getFeed();const e=episodes.find(e=>e.id===wanted);if(e)render(e);else if(!loaded)message.textContent='Este episódio ainda não está disponível no RSS. Voltaremos a tentar.';}catch(_){if(!loaded){render(PI.cached().find(e=>e.id===wanted));if(!loaded)message.textContent='Não foi possível obter o episódio. Voltaremos a tentar automaticamente.'}}};
 if(!/^episodio-[a-f0-9]{20}$/.test(wanted||'')){message.textContent='Ligação de episódio inválida.';return}render(PI.cached().find(e=>e.id===wanted));attempt();setInterval(()=>{if(!loaded&&navigator.onLine)attempt()},60000);window.addEventListener('online',()=>{if(!loaded)attempt()});
});
