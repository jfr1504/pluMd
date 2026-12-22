import { analizar, hijosDe, resumen, rutaDe, tipoDe, buscar } from './jsonModelo.mjs';

// Panel de solo lectura con el JSON en árbol: se pliega por nodos, se busca en claves y valores y un clic en un
// nodo copia su ruta. Se pinta en el contenedor de la vista dividida. El árbol se rehace (con pausa) al editar el
// texto, conservando los nodos que el usuario había abierto o cerrado.
const PAUSA_MS = 250;
const PROFUNDIDAD_INICIAL = 2; // niveles abiertos al principio (la raíz cuenta como el 0)
const MAX_HIJOS = 500; // un contenedor muestra de golpe como máximo estos elementos; el resto, bajo «Mostrar más»

const el = (tag, cls, texto) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto !== undefined) e.textContent = texto;
  return e;
};

export function createJsonView({ container, main, onCopy, onGoto, onFormat }) {
  let abierto = false;
  let temporizador = null;
  let valor = null; // último JSON válido
  let consulta = '';
  let filtro = null; // resultado de buscar(), o null
  const plegados = new Set(); // rutas que el usuario ha cerrado
  const desplegados = new Set(); // rutas que el usuario ha abierto (por debajo de la profundidad inicial)

  const barra = el('div', 'jt-bar');
  const buscador = el('input', 'jt-search');
  buscador.type = 'search';
  buscador.placeholder = 'Buscar clave o valor';
  buscador.setAttribute('aria-label', 'Buscar en el JSON');
  const btnAbrir = el('button', 'jt-btn', 'Expandir');
  const btnCerrar = el('button', 'jt-btn', 'Contraer');
  btnAbrir.title = 'Expandir todos los nodos';
  btnCerrar.title = 'Contraer todos los nodos';
  const btnFormato = el('button', 'jt-btn', 'Formatear');
  btnFormato.title = 'Reescribir el texto con sangría de dos espacios';
  barra.append(buscador, btnAbrir, btnCerrar, btnFormato);
  const cuerpo = el('div', 'jt-body');
  const wrap = el('div', 'jt');
  wrap.append(barra, cuerpo);

  const estaAbierto = (ruta, profundidad) => {
    if (filtro) return filtro.visibles.has(ruta);
    if (plegados.has(ruta)) return false;
    return profundidad < PROFUNDIDAD_INICIAL || desplegados.has(ruta);
  };

  function nodo(clave, v, segs, profundidad) {
    const ruta = rutaDe(segs);
    const fila = el('div', 'jt-row');
    fila.style.paddingLeft = `${profundidad * 16 + 4}px`;
    const contenedor = v !== null && typeof v === 'object';
    const caja = el('div', 'jt-node');

    const flecha = el('span', 'jt-arrow', contenedor ? '▸' : '');
    fila.append(flecha);
    if (clave !== null) {
      const k = el('span', 'jt-key', typeof clave === 'number' ? String(clave) : clave);
      if (filtro?.coinciden.has(ruta) && String(clave).toLowerCase().includes(consulta.trim().toLowerCase())) k.classList.add('jt-hit');
      fila.append(k, el('span', 'jt-sep', ':'));
    }
    if (contenedor) {
      fila.append(el('span', 'jt-sum', resumen(v)));
    } else {
      const t = tipoDe(v);
      const s = el('span', `jt-val jt-${t}`, t === 'cadena' ? JSON.stringify(v) : String(v));
      if (filtro?.coinciden.has(ruta) && String(v).toLowerCase().includes(consulta.trim().toLowerCase())) s.classList.add('jt-hit');
      fila.append(s);
    }
    fila.title = `${ruta}\nClic: copiar la ruta`;
    caja.append(fila);

    if (contenedor) {
      const hijos = el('div', 'jt-children');
      caja.append(hijos);
      let pintado = false;
      const pintar = () => {
        if (pintado) return;
        pintado = true;
        const lista = hijosDe(v);
        const visibles = filtro ? lista.filter(([k]) => filtro.visibles.has(rutaDe([...segs, k]))) : lista;
        const pinta = (desde) => {
          for (const [k, x] of visibles.slice(desde, desde + MAX_HIJOS)) hijos.append(nodo(k, x, [...segs, k], profundidad + 1));
          if (visibles.length > desde + MAX_HIJOS) {
            const mas = el('button', 'jt-more', `Mostrar más (${visibles.length - desde - MAX_HIJOS})`);
            mas.style.marginLeft = `${(profundidad + 1) * 16 + 4}px`;
            mas.addEventListener('click', () => { mas.remove(); pinta(desde + MAX_HIJOS); });
            hijos.append(mas);
          }
        };
        pinta(0);
      };
      const fijar = (abre) => {
        caja.classList.toggle('jt-open', abre);
        flecha.textContent = abre ? '▾' : '▸';
        hijos.hidden = !abre;
        if (abre) pintar();
      };
      fijar(estaAbierto(ruta, profundidad));
      flecha.addEventListener('click', (e) => {
        e.stopPropagation();
        const abre = !caja.classList.contains('jt-open');
        if (abre) { plegados.delete(ruta); desplegados.add(ruta); } else { desplegados.delete(ruta); plegados.add(ruta); }
        fijar(abre);
      });
      fila.addEventListener('dblclick', () => flecha.click());
    }
    fila.addEventListener('click', () => onCopy?.(ruta));
    return caja;
  }

  function pintar() {
    cuerpo.textContent = '';
    if (valor === undefined) return;
    filtro = buscar(valor, consulta);
    if (filtro && !filtro.visibles.size) {
      cuerpo.append(el('div', 'jt-msg', 'Sin coincidencias.'));
      return;
    }
    cuerpo.append(nodo(null, valor, [], 0));
  }

  function error(r) {
    cuerpo.textContent = '';
    const caja = el('div', 'jt-error');
    caja.append(el('div', 'jt-error-title', 'JSON no válido'));
    caja.append(el('div', 'jt-error-msg', r.error));
    if (r.linea) {
      const ir = el('button', 'jt-btn', `Ir a la línea ${r.linea}, columna ${r.columna}`);
      ir.addEventListener('click', () => onGoto?.(r.linea, r.columna));
      caja.append(ir);
    }
    cuerpo.append(caja);
  }

  function refrescar(texto) {
    const r = analizar(texto);
    if (!r.ok) { valor = undefined; return error(r); }
    valor = r.valor;
    pintar();
  }

  btnFormato.addEventListener('click', () => onFormat?.());
  buscador.addEventListener('input', () => { consulta = buscador.value; if (valor !== undefined) pintar(); });
  // Marca en `destino` la ruta de cada contenedor de `v` (la raíz solo si `conRaiz`).
  function marcar(v, segs, destino, conRaiz) {
    if (v === null || typeof v !== 'object') return;
    if (conRaiz || segs.length) destino.add(rutaDe(segs));
    for (const [k, x] of hijosDe(v)) marcar(x, [...segs, k], destino, conRaiz);
  }
  btnAbrir.addEventListener('click', () => {
    if (valor === undefined) return;
    plegados.clear(); marcar(valor, [], desplegados, true); pintar();
  });
  btnCerrar.addEventListener('click', () => {
    if (valor === undefined) return;
    desplegados.clear(); plegados.clear(); marcar(valor, [], plegados, false); pintar();
  });

  return {
    isOpen: () => abierto,
    open(texto) {
      if (!abierto) {
        abierto = true;
        container.hidden = false;
        container.textContent = '';
        container.append(wrap);
        main.classList.add('split');
      }
      plegados.clear();
      desplegados.clear();
      refrescar(texto());
    },
    // `texto` es una función: así no se convierte el documento a cadena en cada pulsación.
    update(texto) {
      if (!abierto) return;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => refrescar(texto()), PAUSA_MS);
    },
    close() {
      if (!abierto) return;
      clearTimeout(temporizador);
      abierto = false;
      container.hidden = true;
      container.textContent = '';
      main.classList.remove('split');
    },
  };
}
