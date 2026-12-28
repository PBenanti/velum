// La versione deve coincidere ovunque, e il service worker deve conoscere tutti i file dell'app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { VERSIONE, DATA, NOVITA, confronta } from '../js/versione.js';

const radice = new URL('..', import.meta.url).pathname;
const sw = readFileSync(radice + 'sw.js', 'utf8');

test('versione uguale in versione.js, version.json, sw.js e nelle novità', () => {
  const j = JSON.parse(readFileSync(radice + 'version.json', 'utf8'));
  assert.equal(j.versione, VERSIONE); assert.equal(j.data, DATA);
  assert.match(sw, new RegExp(`const VERSIONE = '${VERSIONE.replace(/\./g, '\\.')}'`));
  assert.equal(NOVITA[0].v, VERSIONE);
});

test('il service worker elenca file che esistono, e tutti i moduli', () => {
  const guscio = [...sw.match(/const GUSCIO = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const f of guscio) if (f !== './') assert.ok(existsSync(radice + f), `manca ${f}`);
  for (const f of readdirSync(radice + 'js')) assert.ok(guscio.includes('js/' + f), `js/${f} non è nel service worker`);
  assert.ok(!guscio.includes('version.json'));
});

test('confronto tra versioni', () => {
  assert.ok(confronta('0.4.0', '0.3.9') > 0); assert.ok(confronta('0.10.0', '0.9.0') > 0);
  assert.equal(confronta('1.0.0', '1.0.0'), 0); assert.ok(confronta('0.4.0', '0.4.1') < 0);
});
