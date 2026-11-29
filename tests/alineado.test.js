const test = require('node:test');
const assert = require('node:assert/strict');
const { alturaEquivalente } = require('../src/main/alineado');

const bloque = (from, to, top, height) => ({ from, to, top, height });
// Destino con tres líneas: un título alto (0-10), una línea normal (11-20) y otra (21-30).
const destino = [bloque(0, 10, 0, 60), bloque(11, 20, 60, 24), bloque(21, 30, 84, 24)];
const en = (pos) => destino.find((b) => pos >= b.from && pos <= b.to) ?? destino[destino.length - 1];

test('una línea del origen cae en la misma línea del destino, aunque mida distinto', () => {
  const origen = bloque(0, 10, 0, 24); // "# Título" en Código: 24 px; en Lectura: 60 px
  assert.equal(alturaEquivalente(0, origen, en), 0);
  assert.equal(alturaEquivalente(12, origen, en), 30); // la mitad del título
  assert.equal(alturaEquivalente(24, origen, en), 60); // el borde inferior es el principio de la línea siguiente
});

test('conserva la fracción dentro de la línea', () => {
  const origen = bloque(11, 20, 24, 24);
  assert.equal(alturaEquivalente(36, origen, en), 72); // mitad de la línea: 60 + 12
});

test('un bloque del origen que abarca varias líneas se reparte por posición en el texto', () => {
  const tabla = bloque(11, 30, 24, 100); // en Lectura una tabla única; en Código son dos líneas
  const altura = alturaEquivalente(24 + 50, tabla, en); // mitad de la tabla: posición 20.5
  assert.ok(altura >= 60 && altura <= 108);
});

test('con alturas fuera del bloque no se sale de él', () => {
  const origen = bloque(0, 10, 0, 24);
  assert.equal(alturaEquivalente(-20, origen, en), 0);
  assert.equal(alturaEquivalente(500, origen, en), 60);
});

test('un bloque sin altura ni texto no produce NaN', () => {
  const vacio = bloque(5, 5, 10, 0);
  const b = bloque(5, 5, 7, 0);
  assert.equal(alturaEquivalente(10, vacio, () => b), 7);
});
