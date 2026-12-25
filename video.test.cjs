const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync(__dirname + '/video.js','utf8');
// A seleção muda ao longo do tempo, por isso o teste acrescenta um episódio fictício.
const pageId = 'episodio-12345678901234567890';
const spotify = '1234567890123456789012';

function fixture(home = false, navigator = {}) {
  class Element extends EventTarget {
    constructor(tag) {
      super();
      this.tag = tag;
      this.children = [];
      this.classList = {contains: name => this.className === name};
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
    remove() {this.parent.children = this.parent.children.filter(c => c !== this);}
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
  const location={assign(href) {this.href=href;}};
  window.PI={spotifyIds:{[pageId]:spotify}};
  runInNewContext(source,{document,window,navigator,HTMLAudioElement:Audio,location,URL,setTimeout:()=>1});
  const parent=new Element(home?'article':'div');
  parent.className=home?'episode-card':'download-area';
  const insert=(id,title='Livro & autor',link)=>window.PI.addEpisodeVideo(parent,id,title,link);
  return {insert,parent,audio,body,location,window,frames:()=>frames};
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
  const [head,player,footer]=dialog.children;
  assert.equal(t.audio.paused,true);
  assert.equal(player.src,'https://open.spotify.com/embed/episode/'+spotify+'/video?utm_source=generator');
  assert.match(player.allow,/encrypted-media/);
  assert.equal(player.allowFullscreen,true);
  assert.equal(footer.children[0].href,'https://open.spotify.com/episode/'+spotify);
  head.children[1].click();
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

test('Um episódio novo pode usar a ligação oficial do RSS enquanto aguarda o índice',()=>{
  const other='episodio-00000000000000000000';
  const t=fixture(true);
  t.insert(other,'Episódio 569','https://example.org/sem-destino');
  assert.equal(t.parent.children.length,0);
  const link='https://podcasters.spotify.com/pod/show/octavio-nuno/episodes/Um-livro-e3jq67q';
  t.insert(other,'Episódio 569',link);
  const [direct,badge]=t.parent.children[0].children;
  assert.equal(direct.tag,'a');
  assert.equal(direct.href,link);
  assert.equal(direct.target,'_blank');
  assert.equal(badge.textContent,'Edição visual');
  assert.equal(t.frames(),0);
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
    const [,iframe,footer,panel]=dialog.children;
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
    assert.equal(dialog.children[1],iframe);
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
