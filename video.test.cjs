const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const original = readFileSync(__dirname + '/video.js','utf8');
// A seleção muda ao longo do tempo, por isso o teste acrescenta um episódio fictício.
const pageId = 'episodio-12345678901234567890';
const spotify = '1234567890123456789012';
const source = original.replace('new Map([', `new Map([['${pageId}','${spotify}'],`);

function fixture(home = false) {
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
    closest(selector) {return selector === '.episode-card' && home ? this.parent : null;}
    querySelector(selector) {return selector==='a.card' ? {href:'./episodios/'+pageId+'/'} : null;}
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
    body, createElement(tag) {if(tag==='iframe') frames++; return new Element(tag);},
    getElementById(id) {if(id==='play') return play;},
    querySelectorAll(selector) {return selector==='audio'?[audio]:[];}
  });
  const window=new EventTarget();
  const location={assign(href) {this.href=href;}};
  runInNewContext(source,{document,window,HTMLAudioElement:Audio,location});
  const parent=new Element(home?'article':'div');
  parent.className=home?'episode-card':'download-area';
  const insert=id=>window.PI.addEpisodeVideo(parent,id,'Livro & autor');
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
  const [trigger]=t.parent.children;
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
  t.parent.children[0].click();
  assert.equal(t.audio.paused,true);
  t.body.children[0].children[2].children[1].click();
  assert.equal(t.location.href,'./episodios/'+pageId+'/');
  assert.equal(t.body.children.length,0);
});
test('Sair da página e abrir no Spotify removem o leitor',()=>{
  const t=fixture();
  t.insert(pageId);
  const [trigger]=t.parent.children;
  trigger.click();
  t.window.dispatchEvent(new Event('pagehide'));
  assert.equal(t.body.children.length,0);
  trigger.click();
  t.body.children[0].children[2].children[0].click();
  assert.equal(t.body.children.length,0);
});
