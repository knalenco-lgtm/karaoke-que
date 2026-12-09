#!/usr/bin/env node
/**
 * Vaste test van het zoeken (fase 22.1 van de Showcomposer): de nummers die op 29 november 2026 niet te
 * vinden waren, met tikfouten. De zes die niet in de officiële CSV staan, staan hier als vaste regels,
 * zodat de test het zoeken zelf toetst en niet de inhoud van de catalogus.
 *   node scripts/test-zoek.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { maakZoeker, normalize } from '../lib/zoeken.ts';

const VAST = [
  ['c1', 'Tinto de Verano', 'Joey Nicolay', 'n'],
  ['c2', 'Lekker genieten', 'Mauric Dolstra', 'n'],
  ['c3', 'Ik wil naar Griekenland', 'Jannes', 'n'],
  ['c4', 'Dakterras', 'Swifty Official', 'n'],
  ['c5', 'De italiaan', 'Marianne Weber', 'n'],
  ['c6', 'Lijntje', 'Lil Kleine', 'cn'],
  ['6926', 'Y.M.C.A.', 'Village People', 'e', 1978],
  ['39141', 'YMCA', "Children's Chorus", ''],
  ['x1', 'Africa', 'Toto', 'e'],
  ['x2', 'Zoutelande', 'BLØF', 'n'],
  ['x3', "Don't Stop Me Now", 'Queen', 'e'],
  ['x4', 'So What', 'P!nk', 'e'],
  ['x5', 'Zomernacht in griekenland', 'Marco Schuitmaker', 'n'],
  ['x6', 'Amoreco', 'Tierry', ''],
  ['x7', '4m2', 'Johnny Hallyday', ''],
  ['x8', 'Lichtje Branden', 'Suzan & Freek', 'n'],
  ['x9', 'Maria', 'Hwasa', ''],
  ['x10', 'Maria', 'Blondie', 'e'],
];
const catalogus = existsSync('data/catalog.json') ? JSON.parse(readFileSync('data/catalog.json', 'utf8')) : [];
const ids = new Set(VAST.map((r) => r[0]));
const z = maakZoeker([...VAST, ...catalogus.filter((r) => !ids.has(r[0]))]);
const eerste = (q) => z.zoek(q)[0]?.titel;
const top = (q, n = 3) => z.zoek(q).slice(0, n).map((r) => r.titel);

test('een deel van de woorden mag ontbreken, onder de treffers met alle woorden', () => {
  const r = z.zoek('hit me baby one more time');
  if (catalogus.length) {
    assert.equal(r[0].titel, 'Hit Me Baby One More Time');
    assert.deepEqual([r[1].titel, r[1].artiest], ['...Baby One More Time', 'Britney Spears']);
  }
  // Twee woorden blijven streng: geen treffers op één woord.
  assert.ok(z.zoek('tinto xyzxyz').length === 0);
});

test('niet streng op spelfouten: op het gehoor gespeld en meer dan één fout', { skip: catalogus.length === 0 }, () => {
  const bij = (q, titel, n = 3) => assert.ok(top(q, n).includes(titel), `${q}: ${top(q, n).join(' | ')}`);
  bij('bohemian rapsodie', 'Bohemian Rhapsody');
  bij('bohemien rapsody', 'Bohemian Rhapsody');
  bij('swiet karoline', 'Sweet Caroline');
  bij('dansing kwien', 'Dancing Queen');
  bij('mr britside', 'Mr. Brightside');
  bij('livin on a preyer', "Livin' on a Prayer");
  bij('zij geloofd in mei', 'Zij gelooft in mij');
  bij('britny spears toxic', 'Toxic');
  bij('wonderwal oasis', 'Wonderwall');
  bij('hit me babie one more tyme', '...Baby One More Time');
});

test('normaliseren: hoofdletters, accenten, leestekens en losse letters', () => {
  assert.equal(normalize('Y.M.C.A.'), 'ymca');
  assert.equal(normalize('y m c a'), 'ymca');
  assert.equal(normalize('YMCA'), 'ymca');
  assert.equal(normalize('BLØF'), 'blof');
  assert.equal(normalize("Don’t Stop"), 'dont stop');
  assert.equal(normalize('Oya lélé'), 'oya lele');
});

test(`de lijst van 29 november (catalogus: ${z.grootte} nummers)`, () => {
  for (const q of ['tinto de verano', 'Tinto de', 'tinto verano', 'tinto de erano']) assert.equal(eerste(q), 'Tinto de Verano', q);
  for (const q of ['lekker genieten', 'lekker geniet', 'lekker geniete', 'leker genieten']) assert.equal(eerste(q), 'Lekker genieten', q);
  for (const q of ['ik wil naar griekenland', 'Ik wil naar griek', 'ik wil naar griekeland', 'jannes griekenland']) assert.equal(eerste(q), 'Ik wil naar Griekenland', q);
  assert.ok(top('griekeland').includes('Ik wil naar Griekenland'));
  for (const q of ['dakterras', 'Dakt', 'dak terras', 'dakteras']) assert.equal(eerste(q), 'Dakterras', q);
  for (const q of ['de italiaan', 'De iteliaan', 'italaan', 'italiaan marianne']) assert.equal(eerste(q), 'De italiaan', q);
  for (const q of ['lijntje', 'lijntje lil kleine', 'lil kleine lijntje', 'lijnte']) assert.equal(eerste(q), 'Lijntje', q);
  assert.equal(z.zoek('lijntje')[0].community, true);
});

test('Y.M.C.A. op alle manieren, Village People bovenaan', () => {
  for (const q of ['ymca', 'YMCA', 'Y.M.C.A.', 'Y.m.c.a', 'y m c a', 'ymca village people', 'Y.M.C']) {
    const r = z.zoek(q)[0];
    assert.equal(`${r.titel} ${r.artiest}`, 'Y.M.C.A. Village People', q);
  }
});

test('ook mis op 29 november: BLØF, Toto afrika, dont, P!nk', () => {
  assert.equal(z.zoek('blof')[0].artiest.toUpperCase(), 'BLØF');
  assert.equal(z.zoek('Blöf')[0].artiest.toUpperCase(), 'BLØF');
  assert.equal(eerste('toto afrika'), 'Africa');
  assert.ok(top('dont stop me now', 5).includes("Don't Stop Me Now"));
  assert.equal(normalize('P!nk'), 'pink');
  assert.equal(eerste('pink so what'), 'So What');
});

test('geen onzin: te kort geeft niets, en een exacte titel wint van een tikfout', () => {
  assert.deepEqual(z.zoek('a'), []);
  assert.equal(eerste('lichtje branden'), 'Lichtje Branden');
  assert.ok(z.zoek('maria').length >= 2);
  assert.equal(z.zoek('maria')[0].artiest !== 'Hwasa', true, 'Engels of Nederlands eerst bij gelijke stand');
});

test('snel genoeg op de hele catalogus', { skip: catalogus.length === 0 }, () => {
  for (const q of ['the', 'ik wil naar griekeland', 'y.m.c.a.', 'andre haze']) {
    const t = performance.now();
    z.zoek(q);
    const ms = performance.now() - t;
    assert.ok(ms < 400, `${q}: ${ms.toFixed(0)} ms`);
  }
});
