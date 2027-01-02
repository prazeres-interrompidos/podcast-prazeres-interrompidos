const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {webcrypto}=require('node:crypto');
const {runInNewContext} = require('node:vm');
const source = readFileSync(__dirname + '/video.js','utf8');
// A seleção muda ao longo do tempo, por isso o teste acrescenta um episódio fictício.
const pageId = 'episodio-12345678901234567890';
const spotify = '1234567890123456789012';

function fixture(home = false, navigator = {}, {legacy=false,host='page',search=''}={}) {
  class Element extends EventTarget {
    constructor(tag) {
      super();
      this.tag = tag;
      this.children = [];
      this.isConnected = true;
      this.classList = {
        contains: name => this.className?.split(' ').includes(name),
        add: name => this.className += ' '+name,
        toggle: (name,on) => this.className = this.className.split(' ').filter(x=>x!==name).concat(on?[name]:[]).join(' ')
      };
      if (legacy && tag === 'dialog') this.showModal=undefined;
    }
    setAttribute(k,v) {this[k]=v;}
    click() {this.dispatchEvent(new Event('click'));}
    append(...nodes) {
      for (const n of nodes) {
        if(typeof n === 'object') n.parent = this;
        this.children.push(n);
      }
    }
    prepend(node) {this.children.unshift(node);node.parent=this;}
    remove() {this.parent.children = this.parent.children.filter(c => c !== this);this.isConnected=false;}
    replaceWith(node) {
      this.parent.children[this.parent.children.indexOf(this)]=node;
      node.parent=this.parent;
      this.isConnected=false;
    }
    closest(selector) {return selector === '.episode-card' && home ? this.parent.parent : null;}
    querySelector(selector) {return selector==='a.card' ? {href:'./episodios/'+pageId+'/'} : null;}
    focus() {this.focused=true;}
    select() {this.selected=true;}
    scrollIntoView() {this.scrolled=true;}
    showModal() {this.open=true;}
    close() {this.open=false;this.dispatchEvent(new Event('close'));}
  }
  class Audio extends Element {
    pause() {this.paused=true;}
  }
  const audio=new Audio('audio'), play=new Element('button'), body=new Element('body');
  play.addEventListener('click',()=>{audio.paused=false;});
  let frames=0;
  const document=Object.assign(new EventTarget(),{
    currentScript:{src:"https://example.org/podcast/assets/video.js?v=1"},
    body, createElement(tag) {if(tag==='iframe') frames++; return new Element(tag);},
    getElementById(id) {if(id==='play') return play;},
    querySelectorAll(selector) {return selector==='audio'?[audio]:[];}
  });
  const window=new EventTarget();
  const messages=[];
  window.name=host==='app'?'pi-podcast-app':'';
  window.top=host==='page'?window:{};
  window.parent={postMessage:(data,origin)=>messages.push([data.type,data.active,origin])};
  const location={search,pathname:'/podcast/episodios/'+pageId+'/',assign(href) {this.href=href;}};
  const history={replaceState(_state,_title,href){this.url=href;}};
  window.PI={spotifyIds:{[pageId]:spotify}};
  const index={}, timers=new Map();
  let serial=0;
  const runTimer=async()=>{
    const [key,job]=timers.entries().next().value;
    timers.delete(key);
    await job.fn();
    return job.delay;
  };
  runInNewContext(source,{document,window,navigator,HTMLAudioElement:Audio,location,history,URL,Event,crypto:webcrypto,TextEncoder,
    fetch:async()=>({ok:true,json:async()=>index}),
    setTimeout(fn,delay){timers.set(++serial,{fn,delay});return serial;},
    clearTimeout(key){timers.delete(key);}
  });
  const parent=new Element(home?'article':'div');
  parent.className=home?'episode-card':'download-area';
  const insert=(id,title='Livro & autor',link,description)=>window.PI.addEpisodeVideo(parent,id,title,link,description);
  return {insert,parent,audio,body,location,window,document,frames:()=>frames,index,runTimer,timers,messages,history};
}

test('Sem vídeo selecionado, só fica disponível o áudio',()=>{
  const t=fixture();
  for(const id of [null,'','episodio-00000000000000000000',pageId+'x']) t.insert(id);
  assert.equal(t.parent.children.length,0);
  assert.equal(t.frames(),0);
});
test('Página de episódio só carrega o Spotify a pedido e preserva o áudio em pausa',()=>{
  const t=fixture();
  t.insert(pageId);
  const [trigger]=t.parent.children[0].children;
  assert.equal(t.frames(),0);
  trigger.click();
  const [dialog]=t.body.children;
  const [head,stage,footer]=dialog.children;
  const [player]=stage.children;
  assert.equal(t.audio.paused,true);
  assert.equal(player.src,'https://open.spotify.com/embed/episode/'+spotify+'/video?utm_source=generator');
  assert.match(player.allow,/encrypted-media/);
  assert.equal(player.allowFullscreen,true);
  assert.equal(footer.children[0].href,'https://open.spotify.com/episode/'+spotify);
  head.children[2].click();
  assert.equal(t.body.children.length,0);
  assert.equal(t.audio.paused,true);
  trigger.click();
  t.body.children[0].children[2].children[1].click();
  assert.equal(t.body.children.length,0);
  assert.equal(t.audio.paused,false);
});
test('Na lista, a playlist para e o áudio encaminha para a página certa',()=>{
  const t=fixture(true);
  t.insert(pageId);
  t.parent.children[0].children[0].click();
  assert.equal(t.audio.paused,true);
  t.body.children[0].children[2].children[1].click();
  assert.equal(t.location.href,'./episodios/'+pageId+'/');
  assert.equal(t.body.children.length,0);
});
test('Sair da página e abrir no Spotify removem o leitor',()=>{
  const t=fixture();
  t.insert(pageId);
  const [trigger]=t.parent.children[0].children;
  trigger.click();
  t.window.dispatchEvent(new Event('pagehide'));
  assert.equal(t.body.children.length,0);
  trigger.click();
  t.body.children[0].children[2].children[0].click();
  assert.equal(t.body.children.length,0);
});

test('O selo Edição visual distingue apenas os números selecionados da série principal',()=>{
  for (const [title,marked] of [
    ['Episódio 569 (voz de Regina Garcia)', true], ['Episódio 570 – Livro', true],
    ['Episódio 507', false], ['Episódio 5690', false], ['Entrevista 569', false],
    ['Episódio 01 – 570',false]
  ]) {
    for(const home of [true,false]) {
      const t=fixture(home);
      t.insert(pageId,title);
      const [button,badge]=t.parent.children[0].children;
      assert.equal(button.children[1],'Ver vídeo');
      assert.equal(badge?.textContent,marked?'Edição visual':undefined);
      assert.equal(t.frames(),0);
    }
  }
});

const other='episodio-00000000000000000000';
const feedLink='https://podcasters.spotify.com/pod/show/octavio-nuno/episodes/Um-livro-e3jq67q';

test('Um episódio em direto mantém a janela aberta até chegar o vídeo, na lista e no episódio',async()=>{
  for(const home of [true,false]){
    const t=fixture(home);
    t.insert(other,'Episódio 569',feedLink);
    const [trigger,badge]=t.parent.children[0].children;
    assert.equal(trigger.tag,'button');
    assert.equal(trigger.href,undefined);
    assert.equal(trigger.children[1],'Ver vídeo');
    assert.equal(badge.textContent,'Edição visual');
    trigger.click();
    const [dialog]=t.body.children;
    assert.equal(dialog.open,true);
    assert.equal(dialog.children[1].children[0].role,'status');
    assert.equal(dialog.children[0].children[1].hidden,true);
    const [external,listen,share]=dialog.children[2].children;
    assert.equal(external.href,feedLink);
    assert.equal(external.textContent,'Abrir no Spotify ↗');
    assert.equal(listen.textContent,'Ouvir no site');
    assert.equal(share.textContent,'Partilhar episódio');
    assert.equal(t.audio.paused,true);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(t.frames(),0);
    t.index[other]=spotify;
    assert.equal(await t.runTimer(),30000);
    assert.equal(dialog.children[0].children[1].hidden,false);
    assert.equal(dialog.children[1].children[0].src,'https://open.spotify.com/embed/episode/'+spotify+'/video?utm_source=generator');
    assert.equal(external.href,'https://open.spotify.com/episode/'+spotify);
    assert.equal(t.timers.size,0);
    assert.equal(t.location.href,undefined);
    assert.equal(t.frames(),1);
    dialog.children[0].children[2].click();
    trigger.click();
    assert.equal(t.frames(),2);
    assert.equal(t.parent.children.length,1);
  }
});

test('Fechar uma janela pendente impede o carregamento posterior do leitor',async()=>{
  const t=fixture(true);
  t.insert(other,'Episódio 569',feedLink);
  const [trigger]=t.parent.children[0].children;
  trigger.click();
  t.body.children[0].children[0].children[2].click();
  t.index[other]=spotify;
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(t.frames(),0);
  assert.equal(t.body.children.length,0);
  trigger.click();
  assert.equal(t.frames(),1);
});

test('Mesmo sem showModal, o vídeo abre e fecha na página atual',()=>{
  const t=fixture(false,{}, {legacy:true});
  t.insert(pageId);
  t.parent.children[0].children[0].click();
  const [dialog]=t.body.children;
  assert.equal(dialog.open,true);
  assert.equal(dialog.children[1].children[0].tag,'iframe');
  dialog.children[0].children[2].click();
  assert.equal(t.body.children.length,0);
});

test('O endereço do próprio episódio no Spotify permite incorporar o vídeo logo no primeiro toque',()=>{
  const t=fixture(true);
  t.insert(other,'Episódio 569','https://example.org/sem-destino');
  assert.equal(t.parent.children.length,0);
  t.insert(other,'Episódio 569','https://open.spotify.com/episode/'+spotify+'?si=123');
  t.parent.children[0].children[0].click();
  assert.equal(t.frames(),1);
  assert.equal(t.body.children[0].children[1].children[0].src,'https://open.spotify.com/embed/episode/'+spotify+'/video?utm_source=generator');
});

test('A partilha do vídeo na lista e na página aponta sempre para o episódio no site', async()=>{
  const url = 'https://example.org/podcast/episodios/'+pageId+'/';
  for (const home of [true,false]) {
    let copied,more;
    const t=fixture(home,{clipboard:{writeText:async value=>{copied=value;}}});
    t.window.moreShareOptions=(_button,_panel,getData)=>{more=getData;};
    t.insert(pageId,'A & B — edição #3');
    t.parent.children[0].children[0].click();
    const [dialog]=t.body.children;
    const [,stage,footer,panel]=dialog.children;
    const [iframe]=stage.children;
    const share=footer.children[2];
    assert.equal(share.textContent,'Partilhar episódio');
    assert.equal(panel.hidden,true);
    share.click();
    assert.equal(panel.hidden,false);
    assert.equal(share['aria-expanded'],'true');
    const [message,row,links]=panel.children;
    const [field,copy]=row.children;
    assert.equal(field.value,url);
    assert.equal(more().url,url);
    const [whatsapp,facebook,email]=links.children.slice(0,3).map(a=>new URL(a.href));
    assert.equal(whatsapp.searchParams.get('text'),'A & B — edição #3\n'+url);
    assert.equal(facebook.searchParams.get('u'),url);
    assert.equal(email.searchParams.get('body'),'A & B — edição #3\n'+url);
    copy.click();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(copied,url);
    assert.equal(message.textContent,'Ligação copiada!');
    assert.equal(dialog.dispatchEvent(new Event('cancel',{cancelable:true})),false);
    assert.equal(panel.hidden,true);
    assert.equal(stage.children[0],iframe);
    assert.equal(t.frames(),1);
    assert.equal(dialog.open,true);
    assert.equal(share['aria-expanded'],'false');
  }
});

test('É possível selecionar a ligação manualmente se a cópia automática falhar',()=>{
  const t=fixture();
  t.insert(pageId);
  t.parent.children[0].children[0].click();
  const [, ,footer,panel]=t.body.children[0].children;
  footer.children[2].click();
  const [field,copy]=panel.children[1].children;
  copy.click();
  assert.equal(field.selected,true);
  assert.equal(field.value,'https://example.org/podcast/episodios/'+pageId+'/');
});

test('Ecrã total e regresso à janela conservam o leitor, mesmo com restrições do navegador',async()=>{
  for (const mode of ['native','unsupported','rejected']) {
    const t=fixture();
    t.insert(pageId);
    t.parent.children[0].children[0].click();
    const [dialog]=t.body.children;
    const [head,stage,footer,panel]=dialog.children;
    const [,expand,close]=head.children;
    const [frame,leave]=stage.children;
    const fullscreen=element=>{
      t.document.fullscreenElement=element;
      t.document.dispatchEvent(new Event('fullscreenchange'));
    };
    if(mode==='native'){
      stage.requestFullscreen=async()=>fullscreen(stage);
      t.document.exitFullscreen=async()=>fullscreen(null);
    }
    if(mode==='rejected') stage.requestFullscreen=async()=>{throw Error('fullscreen disabled');};
    assert.equal(expand.textContent,'Ecrã total');
    assert.equal(expand.hidden,false);
    assert.equal(leave.hidden,true);
    for(const action of ['button','escape']){
      expand.click();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(dialog.classList.contains('video-expanded'),true);
      assert.equal(leave.hidden,false);
      assert.equal(t.document.fullscreenElement===stage,mode==='native');
      if(mode!=='native'){
        fullscreen(frame);
        fullscreen(null);
        assert.equal(dialog.classList.contains('video-expanded'),true);
      }
      if(action==='button') leave.click();
      else if(mode==='native') fullscreen(null);
      else assert.equal(dialog.dispatchEvent(new Event('cancel',{cancelable:true})),false);
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(leave.hidden,true);
      assert.equal(dialog.classList.contains('video-expanded'),false);
      assert.equal(dialog.open,true);
      assert.equal(stage.children[0],frame);
      assert.equal(t.frames(),1);
    }
    footer.children[2].click();
    assert.equal(panel.hidden,false);
    close.click();
    assert.equal(t.body.children.length,0);
  }
});

const iphone = {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'};
test('No iPhone, o Google Sites só abre a página ampliada do podcast após o pedido de ecrã total',()=>{
  const t=fixture(true,iphone,{host:'google'});
  const calls=[];
  const reader={};
  t.window.open=(href,target)=>{calls.push([href,target]);return reader;};
  t.insert(pageId);
  t.parent.children[0].children[0].click();
  assert.equal(calls.length,0);
  const [dialog]=t.body.children;
  assert.equal(dialog.classList.contains('video-phone'),true);
  dialog.children[0].children[1].click();
  assert.deepEqual(calls,[['https://example.org/podcast/episodios/'+pageId+'/?video=ecra-total','_blank']]);
  assert.equal(reader.opener,null);
  assert.equal(t.body.children.length,0);
  const full=fixture(false,iphone,{search:'?video=ecra-total'});
  full.insert(pageId);
  const [viewer]=full.body.children;
  assert.equal(viewer.classList.contains('video-expanded'),true);
  assert.equal(full.history.url,full.location.pathname);
  viewer.children[1].children[1].click();
  assert.equal(viewer.classList.contains('video-expanded'),false);
  assert.equal(full.frames(),1);
  assert.equal(viewer.children[3].children[1].children[0].value,'https://example.org'+full.location.pathname);
});
test('Na app do iPhone o vídeo mantém a posição e a navegação desaparece enquanto ampliado',()=>{
  const t=fixture(true,iphone,{host:'app'});
  t.insert(pageId);
  t.parent.children[0].children[0].click();
  const [dialog]=t.body.children;
  dialog.children[0].children[1].click();
  assert.equal(dialog.classList.contains('video-expanded'),true);
  dialog.children[1].children[1].click();
  assert.deepEqual(t.messages,[['pi:video-fullscreen',true,'https://example.org'],['pi:video-fullscreen',false,'https://example.org']]);
  assert.equal(t.frames(),1);
});
test('Se o Safari impedir a nova janela, amplia dentro da área disponível',()=>{
  const t=fixture(false,iphone,{host:'google'});
  t.window.open=()=>null;
  t.insert(pageId);
  t.parent.children[0].children[0].click();
  const [dialog]=t.body.children;
  dialog.children[0].children[1].click();
  assert.equal(dialog.classList.contains('video-expanded'),true);
  assert.equal(t.frames(),1);
});

test('Rodar o iPhone mantém o mesmo leitor ampliado no site e na app até tocar em Sair',()=>{
  for (const host of ['app','page']) {
    const t=fixture(false,iphone,{host,search:host==='page'?'?video=ecra-total':''});
    t.insert(pageId);
    if(host==='app') t.parent.children[0].children[0].click();
    const [dialog]=t.body.children;
    const [head,stage]=dialog.children;
    const [frame,leave]=stage.children;
    const expand=head.children[1];
    let requests=0;
    stage.webkitRequestFullscreen=()=>{requests++;};
    if(host==='app') expand.click();
    assert.equal(requests,0);
    assert.equal(leave.hidden,false);
    for(const angle of [90,0,-90,0]) {
      t.window.orientation=angle;
      t.window.dispatchEvent(new Event('orientationchange'));
      t.window.dispatchEvent(new Event('resize'));
      for(const element of [null,frame,null]) {
        t.document.webkitFullscreenElement=element;
        t.document.dispatchEvent(new Event('webkitfullscreenchange'));
        t.document.dispatchEvent(new Event('fullscreenchange'));
      }
      assert.equal(dialog.classList.contains('video-expanded'),true);
      assert.equal(leave.hidden,false);
      assert.equal(stage.children[0],frame);
      assert.equal(t.frames(),1);
    }
    if(host==='app') assert.deepEqual(t.messages.map(m=>m[1]),[true]);
    leave.click();
    assert.equal(dialog.classList.contains('video-expanded'),false);
    assert.equal(leave.hidden,true);
    assert.equal(dialog.open,true);
    t.window.dispatchEvent(new Event('resize'));
    assert.equal(dialog.classList.contains('video-expanded'),false);
    if(host==='app') assert.deepEqual(t.messages.map(m=>m[1]),[true,false]);
  }
});

test('«Sair» oculta-se após 3 s e um toque revela-o sem sair nem recarregar o vídeo',async()=>{
  for(const host of ['app','page']) {
    const t=fixture(false,iphone,{host,search:host==='page'?'?video=ecra-total':''});
    t.insert(pageId);
    if(host==='app') t.parent.children[0].children[0].click();
    const [dialog]=t.body.children;
    const [head,stage]=dialog.children;
    const [player,leave]=stage.children;
    const idle=()=>stage.classList.contains('video-idle');
    const tap=()=>leave.dispatchEvent(Object.assign(new Event('click'),{detail:1}));
    if(host==='app') head.children[1].click();
    assert.equal(idle(),false);
    assert.equal(await t.runTimer(),3000);
    assert.equal(idle(),true);
    stage.dispatchEvent(Object.assign(new Event('animationstart'),{animationName:'pi-controls-touch'}));
    assert.equal(idle(),false);
    assert.equal(await t.runTimer(),3000);
    tap();
    assert.equal(idle(),false);
    assert.equal(dialog.classList.contains('video-expanded'),true);
    assert.equal(leave.hidden,false);
    tap();
    assert.equal(leave.hidden,true);
    assert.equal(t.timers.size,0);
    assert.equal(stage.children[0],player);
    assert.equal(t.frames(),1);
    if(host==='app') assert.deepEqual(t.messages.map(m=>m[1]),[true,false]);
  }
});

test('Rotação, rato e teclado revelam «Sair» e fechar cancela a ocultação',async()=>{
  const t=fixture();
  t.insert(pageId);
  t.parent.children[0].children[0].click();
  const [dialog]=t.body.children;
  const [head,stage]=dialog.children;
  const [,leave]=stage.children;
  head.children[1].click();
  for (const [target,event] of [
    [t.window,new Event('resize')],
    [stage,Object.assign(new Event('pointermove'),{pointerType:'mouse'})],
    [stage,new Event('keydown')]
  ]) {
    await t.runTimer();
    assert.equal(stage.classList.contains('video-idle'),true);
    target.dispatchEvent(event);
    assert.equal(stage.classList.contains('video-idle'),false);
  }
  t.document.activeElement=leave;
  leave.matches=selector=>selector===':focus-visible';
  await t.runTimer();
  assert.equal(stage.classList.contains('video-idle'),false);
  t.window.dispatchEvent(new Event('resize'));
  assert.equal(t.timers.size,1);
  head.children[2].click();
  t.window.dispatchEvent(new Event('resize'));
  assert.equal(t.timers.size,0);
});

test('Os episódios agendados só criam leitor quando o título publicado corresponde ao número, voz e livro',async()=>{
  const planned=[
    ['Episódio 571 (voz de Rodrigo Alves) – O Deus das Moscas, William Golding', '2FKQLBiqoHP0NRrhu1pOzL'],
    ['Episódio 572 (voz de Isabel Costa) – Hoje Preferia Não Me Ter Encontrado, Herta Müller', '3wC2jY2uax75wWRkiSueAH'],
    ['Episódio 573 (voz de Ana Oliveira Cardoso) – A Vida Brinca Comigo, David Grossman', '0MmhIzR0v71qeiGy2kIUJv'],
    ['Episódio 574 (voz de Paulo Jorge Pereira) – A Dama do Lago, Raymond Chandler', '17z8dwODEBpGIT2IvZUE2e'],
    ['Episódio 575 (voz de Elizete Moniz) – The Accidental, Ali Smith', '4GALgwZhCz76XrVWAWZm0p'],
    ['Episódio 576 (voz de Manuela Bailão) – A Casa Holandesa, Ann Patchett', '4OtvMc8Pk7CoFmKLvvAVJV'],
    ['Episódio 577 (voz de Sivaldo Venerando)  - O Cavaleiro Inexistente, Italo Calvino', '27JfO9cz18bBDjDsCyyCpZ']
  ];
  for (const home of [true,false]){
    for (const [title,code] of planned){
      const t=fixture(home);
      assert.equal(t.parent.children.length,0);
      assert.equal(t.frames(),0);
      await t.insert(other,title,feedLink);
      assert.equal(t.parent.children[0].children[1].textContent,'Edição visual');
      assert.equal(t.frames(),0);
      assert.equal(t.timers.size,0);
      t.parent.children[0].children[0].click();
      assert.equal(t.body.children[0].children[1].children[0].src,'https://open.spotify.com/embed/episode/'+code+'/video?utm_source=generator');
      assert.equal(t.body.children[0].children[2].children[0].href,'https://open.spotify.com/episode/'+code);
    }
  }
});
test('Não associa episódios com número coincidente mas voz ou livro diferente; ID direto prevalece',async()=>{
  for (const title of [
    'Episódio 571 (voz de Outra Pessoa) – O Deus das Moscas, William Golding',
    'Episódio 571 (voz de Rodrigo Alves) – Outro livro, William Golding',
    'Extra 571 (voz de Rodrigo Alves) – O Deus das Moscas, William Golding'
  ]) {
    const t=fixture(true);
    await t.insert(other,title,feedLink);
    assert.equal(t.parent.children[0].children.length,1);
    t.parent.children[0].children[0].click();
    assert.equal(t.frames(),0);
  }
  const t=fixture();
  await t.insert(other,'Episódio 571 (voz de Rodrigo Alves) – O Deus das Moscas, William Golding','https://open.spotify.com/episode/'+spotify);
  t.parent.children[0].children[0].click();
  assert.equal(t.body.children[0].children[1].children[0].src,'https://open.spotify.com/embed/episode/'+spotify+'/video?utm_source=generator');
});

 test('O crédito do RSS identifica novas edições visuais sem editar a lista de números',()=>{
  for (const home of [true,false]) {
    const t=fixture(home);
    t.insert(pageId,'Episódio 578',undefined,'<p>Edição visual <strong>criada com IA</strong>.</p>');
    assert.equal(t.parent.children[0].children[1].textContent,'Edição visual');
    const sound=fixture(home);
    sound.insert(pageId,'Episódio 578',undefined,'<p>Edição visual e sonoplastia criadas com IA</p>');
    assert.equal(sound.parent.children[0].children[1].textContent,'Edição visual');
    const old=fixture(home);
    old.insert(pageId,'Episódio 578',undefined,'<p>Voz: Pessoa</p>');
    assert.equal(old.parent.children[0].children.length,1);
  }
 });
