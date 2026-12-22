const test = require('node:test');
const assert = require('node:assert/strict');

const modelo = () => import('../src/renderer/jsonModelo.mjs');

test('esJson solo acepta la extensión .json', async () => {
  const { esJson } = await modelo();
  assert.equal(esJson('config.json'), true);
  assert.equal(esJson('C:\\datos\\API.JSON'), true);
  assert.equal(esJson('nota.md'), false);
  assert.equal(esJson('dibujo.excalidraw.md'), false);
  assert.equal(esJson('datos.json.bak'), false);
  assert.equal(esJson(null), false);
});

test('rutaDe separa claves, índices y claves que no son identificadores', async () => {
  const { rutaDe } = await modelo();
  assert.equal(rutaDe([]), '$');
  assert.equal(rutaDe(['a', 'b']), '$.a.b');
  assert.equal(rutaDe(['lista', 0, 'x']), '$.lista[0].x');
  assert.equal(rutaDe(['con espacio', 'a"b']), '$["con espacio"]["a\\"b"]');
  assert.equal(rutaDe(['1clave']), '$["1clave"]');
});

test('analizar devuelve el valor o el error con su línea y columna', async () => {
  const { analizar } = await modelo();
  assert.deepEqual(analizar('{"a":[1,2]}'), { ok: true, valor: { a: [1, 2] } });
  const mal = analizar('{\n  "a": 1,\n  "b": }\n');
  assert.equal(mal.ok, false);
  assert.equal(mal.linea, 3);
  assert.ok(mal.columna >= 1);
  assert.equal(analizar('   ').ok, false);
});

test('formatear aplica sangría de dos espacios y termina en salto de línea', async () => {
  const { formatear } = await modelo();
  const r = formatear('{"a":1,"b":[true,null]}');
  assert.equal(r.ok, true);
  assert.equal(r.texto, '{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ]\n}\n');
});

test('formatear no toca el texto si es inválido o si hay enteros que perderían precisión', async () => {
  const { formatear } = await modelo();
  assert.equal(formatear('{"a":').ok, false);
  const grande = formatear('{"id": 12345678901234567890}');
  assert.equal(grande.ok, false);
  assert.match(grande.error, /precisión/);
  // Una cadena con muchas cifras no es un número.
  assert.equal(formatear('{"id": "12345678901234567890"}').ok, true);
  assert.equal(formatear('{"x": 1.5e300}').ok, true);
});

test('buscar devuelve coincidencias y sus ascendientes, en claves y en valores', async () => {
  const { buscar } = await modelo();
  const v = { servidor: { host: 'plumd.local', puerto: 8080 }, otros: [{ nombre: 'Host B' }] };
  const r = buscar(v, 'host');
  assert.deepEqual([...r.coinciden].sort(), ['$.otros[0].nombre', '$.servidor.host']);
  assert.ok(r.visibles.has('$'));
  assert.ok(r.visibles.has('$.servidor'));
  assert.ok(r.visibles.has('$.otros'));
  assert.ok(!r.visibles.has('$.servidor.puerto'));
  assert.equal(buscar(v, '  '), null);
  assert.deepEqual([...buscar(v, '8080').coinciden], ['$.servidor.puerto']);
});

test('resumen y tipoDe', async () => {
  const { resumen, tipoDe } = await modelo();
  assert.equal(resumen([1, 2, 3]), '[3]');
  assert.equal(resumen({ a: 1 }), '{1}');
  assert.equal(resumen('x'), '');
  assert.deepEqual([null, [], {}, 's', 1, false].map(tipoDe), ['nulo', 'lista', 'objeto', 'cadena', 'numero', 'booleano']);
});

test('un BOM inicial no impide leer el JSON', async () => {
  const { analizar, formatear } = await modelo();
  assert.deepEqual(analizar('\ufeff{"a":1}'), { ok: true, valor: { a: 1 } });
  assert.equal(formatear('\ufeff{"a":1}').ok, true);
  assert.equal(analizar('\ufeff{\n"a": }').linea, 2);
});
