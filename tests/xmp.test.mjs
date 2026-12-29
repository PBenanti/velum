import test from 'node:test';
import assert from 'node:assert/strict';
import { leggiXmp, estraiXmp, unisci } from '../js/xmp.js';

const LIGHTROOM = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
 <rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmp:Rating="4" xmp:Label="Rosso">
  <dc:subject><rdf:Bag><rdf:li>Alaska</rdf:li><rdf:li>luce &amp; ombra</rdf:li><rdf:li>alaska</rdf:li></rdf:Bag></dc:subject>
 </rdf:Description></rdf:RDF></x:xmpmeta>`;

test('attributi di Lightroom: voto, etichetta in italiano, parole senza doppioni', () => {
  assert.deepEqual(leggiXmp(LIGHTROOM), { voto: 4, colore: 'rosso', parole: ['alaska', 'luce & ombra'] });
});
test('forma a elementi, etichetta in inglese, scartata', () => {
  assert.deepEqual(leggiXmp('<x:xmpmeta><rdf:RDF><rdf:Description><xmp:Rating>-1</xmp:Rating><xmp:Label>Purple</xmp:Label></rdf:Description></rdf:RDF></x:xmpmeta>'), { bandiera: -1, colore: 'viola' });
});
test('niente da leggere', () => {
  assert.equal(leggiXmp('<x:xmpmeta><rdf:RDF><rdf:Description xmp:Rating="0" xmp:Label="Da rivedere"/></rdf:RDF></x:xmpmeta>'), null);
  assert.equal(leggiXmp('testo qualunque'), null);
  assert.equal(leggiXmp(null), null);
});
test('pacchetto dentro un file', () => {
  const b = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE1, 0, 9]), Buffer.from('http://ns.adobe.com/xap/1.0/\0' + LIGHTROOM), Buffer.from([0xFF, 0xD9])]);
  assert.equal(leggiXmp(estraiXmp(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))).voto, 4);
  assert.equal(estraiXmp(new Uint8Array([1, 2, 3]).buffer), null);
});
test('unione: ciò che è già deciso in Velum non si tocca', () => {
  const meta = { voto: 2, bandiera: 0, colore: '', parole: [] };
  assert.deepEqual(unisci(meta, { voto: 5, colore: 'blu', parole: ['mare'] }), ['colore', 'parole']);
  assert.deepEqual(meta, { voto: 2, bandiera: 0, colore: 'blu', parole: ['mare'] });
});
