// Vista dividida: altura equivalente en el otro panel para un mismo punto del texto.
// Un bloque es { from, to, top, height }: el rango del texto que ocupa y su posición vertical en el documento.
// Se busca el punto del texto que hay a la altura `y` del panel de origen y se devuelve la altura que ocupa ese
// mismo punto en el panel de destino. Así los títulos, las tablas y los bloques de código quedan enfrentados
// aunque midan distinto en Código y en Lectura. `bloqueEn(pos)` devuelve el bloque del destino que contiene `pos`.
const entre01 = (n) => Math.min(1, Math.max(0, n));

function alturaEquivalente(y, origen, bloqueEn) {
  const fraccion = origen.height > 0 ? entre01((y - origen.top) / origen.height) : 0;
  const pos = origen.from + fraccion * (origen.to - origen.from);
  const destino = bloqueEn(Math.floor(pos));
  const largo = destino.to - destino.from;
  const enDestino = largo > 0 ? entre01((pos - destino.from) / largo) : 0;
  return destino.top + enDestino * destino.height;
}

module.exports = { alturaEquivalente };
