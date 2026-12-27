const test=require("node:test");
const assert=require("node:assert/strict");
const {lisbonDay,selectBook,urls}=require("./daily-book.js");
const roster=require("./daily-books.json");
test("Um livro por dia, à meia-noite de Lisboa",()=>{
  assert.equal(selectBook(roster,new Date("2026-12-27T18:00:00Z")).id,"civilizacao");
  assert.equal(selectBook(roster,new Date("2026-12-27T23:59:59Z")).id,"civilizacao");
  assert.equal(selectBook(roster,new Date("2026-12-28T00:00:00Z")).id,roster.books[1].id);
  assert.equal(lisbonDay(new Date("2027-07-01T23:00:00Z")),"2027-07-02");
});
test("A rotação visita os mil livros uma única vez",()=>{
 const shown=new Set();
 for(let i=0;i<roster.books.length;i++){
  const b=selectBook(roster,new Date(Date.parse("2026-12-27T12:00:00Z")+i*86400000));
  assert.ok(!shown.has(b.id)); shown.add(b.id);
 }
 assert.equal(shown.size,1000);
 assert.equal(selectBook(roster,new Date(Date.parse("2026-12-27T12:00:00Z")+1000*86400000)).id,"civilizacao");
});
test("Capa e leitor preservam o alojamento de cada livro",()=>{
 for(const b of roster.books){
  const u=urls(b);
  const domain=b.hosting==="cloudflare"?"biblioteca-universal-prazeres-interrompidos.pages.dev":"prazeres-interrompidos.github.io";
  assert.equal(new URL(u.cover).hostname,domain);
  assert.equal(new URL(u.reader).hostname,domain);
  assert.ok(u.cover.endsWith("/"+b.id+"/cover.jpg"));
  assert.ok(u.reader.endsWith("/"+b.id+"/"));
 }
});
