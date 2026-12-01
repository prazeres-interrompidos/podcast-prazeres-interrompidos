const assert = require('node:assert/strict');
const test = require('node:test');
const {latestEdition, coverURL, editionLabel} = require('./latest-magazine.js');
const edition = (id, extra = {}) => ({id, number:'01', month:'novembro 2026', released:true, cover:'covers/example.svg', ...extra});

test('a última edição depende da data, sem depender da ordem do catálogo', () => {
  const current = edition('2027-01');
  assert.equal(latestEdition({version:1, editions:[edition('2026-10'), current, edition('2026-11')]}), current);
});
test('uma capa antecipada não substitui a última revista publicada', () => {
  const current = edition('2026-11');
  assert.equal(latestEdition({version:1, editions:[edition('2026-12', {released:false,coverReleased:true}), current]}), current);
});
test('ignora datas inválidas, capas em falta e endereços não seguros', () => {
  const current = edition('2026-11');
  assert.equal(latestEdition({version:1, editions:[edition('2026-13'),edition('2027-01',{cover:''}),edition('2027-02',{cover:'javascript:alert(1)'}),current]}),current);
  assert.equal(latestEdition({version:1,editions:[]}),null);
  assert.equal(latestEdition({version:2,editions:[current]}),null);
});
test('mantém a revisão das capas e resolve caminhos relativos', () => {
  assert.equal(coverURL(edition('2026-10',{cover:'covers/example.svg?v=revision'})), 'https://prazeres-interrompidos.github.io/revista-prazeres-interrompidos/covers/example.svg?v=revision');
});
test('a identificação mantém o número zero e o formato escolhido', () => {
  assert.equal(editionLabel(edition('2026-10',{number:'00',month:'outubro 2026'})), 'N.º 0 • OUTUBRO 2026');
  assert.equal(editionLabel(edition('2026-11')), 'N.º 1 • NOVEMBRO 2026');
});
