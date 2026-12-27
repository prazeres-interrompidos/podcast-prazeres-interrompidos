"use strict";
(function () {
  const HOST = {
    github: "https://prazeres-interrompidos.github.io/biblioteca-universal-prazeres-interrompidos/classicos/",
    cloudflare: "https://biblioteca-universal-prazeres-interrompidos.pages.dev/classicos/"
  };
  function lisbonDay(now) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(now).filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));
    return p.year+"-"+p.month+"-"+p.day;
  }
  function selectBook(roster, now) {
    const day = lisbonDay(now);
    const offset = Math.max(0, Math.round((Date.parse(day+"T00:00:00Z")-Date.parse(roster.start+"T00:00:00Z"))/86400000));
    return roster.books[offset % roster.books.length];
  }
  function urls(book) {
    if (!book || !HOST[book.hosting] || !/^[a-z0-9][a-z0-9-]*$/.test(book.id)) throw new Error("Livro inválido");
    const base=HOST[book.hosting];
    return {reader:base+"livros/"+book.id+"/",cover:base+"books/"+book.id+"/cover.jpg",thumb:base+"books/"+book.id+"/thumb.jpg"};
  }
  if (typeof module!=="undefined" && module.exports) { module.exports={lisbonDay,selectBook,urls}; return; }
  const card=document.querySelector("[data-daily-book]");
  if (!card) return;
  const script=document.currentScript;
  const rosterURL=new URL("daily-books.json",script.src);
  rosterURL.search=new URL(script.src).search;
  const cover=card.querySelector("[data-daily-cover]");
  const link=card.querySelector("[data-daily-link]");
  const caption=card.querySelector("[data-daily-caption]");
  const applyBook = (book) => {
    const u=urls(book);
    if(card.dataset.bookId===book.id && [u.cover,u.thumb].includes(cover.getAttribute("src"))) {
      if(cover.getAttribute("src")===u.cover) {
        cover.onerror=()=>{cover.onerror=null;cover.src=u.thumb;};
        if(cover.complete && cover.naturalWidth===0) cover.onerror();
      }
      return;
    }
    card.dataset.bookId=book.id;
    link.href=u.reader;
    link.setAttribute("aria-label","Ler "+book.title+", de "+book.author+" (abre num novo separador)");
    cover.alt="Capa de "+book.title+", de "+book.author;
    caption.textContent=book.title+" · "+book.author;
    cover.onerror=()=>{cover.onerror=null;cover.src=u.thumb;};
    cover.src=u.cover;
  };
  // If the JSON is temporarily unavailable, the build's fully linked book remains valid.
  fetch(rosterURL).then(r=>{if(!r.ok)throw new Error("Catálogo indisponível");return r.json();}).then(roster=>{
    if(!Array.isArray(roster.books)||!roster.books.length)return;
    const update=()=>{try{applyBook(selectBook(roster,new Date()));}catch(e){console.warn("Livro do dia:",e);}};
    update();
    setInterval(update,60000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)update();});
  }).catch(()=>{});
})();
