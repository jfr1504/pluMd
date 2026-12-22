// Lógica pura del visor de JSON (sin DOM): detección, análisis con posición del error, formateo,
// rutas de acceso a un valor y búsqueda. La vista en árbol vive en jsonView.js.

export const esJson = (nombre) => /\.json$/i.test(nombre || '');

export const tipoDe = (v) => {
  if (v === null) return 'nulo';
  if (Array.isArray(v)) return 'lista';
  const t = typeof v;
  return t === 'object' ? 'objeto' : t === 'string' ? 'cadena' : t === 'number' ? 'numero' : 'booleano';
};

const esContenedor = (v) => v !== null && typeof v === 'object';
const IDENT = /^[A-Za-z_$][\w$]*$/;

// Ruta tipo JSONPath: $.a.b[0]["clave con espacios"]. `segmentos` mezcla cadenas (claves) y números (índices).
export function rutaDe(segmentos) {
  let r = '$';
  for (const s of segmentos) {
    if (typeof s === 'number') r += `[${s}]`;
    else r += IDENT.test(s) ? `.${s}` : `[${JSON.stringify(s)}]`;
  }
  return r;
}

// Línea y columna (desde 1) de una posición del texto.
function lineaColumna(texto, pos) {
  const antes = texto.slice(0, pos);
  const linea = antes.split('\n').length;
  return { linea, columna: pos - (antes.lastIndexOf('\n') + 1) + 1 };
}

// Posición (índice) del primer error de sintaxis, o -1 si el texto es JSON válido. Solo se usa cuando el mensaje
// de JSON.parse no trae posición (V8 a veces solo cita un fragmento del texto).
function posicionError(t) {
  let i = 0;
  const ws = () => { while (i < t.length && ' \t\n\r'.includes(t[i])) i++; };
  const cadena = () => {
    i++;
    while (i < t.length) {
      const c = t[i];
      if (c === '"') { i++; return true; }
      if (c === '\\') i++;
      else if (c < ' ') return false;
      i++;
    }
    return false;
  };
  const valor = () => {
    ws();
    const c = t[i];
    if (c === '"') return cadena();
    if (c === '{' || c === '[') {
      const cierra = c === '{' ? '}' : ']';
      i++; ws();
      if (t[i] === cierra) { i++; return true; }
      for (;;) {
        ws();
        if (c === '{') {
          if (t[i] !== '"' || !cadena()) return false;
          ws();
          if (t[i] !== ':') return false;
          i++;
        }
        if (!valor()) return false;
        ws();
        if (t[i] === ',') { i++; continue; }
        if (t[i] === cierra) { i++; return true; }
        return false;
      }
    }
    const lit = /^(true|false|null|-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?)/.exec(t.slice(i, i + 400));
    if (!lit) return false;
    i += lit[0].length;
    return true;
  };
  if (!valor()) return i;
  ws();
  return i < t.length ? i : -1;
}

// Intenta leer el texto como JSON. Si falla, devuelve el mensaje y, cuando se puede saber, línea y columna.
export function analizar(texto) {
  // Muchos JSON de Windows empiezan con BOM (U+FEFF), que JSON.parse no admite.
  const bom = texto.charCodeAt(0) === 0xfeff ? 1 : 0;
  if (bom) {
    const r = analizar(texto.slice(1));
    return r.ok || r.columna === null ? r : { ...r, columna: r.linea === 1 ? r.columna + 1 : r.columna };
  }
  if (!texto.trim()) return { ok: false, error: 'El documento está vacío.', linea: null, columna: null };
  try {
    return { ok: true, valor: JSON.parse(texto) };
  } catch (e) {
    const msg = String(e.message || e);
    let linea = null;
    let columna = null;
    const lc = msg.match(/line (\d+) column (\d+)/i);
    const pos = msg.match(/position (\d+)/i);
    if (lc) { linea = +lc[1]; columna = +lc[2]; }
    else if (pos) ({ linea, columna } = lineaColumna(texto, +pos[1]));
    else {
      const p = posicionError(texto);
      if (p >= 0) ({ linea, columna } = lineaColumna(texto, Math.min(p, texto.length)));
    }
    return { ok: false, error: msg, linea, columna };
  }
}

// Texto con sangría. Los números enteros que no caben en un double (más de 15 cifras) perderían precisión
// al pasar por JSON.parse, así que en ese caso no se reescribe nada y se avisa.
export function formatear(texto, sangria = 2) {
  const r = analizar(texto);
  if (!r.ok) return { ok: false, error: r.error, linea: r.linea, columna: r.columna };
  const sinCadenas = texto.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  if (/(?<![\d.eE+-])-?\d{16,}(?![\d.eE])/.test(sinCadenas)) {
    return { ok: false, error: 'Hay números enteros de más de 15 cifras: al formatear perderían precisión. No se ha modificado el texto.' };
  }
  return { ok: true, texto: `${JSON.stringify(r.valor, null, sangria)}\n` };
}

// Hijos de un contenedor como [clave|índice, valor].
export const hijosDe = (v) => (Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v));

export function resumen(v) {
  if (Array.isArray(v)) return `[${v.length}]`;
  if (esContenedor(v)) return `{${Object.keys(v).length}}`;
  return '';
}

// Busca `consulta` (sin distinguir mayúsculas) en claves y en valores simples. Devuelve el conjunto de rutas que
// hay que mostrar (las coincidencias y todos sus ascendientes) y el de las propias coincidencias. null si no hay consulta.
export function buscar(valor, consulta) {
  const q = (consulta || '').trim().toLowerCase();
  if (!q) return null;
  const visibles = new Set();
  const coinciden = new Set();
  const rec = (v, segs, clave) => {
    const ruta = rutaDe(segs);
    let hit = clave !== null && String(clave).toLowerCase().includes(q);
    if (!esContenedor(v) && String(v).toLowerCase().includes(q)) hit = true;
    let hijoHit = false;
    if (esContenedor(v)) for (const [k, x] of hijosDe(v)) hijoHit = rec(x, [...segs, k], k) || hijoHit;
    if (hit) coinciden.add(ruta);
    if (hit || hijoHit) visibles.add(ruta);
    return hit || hijoHit;
  };
  rec(valor, [], null);
  return { visibles, coinciden };
}
