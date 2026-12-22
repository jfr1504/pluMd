import { EditorState, Compartment, Prec } from '@codemirror/state';
import { EditorView, keymap, drawSelection, lineNumbers, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, undo, redo, selectAll } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { json } from '@codemirror/lang-json';
import { searchKeymap, openSearchPanel } from '@codemirror/search';
import { livePreview, skipHiddenForward } from './livePreview.js';
import { tableField, tableCellAt } from './tables.js';
import { showMenu } from './contextmenu.js';
import { editorMenuItems, tableMenuItems, pluginItems } from './editorMenu.js';
import { codeLanguages, codeHighlight } from './highlight.js';
import { headingFolding, foldKeymap, foldAllHeadings, expandAll } from './folding.js';
import { setScope } from './colors.js';
import { applySkin, listSkins, getSkin, hasSkin } from './skins.js';
import { applyEstetica, listEsteticas } from './esteticas.js';
import { setBaseDir, dirname } from './images.js';
import {
  toggleWrap, setParagraphStyle, toggleList, toggleTaskList, changeIndent, insertRule, insertCodeBlock, exitCodeBlock,
  insertComment, insertFrontmatter, clearFormat, paragraphEnter, softBreak, exitEmptyListItem, clipCopy, clipPaste, formatState,
  insertTable, insertLink, insertImage, linkAt, normalizeUrl,
} from './commands.js';
import { askLink, askImage, askForm, openColors, showAbout, confirmBox, REPO_URL } from './dialogs.js';
import { createRibbon } from './ribbon.js';
import { createExplorer } from './explorer.js';
import { on, emit, items, removeItem, reportError, registerCommand, getCommand, executeCommand } from './plugins/registry.js';
import { blockField, refreshBlocks } from './plugins/blockRenderers.js';
import { initPlugins, startPlugins, reloadPlugins, failedCount } from './plugins/loader.js';
import { openPluginsDialog, openPalette } from './plugins/ui.js';
import { openQuickOpen } from './quickOpen.js';
import { initSidebarPanels } from './plugins/sidebar.js';
import { initStatusItems } from './plugins/statusbar.js';
import { slashMenu } from './slashMenu.js';
import { parseWikilinks } from '../main/wikilinks.js';
import { refrescar, olvidar, aDondeApunta } from './wikilinkIndex.js';
import { createBacklinks } from './backlinks.js';
import { createSplitView } from './splitView.js';
import { createJsonView } from './jsonView.js';
import { esJson, formatear } from './jsonModelo.mjs';
import { esExcalidraw, parseExcalidraw, serializeExcalidraw, ESCENA_VACIA } from './excalidrawModelo.mjs';
import { trasGuardar } from './guardado.mjs';
import * as dibujo from './drawView.js';

const $ = (id) => document.getElementById(id);
const scroller = () => document.querySelector('main');

const state = { mode: 'read', zoom: 100 };
const modeCompartment = new Compartment();
const pluginCompartment = new Compartment(); // extensiones de CodeMirror que aportan los plugins
const pluginExtensions = () => items('extensions').map((e) => e.ext);
let ribbon = null;
let explorer = null;
let backlinks = null;
let split = null; // vista dividida: Código a la izquierda, Lectura a la derecha
let arbolJson = null; // panel en árbol de los documentos .json (usa el mismo hueco que la vista dividida)
let modoAntesDeDividir = 'read';

// ---- Documentos abiertos (una pestaña por documento) ----
// Cada documento conserva su propio EditorState: texto, deshacer, selección y pliegues.
const docs = [];
let cur = null;
let nextId = 1;
let untitledCount = 0;
let lastText = null; // último documento de texto activo: destino de «Insertar en nota»
const AUTOSAVE_MS = 1500; // pausa tras el último cambio antes de guardar un dibujo solo

// Lectura: documento limpio (marcas ocultas), editable como en un procesador de textos.
// Código: el Markdown tal cual.
// Un .json siempre se ve como código: no tiene vista de Lectura.
const modeExtensions = (mode, d = cur) =>
  d && d.lang === 'json' ? [lineNumbers()]
    : mode === 'read' ? [livePreview({ reveal: false }), tableField, blockField] : [lineNumbers()];

// Enlace interno [[Nota]] bajo la posición, si lo hay.
function wikilinkAt(state, pos) {
  const l = state.doc.lineAt(pos);
  return parseWikilinks(l.text).find((w) => pos >= l.from + w.from && pos <= l.from + w.to) || null;
}

// Pone el cursor al principio de un título (# Título) o de una línea del documento activo.
function goToLine(n) {
  const l = view.state.doc.line(Math.max(1, Math.min(n, view.state.doc.lines)));
  view.dispatch({ selection: { anchor: l.from }, effects: EditorView.scrollIntoView(l.from, { y: 'start', yMargin: 24 }) });
  view.focus();
}
function goToHeading(title) {
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const want = norm(title);
  for (let n = 1; n <= view.state.doc.lines; n++) {
    const m = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(view.state.doc.line(n).text);
    if (m && norm(m[1]) === want) return goToLine(n);
  }
}

// Abre la nota a la que apunta un [[enlace]]; si no existe ofrece crearla junto al documento (o en la carpeta abierta).
async function openWikilink(w) {
  const desde = cur && cur.file ? cur.file : null;
  let dest = aDondeApunta(w.target, desde);
  if (!dest) {
    await refrescar(true);
    dest = aDondeApunta(w.target, desde);
  }
  if (!dest) return crearNota(w);
  await openFile(dest.path);
  if (w.heading) goToHeading(w.heading);
}
async function crearNota(w) {
  const root = explorer.getRoot();
  if (!root) return toast('Abre una carpeta para enlazar notas entre sí: [[…]] busca en la carpeta abierta.');
  if (/[\\/]/.test(w.target)) return toast(`No existe «${w.target}». Créala antes en el panel de carpetas.`);
  const ok = await confirmBox({ title: 'Crear nota', message: `No existe ninguna nota llamada «${w.target}». ¿Quieres crearla?`, okLabel: 'Crear' });
  if (!ok) return;
  const dir = cur && cur.file && insideDir(cur.file, root) ? dirname(cur.file) : root;
  const r = await window.api.fsCreate(dir, w.target);
  if (!r.ok) return toast(`No se pudo crear la nota: ${r.error}`);
  olvidar();
  explorer.refresh();
  await openFile(r.path);
}

// Ctrl+clic sobre un enlace lo abre (la ayuda emergente lo indica al pasar por encima).
const linkClicks = EditorView.domEventHandlers({
  click(e, v) {
    if (!(e.ctrlKey || e.metaKey)) return false;
    const pos = v.posAtCoords({ x: e.clientX, y: e.clientY });
    const w = pos == null ? null : wikilinkAt(v.state, pos);
    if (w) { openWikilink(w); return true; }
    const l = pos == null ? null : linkAt(v.state, pos);
    if (!l) return false;
    openLink(l.url);
    return true;
  },
});

// Pega la imagen del portapapeles en «imagenes/» junto al documento y deja el vínculo en el texto.
async function pasteImage(v) {
  if (!cur || !cur.file) return showBanner('Guarda el documento antes de pegar una imagen: se guarda en una carpeta «imagenes» junto a él.');
  let r;
  try {
    r = await window.api.pasteImage(cur.file);
  } catch (e) {
    return showBanner(`No se pudo pegar la imagen: ${e.message}`);
  }
  if (!r.ok) return;
  v.dispatch(v.state.replaceSelection(`![](${r.relative})`), { scrollIntoView: true, userEvent: 'input.paste' });
  toast(`Imagen guardada como ${r.relative}`);
}

// Ctrl+V con una imagen en el portapapeles (y sin texto): se guarda como fichero en vez de pegarse.
const imagePaste = EditorView.domEventHandlers({
  paste(e, v) {
    const t = e.clipboardData;
    if (!t || t.types.includes('text/plain')) return false;
    if (![...t.items].some((i) => i.kind === 'file' && i.type.startsWith('image/'))) return false;
    e.preventDefault();
    pasteImage(v);
    return true;
  },
});

// Web y correo van al navegador; una carpeta se abre en el Explorador; un .md se abre en una pestaña.
async function openLink(url) {
  // Destino entre ángulos, [txt](<ruta con espacios>): el nodo URL los incluye.
  const u = normalizeUrl(/^<.*>$/s.test(url) ? url.slice(1, -1) : url);
  if (/^(https?|mailto):/i.test(u)) return window.api.openExternal(u);
  if (u.startsWith('#')) return;
  const r = await window.api.openLocal(u, cur && cur.file ? dirname(cur.file) : null);
  if (r.kind === 'missing') toast(`No existe: ${r.path || url}`);
  else if (r.kind === 'file') {
    if (MD_RE.test(r.path)) openFile(r.path);
    else toast('Solo se abren carpetas y documentos Markdown desde un vínculo.');
  }
}

function endKey(v, extend) {
  const sel = v.state.selection.main;
  const pos = skipHiddenForward(v, v.moveToLineBoundary(sel, true).head);
  v.dispatch({ selection: extend ? { anchor: sel.anchor, head: pos } : { anchor: pos }, scrollIntoView: true });
  return true;
}

const askImageHere = (d) => askImage(d, () => cur && cur.file);

let countTimer = null;
function updateCount(s) {
  clearTimeout(countTimer);
  if (cur && cur.kind === 'draw') { $('wordcount').textContent = ''; return; }
  if (cur && cur.lang === 'json') { $('wordcount').textContent = `${s.doc.lines} ${s.doc.lines === 1 ? 'línea' : 'líneas'}`; return; }
  countTimer = setTimeout(() => {
    const n = (s.doc.toString().match(/\S+/g) || []).length;
    $('wordcount').textContent = `${n} ${n === 1 ? 'palabra' : 'palabras'}`;
  }, 200);
}

// Aviso de cambio de documento para los plugins, agrupado para no saturarlos al escribir.
let changedTimer = null;
function scheduleChanged() {
  clearTimeout(changedTimer);
  changedTimer = setTimeout(() => emit('document:changed', { path: cur?.file || null }), 300);
}

const comunes = [history(), drawSelection(), EditorView.lineWrapping];
// Compartimentos y aviso de cambios, comunes a todos los tipos de documento.
function finales() {
  return [
    modeCompartment.of(modeExtensions(state.mode, null)),
    pluginCompartment.of(pluginExtensions()),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && cur) {
        if (!cur.dirty) { cur.dirty = true; renderTabs(); }
        updateTitle();
        updateCount(u.state);
        scheduleChanged();
        split?.forward(u);
        if (cur.lang === 'json') arbolJson?.update(() => u.state.doc.toString());
      }
      if ((u.docChanged || u.selectionSet) && ribbon) ribbon.update(formatState(u.state));
    }),
  ];
}
const baseExtensions = [
  ...comunes,
  placeholder('Escribe aquí o abre un fichero .md (Ctrl+O)'),
  markdown({ base: markdownLanguage, codeLanguages }),
  codeHighlight,
  headingFolding,
  slashMenu(),
  // Con las marcas de formato ocultas, Fin e Intro dejan el cursor fuera del formato: así un Intro
  // al final de un texto en negrita no parte la negrita entre dos párrafos.
  Prec.highest(keymap.of([
    {
      key: 'Enter',
      run: (v) => {
        if (exitEmptyListItem(v)) return true;
        const s = v.state.selection.main;
        if (s.empty) {
          const p = skipHiddenForward(v, s.head);
          if (p !== s.head) v.dispatch({ selection: { anchor: p } });
        }
        if (state.mode === 'read' && paragraphEnter(v)) return true;
        return false; // sigue el Intro normal (continuar lista, etc.)
      },
    },
    { key: 'Shift-Enter', run: (v) => state.mode === 'read' && softBreak(v) },
    { key: 'End', run: (v) => endKey(v, false), shift: (v) => endKey(v, true) },
  ])),
  keymap.of([
    { key: 'Mod-b', run: (v) => (toggleWrap(v, '**'), true) },
    { key: 'Mod-i', run: (v) => (toggleWrap(v, '*'), true) },
    { key: 'Mod-u', run: (v) => (toggleWrap(v, '<u>', '</u>'), true) },
    { key: 'Mod-k', run: (v) => (insertLink(v, askLink), true) },
    { key: 'Mod-h', run: (v) => (openSearchPanel(v), true) },
    // Tab sangra los elementos de lista; en texto normal no hace nada (Markdown no tiene sangría de párrafo).
    { key: 'Tab', run: (v) => changeIndent(v, 1) || true },
    { key: 'Shift-Tab', run: (v) => changeIndent(v, -1) || true },
    { key: 'Mod-Enter', run: (v) => exitCodeBlock(v) },
    { key: 'ArrowDown', run: (v) => exitCodeBlock(v, true) },
    ...foldKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap,
  ]),
  linkClicks,
  imagePaste,
  ...finales(),
];
// Documentos .json: lenguaje JSON y sin nada propio de Markdown.
const jsonExtensions = [
  ...comunes,
  json(),
  codeHighlight,
  keymap.of([{ key: 'Mod-h', run: (v) => (openSearchPanel(v), true) }, ...defaultKeymap, ...historyKeymap, ...searchKeymap]),
  ...finales(),
];

// `draw` convierte el documento en un dibujo Excalidraw: { escena, antes, embebidos, latest, base }.
// Su estado de texto queda vacío y oculto; el contenido vive en la escena.
function newDocObj(file, content, mtimeMs, draw = null) {
  const lang = !draw && esJson(file) ? 'json' : null;
  return {
    lang,
    id: nextId++,
    file,
    mtimeMs,
    dirty: false,
    scroll: 0,
    untitled: file ? 0 : ++untitledCount,
    kind: draw ? 'draw' : 'text',
    draw,
    state: EditorState.create({ doc: draw ? '' : content, extensions: lang === 'json' ? jsonExtensions : baseExtensions }),
  };
}

const first = newDocObj(null, '', null);
docs.push(first);
cur = first;

const view = new EditorView({ parent: $('editor'), state: first.state });
split = createSplitView({ main: view, left: $('editor'), right: $('editor2') });
arbolJson = createJsonView({
  container: $('editor2'),
  main: scroller(),
  onCopy: (ruta) => {
    navigator.clipboard.writeText(ruta).then(() => toast(`Ruta copiada: ${ruta}`), () => toast('No se pudo copiar la ruta.', true));
  },
  onGoto: (linea, columna) => {
    const l = view.state.doc.line(Math.min(linea, view.state.doc.lines));
    view.dispatch({ selection: { anchor: Math.min(l.from + columna - 1, l.to) }, scrollIntoView: true });
    view.focus();
  },
  onFormat: () => {
    const r = formatear(view.state.doc.toString());
    if (!r.ok) return toast(`No se puede formatear: ${r.error}`, true);
    if (r.texto !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: r.texto } });
    toast('JSON formateado.');
  },
});

const docName = (d) => {
  if (d.file) return d.file.split(window.api.platform === 'win32' ? /[\\/]/ : /\//).pop();
  const base = d.kind === 'draw' ? 'Dibujo sin título' : 'Documento sin título';
  return d.untitled > 1 ? `${base} ${d.untitled}` : base;
};

function updateTitle() {
  if (!cur) {
    $('filename').textContent = '';
    $('dirty').hidden = true;
    window.api.setTitle('PluMd');
    return;
  }
  $('filename').textContent = docName(cur);
  $('dirty').hidden = !cur.dirty;
  window.api.setTitle(`${cur.dirty ? '● ' : ''}${docName(cur)} — PluMd`);
}

// Sin documentos abiertos: se oculta el editor y se ofrece crear uno nuevo o abrir un fichero.
function showNoDocs(on) {
  if (on) cerrarDividida();
  $('editor').hidden = on;
  if (on) $('draw').hidden = true;
  $('no-docs').hidden = !on;
  if (on) $('wordcount').textContent = '';
}

function showBanner(text, actions = [], sticky = false) {
  const b = $('banner');
  b.dataset.sticky = sticky ? '1' : '';
  b.innerHTML = '';
  b.append(text + ' ');
  for (const [label, fn] of actions) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.onclick = () => { b.hidden = true; fn(); };
    b.append(btn);
  }
  b.hidden = false;
}

// ---- Pestañas ----
function renderTabs() {
  const bar = $('doctabs');
  bar.textContent = '';
  for (const d of docs) {
    const t = document.createElement('div');
    t.className = 'dtab' + (d === cur ? ' active' : '');
    t.setAttribute('role', 'tab');
    t.title = d.file || docName(d);
    const name = document.createElement('span');
    name.className = 'dtab-name';
    name.textContent = docName(d);
    const dot = document.createElement('span');
    dot.className = 'dtab-dirty';
    dot.textContent = '●';
    dot.hidden = !d.dirty;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'dtab-close';
    close.title = 'Cerrar (Ctrl+W)';
    close.textContent = '×';
    t.append(name, dot, close);
    t.addEventListener('click', (e) => (e.target.closest('.dtab-close') ? closeDoc(d) : activate(d)));
    t.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); closeDoc(d); } });
    bar.append(t);
  }
  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'dtab-new';
  plus.title = 'Nuevo documento (Ctrl+N)';
  plus.textContent = '+';
  plus.addEventListener('click', () => newDoc());
  bar.append(plus);
  bar.querySelector('.dtab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// Fundido al cambiar de documento: la estética Folio lo anima con CSS (clase .folio-swap); con Clásica no hace nada.
function swapFade(el) {
  el.classList.remove('folio-swap');
  void el.offsetWidth; // reinicia la animación
  el.classList.add('folio-swap');
}

function activate(doc) {
  if (cur && cur !== doc && cur.kind !== 'draw') {
    cur.state = view.state;
    cur.scroll = scroller().scrollTop;
  }
  cur = doc;
  showNoDocs(false);
  const isDraw = doc.kind === 'draw';
  $('editor').hidden = isDraw;
  $('draw').hidden = !isDraw;
  ribbon?.setDrawContext(isDraw);
  document.body.classList.toggle('draw-active', isDraw);
  if (!isDraw) document.body.classList.remove('draw-zen');
  if (!isDraw) { lastText = doc; showZoom(state.zoom); }
  document.body.classList.toggle('json-active', doc.lang === 'json');
  // La carpeta base se fija antes de montar el estado para que las imágenes relativas se resuelvan bien.
  setBaseDir(doc.file ? dirname(doc.file) : null);
  view.setState(doc.state);
  swapFade($('editor'));
  const isJson = doc.lang === 'json';
  view.dispatch({ effects: modeCompartment.reconfigure(modeExtensions(state.mode, doc)) });
  applyPluginExtensions();
  if (split.isOpen()) (isDraw || isJson) ? cerrarDividida(true) : split.update(view.state.doc);
  // Un .json se abre con su árbol al lado (salvo que el usuario lo haya cerrado en ese documento).
  if (isJson && !doc.sinArbol) arbolJson.open(() => view.state.doc.toString());
  else arbolJson.close();
  $('editor').classList.toggle('source', state.mode === 'source');
  if (!$('banner').dataset.sticky) $('banner').hidden = true;
  renderTabs();
  updateTitle();
  updateCount(view.state);
  ribbon?.update(formatState(view.state));
  explorer?.setActive(doc.file);
  backlinks?.update(isDraw ? null : doc.file);
  if (isDraw) showDraw(doc);
  else {
    dibujo.ocultar();
    requestAnimationFrame(() => { scroller().scrollTop = doc.scroll; });
    view.focus();
  }
  emit('document:activated', { path: doc.file || null });
}

// Dibujo en pantalla. El aviso de cambio compara versiones de elementos: Excalidraw también avisa al mover
// el lienzo o cambiar el zoom, y eso no debe marcar el documento como modificado.
function showDraw(doc) {
  if (!doc.dirty) doc.draw.base = null;
  dibujo.mostrar($('draw'), doc, (elements, appState, files) => {
    const d = doc.draw;
    d.latest = { elements, appState, files };
    const sig = dibujo.firma(elements);
    if (d.base === null) d.base = sig;
    else if (sig !== d.base) {
      if (!doc.dirty) {
        doc.dirty = true;
        renderTabs();
        if (doc === cur) updateTitle();
      }
      if (autosaveOn() && doc.file) scheduleAutosave(doc);
    }
    if (doc === cur) {
      const m = dibujo.sincronizar(appState);
      ribbon.setActive({ 'draw-grid': m.rejilla, 'draw-zen': m.zen, 'draw-readonly': m.lectura });
      document.body.classList.toggle('draw-zen', m.zen);
      showZoom(m.zoom);
    }
  }).catch((e) => toast(`No se pudo abrir el dibujo: ${e.message}`, true));
}

// Texto que se escribe en disco: el del editor, o el .excalidraw.md de la escena si es un dibujo.
function contentOf(d) {
  if (d.kind !== 'draw') return view.state.doc.toString();
  const { latest, escena, antes, embebidos } = d.draw;
  return serializeExcalidraw({ antes, escena: latest ? dibujo.serializar(latest) : escena, embebidos });
}

// Firma del dibujo tal como lo recoge contentOf en ese instante (null si no se ha tocado).
const firmaDe = (d) => (d.kind === 'draw' && d.draw.latest ? dibujo.firma(d.draw.latest.elements) : null);

// Tras guardar, lo que se escribió pasa a ser la referencia para detectar cambios. Un trazo hecho mientras se
// escribía el fichero sigue pendiente: `escrita` se calcula antes de escribir, no al terminar.
function markSaved(d, escrita = firmaDe(d)) {
  if (escrita === null) {
    d.dirty = false;
    return;
  }
  const { base, dirty } = trasGuardar(escrita, firmaDe(d));
  d.draw.base = base;
  d.dirty = dirty;
}

// Aplica las extensiones de CodeMirror de los plugins activos al documento visible. Si alguna no es
// válida, se identifica de qué plugin es, se retira y se le cuenta como fallo, en lugar de dejar el
// editor roto o quitar las extensiones de los demás plugins.
function applyPluginExtensions() {
  const apply = () => view.dispatch({ effects: [pluginCompartment.reconfigure(pluginExtensions()), refreshBlocks.of(null)] });
  try {
    apply();
    return;
  } catch (e) {
    console.error('[plugins] extensión de editor no válida', e);
  }
  for (const entry of [...items('extensions')]) {
    try {
      EditorState.create({ extensions: [entry.ext] });
    } catch (err) {
      removeItem('extensions', entry);
      reportError(entry.owner, new Error(`Aportó una extensión del editor no válida (${err.message})`));
    }
  }
  try {
    apply();
  } catch {
    try { view.dispatch({ effects: [pluginCompartment.reconfigure([]), refreshBlocks.of(null)] }); } catch { /* sin extensiones */ }
    toast('Las extensiones de los plugins no son válidas y se han retirado. Revisa Ayuda > Administrar plugins.');
  }
}

function newDoc() {
  const d = newDocObj(null, '', null);
  docs.push(d);
  activate(d);
}

// Un dibujo nuevo se guarda desde el primer momento en la carpeta de dibujos (si el guardado automático está activo).
async function newDraw() {
  const d = newDocObj(null, '', null, { escena: ESCENA_VACIA(), antes: undefined, embebidos: null, latest: null, base: null, timer: null });
  docs.push(d);
  activate(d);
  if (autosaveOn()) await createInFolder(d);
}

// Nombre sugerido para un dibujo nuevo, como en Obsidian: «Dibujo 2026-11-02 23.40.33.excalidraw.md».
function drawFileName() {
  const n = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return `Dibujo ${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())} ${p(n.getHours())}.${p(n.getMinutes())}.${p(n.getSeconds())}.excalidraw.md`;
}

// Devuelve false si el usuario decidió no cerrar un documento con cambios sin guardar.
function closeDoc(d) {
  if (!d) return true;
  if (d.dirty && !confirm(`«${docName(d)}» tiene cambios sin guardar. ¿Cerrar sin guardar?`)) return false;
  if (d.draw) clearTimeout(d.draw.timer);
  const i = docs.indexOf(d);
  docs.splice(i, 1);
  emit('document:closed', { path: d.file || null });
  if (!docs.length) {
    // Se puede cerrar todo: no se abre otro documento solo. La numeración de «sin título» vuelve a empezar.
    cur = null;
    untitledCount = 0;
    dibujo.ocultar();
    showNoDocs(true);
    renderTabs();
    updateTitle();
    explorer?.setActive(null);
    ribbon?.update(formatState(view.state));
    return true;
  }
  if (d === cur) activate(docs[Math.min(i, docs.length - 1)]);
  else renderTabs();
  return true;
}

// Cierra varios documentos en orden; se detiene si el usuario cancela uno con cambios sin guardar.
function closeDocs(list) {
  for (const d of list) if (!closeDoc(d)) return;
}

async function openFile(path) {
  if (!path) return;
  const same = docs.find((d) => d.file && (window.api.platform === 'win32'
    ? d.file.toLowerCase() === path.toLowerCase()
    : d.file === path));
  if (same) return activate(same);
  try {
    const f = await window.api.readFile(path);
    let draw = null;
    if (esExcalidraw(f.path, f.content)) {
      try {
        draw = { ...parseExcalidraw(f.content), latest: null, base: null };
      } catch (e) {
        toast(`No se pudo leer el dibujo (${e.message}). Se abre como texto.`, true);
      }
    }
    const doc = newDocObj(f.path, f.content, f.mtimeMs, draw);
    // Un documento nuevo, vacío y sin tocar se reutiliza en vez de dejar una pestaña vacía.
    const pristine = !!cur && cur.kind !== 'draw' && !cur.file && !cur.dirty && view.state.doc.length === 0;
    if (pristine) docs[docs.indexOf(cur)] = doc;
    else docs.push(doc);
    if (pristine) cur = null;
    activate(doc);
    emit('document:opened', { path: doc.file });
  } catch (e) {
    showBanner(`No se pudo abrir el fichero: ${e.message}`);
  }
}

async function save(force = false, target = cur) {
  const d = target;
  if (!d) return;
  if (!d.file) return saveAs();
  const content = contentOf(d);
  const escrita = firmaDe(d);
  let r;
  try {
    r = await window.api.writeFile({ path: d.file, content, expectedMtimeMs: d.mtimeMs, force });
  } catch (e) {
    // El documento sigue marcado como no guardado.
    showBanner(`No se pudo guardar: ${e.message}`);
    return;
  }
  if (r.conflict) {
    showBanner('El fichero ha cambiado en disco desde que lo abriste.', [
      ['Sobrescribir', () => save(true, d)],
      ['Cancelar', () => {}],
    ]);
    return;
  }
  d.mtimeMs = r.mtimeMs;
  markSaved(d, escrita);
  if (d.dirty && d.kind === 'draw' && autosaveOn()) scheduleAutosave(d);
  renderTabs();
  if (d === cur) updateTitle();
  emit('document:saved', { path: d.file });
  if (d === cur) backlinks?.update(d.file);
}

async function saveAs() {
  const d = cur;
  if (!d) return;
  const content = contentOf(d);
  const escrita = firmaDe(d);
  const p = await window.api.saveAsDialog(d.file || (d.kind === 'draw' ? drawFileName() : 'sin-titulo.md'));
  if (!p) return;
  let r;
  try {
    r = await window.api.writeFile({ path: p, content, expectedMtimeMs: null, force: true });
  } catch (e) {
    showBanner(`No se pudo guardar: ${e.message}`);
    return;
  }
  d.file = p;
  d.mtimeMs = r.mtimeMs;
  markSaved(d, escrita);
  if (d === cur) setBaseDir(dirname(p));
  renderTabs();
  if (d === cur) { updateTitle(); explorer?.setActive(p); }
  explorer?.refresh();
}

// Vista dividida: pasa el editor a Código y muestra a la derecha el mismo texto en Lectura.
// Al cerrarla vuelve al modo que había (salvo que se cierre al elegir otro modo, o al pasar a un dibujo).
function cerrarDividida(volver = false) {
  if (!split || !split.isOpen()) return;
  split.close();
  ribbon?.setActive({ 'split-view': false });
  if (volver) setMode(modoAntesDeDividir);
}
function alternarDividida() {
  if (cur && cur.lang === 'json') {
    cur.sinArbol = arbolJson.isOpen();
    return cur.sinArbol ? arbolJson.close() : arbolJson.open(() => view.state.doc.toString());
  }
  if (split.isOpen()) return cerrarDividida(true);
  if (!cur || cur.kind === 'draw') return toast('La vista dividida es para documentos de texto, no para dibujos.');
  modoAntesDeDividir = state.mode;
  setMode('source');
  split.open(view.state.doc);
  ribbon.setActive({ 'split-view': true });
}

// Estética Folio: los cambios visuales de toda la ventana (modo, tema, aspecto) se hacen con un fundido.
// Sin Folio, con «reducir movimiento» o sin View Transitions se ejecuta directamente.
async function conTransicion(fn) {
  const root = document.documentElement;
  const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (root.dataset.estetica !== 'folio' || sinMovimiento || typeof document.startViewTransition !== 'function') return fn();
  try { await document.startViewTransition(fn).updateCallbackDone; } catch { /* transición cancelada: el cambio ya se aplicó */ }
}

function setMode(mode) {
  cerrarDividida(); // elegir Lectura o Código sale de la vista dividida
  state.mode = mode;
  conTransicion(() => {
    view.dispatch({ effects: modeCompartment.reconfigure(modeExtensions(mode, cur)) });
    $('editor').classList.toggle('source', mode === 'source');
  });
  ribbon.setActive({ 'mode-read': mode === 'read', 'mode-source': mode === 'source' });
  view.focus();
  emit('mode:changed', { mode });
}

// Aspecto = skin (forma) x modo (claro/oscuro). Los colores personalizados son de cada combinación.
function refreshAppearance() {
  const root = document.documentElement;
  const skin = root.dataset.skin || 'plumd';
  const theme = root.dataset.theme || 'light';
  setScope(skin, theme);
  dibujo.repintar();
  const active = { 'theme-light': theme === 'light', 'theme-dark': theme === 'dark' };
  for (const k of listSkins()) active[`skin-${k.id}`] = k.id === skin;
  for (const e of listEsteticas()) active[`estetica-${e.id}`] = e.id === (root.dataset.estetica || 'clasica');
  ribbon.setActive(active);
  // Los bloques que dibujan los plugins se repintan con el aspecto nuevo.
  view.dispatch({ effects: refreshBlocks.of(null) });
  emit('theme:changed', { skin, theme });
}
function chooseTheme(t) {
  conTransicion(() => {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('theme', t); } catch {}
    refreshAppearance();
  });
}
async function chooseEstetica(id) {
  await conTransicion(async () => {
    const applied = await applyEstetica(id);
    try { localStorage.setItem('estetica', applied); } catch {}
    refreshAppearance();
  });
}
async function chooseSkin(id) {
  await conTransicion(async () => {
    const applied = await applySkin(id);
    try { localStorage.setItem('skin', applied); } catch {}
    refreshAppearance();
  });
}
const appearanceLabel = () => {
  const root = document.documentElement;
  return `${getSkin(root.dataset.skin).name}, modo ${root.dataset.theme === 'dark' ? 'oscuro' : 'claro'}`;
};

// Siguiente nivel de zoom: pasos de 10 puntos en el texto, de un cuarto en el lienzo.
const zoomStep = (dir) => (cur && cur.kind === 'draw' ? dibujo.zoomActual() * (dir > 0 ? 1.25 : 0.8) : state.zoom + 10 * dir);

function showZoom(pct) {
  $('zoom').value = pct;
  $('zoomval').textContent = `${pct}%`;
}

// Con un dibujo activo el zoom es el del lienzo; el aviso de Excalidraw actualiza la barra de estado.
function setZoom(z) {
  if (cur && cur.kind === 'draw') return dibujo.zoom(Math.round(z));
  state.zoom = Math.max(50, Math.min(250, Math.round(z)));
  $('editor').style.setProperty('--zoom', state.zoom / 100);
  $('editor2').style.setProperty('--zoom', state.zoom / 100);
  $('zoom').value = state.zoom;
  $('zoomval').textContent = `${state.zoom}%`;
}

// ---- Comandos de la cinta ----
const commands = {
  // Archivo
  new: () => newDoc(),
  'new-draw': () => newDraw(),
  fullscreen: () => toggleFullscreen(),
  'draw-fit': () => dibujo.ajustar(),
  'draw-grid': () => dibujo.ponerModo('rejilla', !dibujo.verModos().rejilla),
  'draw-zen': () => dibujo.ponerModo('zen', !dibujo.verModos().zen),
  'draw-readonly': () => dibujo.ponerModo('lectura', !dibujo.verModos().lectura),
  'draw-export-png': () => drawExport('png'),
  'draw-export-svg': () => drawExport('svg'),
  'draw-insert': () => drawInsert(),
  'draw-autosave': () => toggleAutosave(),
  'draw-folder': () => pickDrawFolder(),
  open: async () => openFile(await window.api.openDialog()),
  save: () => save(),
  saveas: () => saveAs(),
  close: () => closeDoc(cur),
  'open-folder': () => explorer.openFolderDialog(),
  'toggle-sidebar': () => explorer.toggle(),
  about: async () => showAbout(await window.api.appInfo()),
  repo: () => window.api.openExternal(REPO_URL),
  // Portapapeles y edición
  undo: (v) => (undo(v), v.focus()),
  redo: (v) => (redo(v), v.focus()),
  paste: (v) => clipPaste(v, pasteImage),
  cut: (v) => clipCopy(v, true),
  copy: (v) => clipCopy(v, false),
  find: (v) => openSearchPanel(v),
  replace: (v) => openSearchPanel(v),
  selectall: (v) => (selectAll(v), v.focus()),
  // Fuente
  bold: (v) => toggleWrap(v, '**'),
  italic: (v) => toggleWrap(v, '*'),
  underline: (v) => toggleWrap(v, '<u>', '</u>'),
  strike: (v) => toggleWrap(v, '~~'),
  sub: (v) => toggleWrap(v, '<sub>', '</sub>'),
  sup: (v) => toggleWrap(v, '<sup>', '</sup>'),
  code: (v) => toggleWrap(v, '`'),
  clear: (v) => clearFormat(v),
  // Párrafo
  ul: (v) => toggleList(v, 'ul'),
  ol: (v) => toggleList(v, 'ol'),
  task: (v) => toggleTaskList(v),
  outdent: (v) => changeIndent(v, -1),
  indent: (v) => changeIndent(v, 1),
  rule: (v) => insertRule(v),
  // Insertar
  link: (v) => insertLink(v, askLink),
  image: (v) => insertImage(v, askImageHere),
  table: (v, a) => insertTable(v, a?.rows || 3, a?.cols || 3),
  codeblock: (v) => insertCodeBlock(v, ribbon.codeLang()),
  comment: (v) => insertComment(v),
  props: (v) => insertFrontmatter(v),
  // Vista
  'mode-read': () => setMode('read'),
  'mode-source': () => setMode('source'),
  'zoom-in': () => setZoom(zoomStep(1)),
  'zoom-out': () => setZoom(zoomStep(-1)),
  'zoom-reset': () => setZoom(100),
  'theme-light': () => chooseTheme('light'),
  'theme-dark': () => chooseTheme('dark'),
  'fold-all': (v) => (foldAllHeadings(v), v.focus()),
  'unfold-all': (v) => (expandAll(v), v.focus()),
  colors: () => openColors(appearanceLabel()),
};
Object.assign(commands, {
  plugins: () => openPluginsDialog(pluginHost),
  'plugins-folder': () => window.api.pluginsOpenFolder(),
  'plugins-reload': async () => {
    await reloadPlugins();
    toast('Plugins recargados.');
  },
  palette: () => openPalette(ribbon.entries()),
  'quick-open': () => openQuickOpen({
    abiertos: [cur, ...docs.filter((d) => d !== cur)].filter((d) => d && d.file).map((d) => d.file),
    onOpen: openFile,
  }),
  'split-view': () => alternarDividida(),
});
for (const k of listSkins()) commands[`skin-${k.id}`] = () => chooseSkin(k.id);
for (const e of listEsteticas()) commands[`estetica-${e.id}`] = () => chooseEstetica(e.id);
for (const n of [1, 2, 3, 4, 5, 6]) commands[`style-h${n}`] = (v) => setParagraphStyle(v, `h${n}`);
commands['style-normal'] = (v) => setParagraphStyle(v, 'normal');
commands['style-quote'] = (v) => setParagraphStyle(v, 'quote');

// Los comandos del núcleo viven en el mismo registro que los de los plugins.
// Sin documento abierto, los comandos que actúan sobre el texto (los que reciben el editor) no hacen nada.
for (const [id, fn] of Object.entries(commands)) registerCommand({ id, run: (arg) => (fn.length > 0 && (!cur || cur.kind === 'draw') ? undefined : fn(view, arg)) });
function syncSkinCommands() {
  for (const k of listSkins()) if (!getCommand(`skin-${k.id}`)) registerCommand({ id: `skin-${k.id}`, run: () => chooseSkin(k.id) });
}

ribbon = createRibbon({ run: (cmd, arg) => { executeCommand(cmd, arg).catch((e) => console.error(e)); } });
on('registry:ribbon', () => ribbon.setContributions(items('ribbon')));
// Un plugin puede añadir o quitar skins: la cinta (grupo Aspecto) y los comandos se actualizan.
on('registry:skins', () => {
  syncSkinCommands();
  ribbon.setContributions(items('ribbon'));
  refreshAppearance();
});
on('panel:show', () => explorer?.show());
on('registry:extensions', applyPluginExtensions);
on('registry:blocks', () => view.dispatch({ effects: refreshBlocks.of(null) }));
initSidebarPanels();
initStatusItems();
ribbon.update(formatState(view.state));

// ---- Panel de carpetas ----
const sameFile = (a, b) => !!a && !!b && (window.api.platform === 'win32'
  ? a.toLowerCase() === b.toLowerCase()
  : a === b);
// ¿El fichero está dentro de esa carpeta (a cualquier profundidad)?
const pathKey = (p) => window.api.platform === 'win32' ? p.replace(/\\/g, '/').toLowerCase() : p;
const insideDir = (file, dir) => !!file && !!dir && pathKey(file).startsWith(pathKey(dir).replace(/\/+$/, '') + '/');
let bannerTimer = null;
function toast(text, sticky = false) {
  showBanner(text, [], sticky);
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    if ($('banner').textContent.startsWith(text)) {
      $('banner').hidden = true;
      $('banner').dataset.sticky = '';
    }
  }, sticky ? 14000 : 8000);
}

explorer = createExplorer({
  onOpen: (p) => openFile(p),
  // Un documento renombrado desde el panel sigue abierto con su nuevo nombre.
  onRenamed: (oldP, newP) => {
    for (const d of docs) if (sameFile(d.file, oldP)) d.file = newP;
    if (cur && sameFile(cur.file, newP)) setBaseDir(dirname(newP));
    renderTabs();
    updateTitle();
  },
  // Un documento enviado a la Papelera (solo o dentro de una carpeta) deja su pestaña abierta como documento
  // sin guardar, para no perder el texto si fue un error (con Guardar como se recupera).
  onDeleted: (p, isDir) => {
    let hit = 0;
    for (const d of docs) {
      if (!(isDir ? insideDir(d.file, p) : sameFile(d.file, p))) continue;
      d.file = null;
      d.mtimeMs = null;
      d.dirty = true;
      d.untitled = ++untitledCount;
      hit++;
    }
    renderTabs();
    updateTitle();
    const what = isDir ? 'La carpeta' : 'El documento';
    toast(hit
      ? `${what} se movió a la Papelera. ${hit > 1 ? 'Sus pestañas siguen abiertas como documentos sin guardar.' : 'Su pestaña sigue abierta como documento sin guardar.'}`
      : `${what} se movió a la Papelera.`);
  },
  isOpenDirty: (p, isDir) => docs.some((d) => d.dirty && (isDir ? insideDir(d.file, p) : sameFile(d.file, p))),
  confirm: confirmBox,
  notify: toast,
  onVisibility: (v) => {
    ribbon.setActive({ sidebar: v });
    if (v) backlinks?.update(cur && cur.kind !== 'draw' ? cur.file : null); // pone al día los vínculos si estaban atrasados
  },
  onRoot: () => { olvidar(); backlinks?.update(cur && cur.kind !== 'draw' ? cur.file : null); },
});
backlinks = createBacklinks({
  // Abre la nota y deja el cursor en la línea del enlace.
  onOpen: async (p, line) => {
    await openFile(p);
    if (line) goToLine(line);
  },
});
explorer.restore();

// ---- Dibujos: guardado automático, exportar, insertar en una nota y pantalla completa ----
const autosaveOn = () => {
  try { return localStorage.getItem('drawAutosave') !== '0'; } catch { return true; }
};

// Aviso flotante que se retira solo (a los 3 s por defecto).
let noticeTimer = null;
function notice(text, ms = 3000) {
  const n = $('float-note');
  n.textContent = text;
  n.classList.add('on');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => n.classList.remove('on'), ms);
}

const folderLabel = (r) => (r.isDefault ? 'Descargas' : `«${r.folderName || r.name}»`);

// Escena que se ve ahora: la última que avisó Excalidraw o, si no se ha tocado, la del fichero.
const sceneOf = (d) => d.draw.latest || d.draw.escena;

// Crea el fichero de un dibujo nuevo en la carpeta de dibujos (por defecto Descargas).
async function createInFolder(d) {
  try {
    const content = contentOf(d);
    const escrita = firmaDe(d);
    const r = await window.api.drawCreateAuto(drawFileName(), content);
    if (!r.ok) throw new Error(r.error);
    d.file = r.path;
    d.mtimeMs = r.mtimeMs;
    markSaved(d, escrita);
    renderTabs();
    if (d === cur) { updateTitle(); explorer?.setActive(r.path); }
    explorer?.refresh();
    notice(`Guardado automático en ${folderLabel(r)}`);
  } catch (e) {
    toast(`No se pudo guardar el dibujo automáticamente: ${e.message}`, true);
  }
}

// Guarda el dibujo un momento después del último cambio, no en cada trazo.
function scheduleAutosave(doc) {
  clearTimeout(doc.draw.timer);
  doc.draw.timer = setTimeout(() => {
    if (doc.dirty && doc.file && docs.includes(doc)) save(false, doc);
  }, AUTOSAVE_MS);
}

async function toggleAutosave() {
  const on = !autosaveOn();
  try { localStorage.setItem('drawAutosave', on ? '1' : '0'); } catch { /* sin almacenamiento */ }
  ribbon.setActive({ 'draw-autosave': on });
  notice(on ? 'Guardado automático activado' : 'Guardado automático desactivado');
  if (!on || !cur || cur.kind !== 'draw') return;
  if (!cur.file) await createInFolder(cur);
  else if (cur.dirty) scheduleAutosave(cur);
}

async function pickDrawFolder() {
  const r = await window.api.drawPickFolder();
  if (!r.ok) return toast(`No se pudo elegir la carpeta: ${r.error}`, true);
  if (!r.canceled) notice(`Los dibujos nuevos se guardan en ${folderLabel(r)}`);
}

// PNG o SVG del dibujo activo; null si está vacío o no hay dibujo (ya avisó al usuario).
async function drawImage(kind) {
  if (!cur || cur.kind !== 'draw') {
    toast('Abre un dibujo para exportarlo.');
    return null;
  }
  const scene = sceneOf(cur);
  if (!scene.elements.some((e) => !e.isDeleted)) {
    notice('El dibujo está vacío: no hay nada que exportar.');
    return null;
  }
  return dibujo.exportar(scene, kind);
}

async function drawExport(kind) {
  try {
    const data = await drawImage(kind);
    if (!data) return;
    const base = docName(cur).replace(/\.excalidraw\.md$/i, '').replace(/\.md$/i, '');
    const r = await window.api.drawExport(`${base}.${kind}`, kind, data);
    if (!r.ok) throw new Error(r.error);
    if (!r.canceled) notice(`Exportado como ${r.path.split(window.api.platform === 'win32' ? /[\\/]/ : /\//).pop()}`);
  } catch (e) {
    toast(`No se pudo exportar el dibujo: ${e.message}`, true);
  }
}

// Guarda el dibujo como PNG en «imagenes/» junto a la nota y deja el vínculo en el cursor de la nota.
async function drawInsert() {
  const note = lastText && docs.includes(lastText) ? lastText : null;
  if (!note || !note.file) {
    toast('Abre y guarda una nota Markdown para insertar el dibujo: se guarda como imagen en la carpeta «imagenes» junto a ella.', true);
    return;
  }
  try {
    const png = await drawImage('png');
    if (!png) return;
    const r = await window.api.drawSaveImage(note.file, png);
    if (!r.ok) throw new Error(r.error);
    activate(note);
    view.dispatch(view.state.replaceSelection(`![](${r.relative})`), { scrollIntoView: true, userEvent: 'input.paste' });
    notice(`Dibujo insertado como ${r.relative}`);
  } catch (e) {
    toast(`No se pudo insertar el dibujo: ${e.message}`, true);
  }
}

// Pantalla completa: el sistema la maximiza y el CSS (body.focus) oculta cinta, paneles y barras.
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (e) {
    toast(`No se pudo cambiar a pantalla completa: ${e.message}`, true);
  }
}
document.addEventListener('fullscreenchange', () => {
  const on = !!document.fullscreenElement;
  document.body.classList.toggle('focus', on);
  ribbon.setActive({ fullscreen: on });
  dibujo.repintar(); // el botón de salir del lienzo depende de la pantalla completa
});
$('focus-exit').addEventListener('click', () => toggleFullscreen());
window.addEventListener('keydown', (e) => {
  if (e.key === 'F11') { e.preventDefault(); toggleFullscreen(); }
});

// ---- Menú contextual (botón derecho) del editor, las tablas y las pestañas ----
// El dibujo del menú está en contextmenu.js y sus opciones en editorMenu.js; aquí solo se conecta con la aplicación.
const menuDeps = () => ({
  view,
  run: (id, arg) => executeCommand(id, arg).catch((e) => console.error(e)),
  openLink,
  docPath: () => (cur && cur.file) || null,
  notify: (text) => toast(text),
  copyText: (text) => window.api.clipboardWrite(text),
});

$('editor').addEventListener('contextmenu', (e) => {
  if (!cur) return;
  e.preventDefault();
  const d = menuDeps();
  const cell = tableCellAt(e.target);
  if (cell) return showMenu(e.clientX, e.clientY, tableMenuItems(d, cell));
  // Como en cualquier editor: el botón derecho fuera de la selección lleva el cursor al punto pulsado.
  // Sobre una imagen no se toca: al pulsar ya quedó seleccionada entera (y su mitad derecha cae fuera de ella).
  const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }, false);
  const sel = view.state.selection.main;
  if (pos != null && !e.target.closest('.cm-lp-img') && (sel.empty || pos < sel.from || pos > sel.to)) view.dispatch({ selection: { anchor: pos } });
  showMenu(e.clientX, e.clientY, editorMenuItems({ ...d, pos }));
}, true);

function tabMenuItems(d, i) {
  const unsaved = d.file ? undefined : 'El documento aún no está guardado.';
  const items = [
    { label: 'Cerrar', icon: 'close', key: 'Ctrl+W', run: () => closeDoc(d) },
    { label: 'Cerrar las demás', disabled: docs.length < 2, run: () => { activate(d); closeDocs(docs.filter((x) => x !== d)); } },
    { label: 'Cerrar a la derecha', disabled: i === docs.length - 1, run: () => closeDocs(docs.slice(i + 1)) },
    { label: 'Cerrar todas', run: () => closeDocs([...docs]) },
    '-',
    { label: 'Copiar ruta', icon: 'copy', disabled: !d.file, title: unsaved, run: () => { window.api.clipboardWrite(d.file); toast('Ruta copiada.'); } },
    { label: window.api.platform === 'win32' ? 'Mostrar en el Explorador de Windows' : 'Mostrar en el gestor de archivos', icon: 'reveal', disabled: !d.file, title: unsaved, run: () => window.api.reveal(d.file) },
  ];
  const extra = pluginItems(['tab'], { path: d.file || null });
  return extra.length ? [...items, '-', ...extra] : items;
}

$('doctabs').addEventListener('contextmenu', (e) => {
  const tab = e.target.closest('.dtab');
  if (!tab) return;
  e.preventDefault();
  const i = [...$('doctabs').querySelectorAll('.dtab')].indexOf(tab);
  if (docs[i]) showMenu(e.clientX, e.clientY, tabMenuItems(docs[i], i));
});

// Lo que la aplicación ofrece a los plugins (ver src/renderer/plugins/api.js).
const pluginHost = {
  version: '',
  getView: () => view,
  getActive: () => cur,
  getMode: () => state.mode,
  docName,
  listDocs: () => docs.map((d) => ({ path: d.file || null, name: docName(d), dirty: !!d.dirty, active: d === cur })),
  openFile,
  notify: (text) => toast(text, true),
  confirm: confirmBox,
  prompt: async ({ title = 'Escribe un valor', label = '', value = '' } = {}) => {
    const r = await askForm({ title, fields: [{ id: 'v', label, value, required: true }] });
    return r ? r.v : null;
  },
  explorerRoot: () => explorer.getRoot(),
};

// early.js ya fijó el tema y el skin guardados antes de pintar; aquí solo se sincronizan colores y cinta.
refreshAppearance();
ribbon.setActive({ 'draw-autosave': autosaveOn() });
setMode('read');
setZoom(100);
renderTabs();
updateTitle();
$('nd-new').addEventListener('click', () => newDoc());
$('nd-draw').addEventListener('click', () => newDraw());
$('nd-open').addEventListener('click', () => commands.open());

// Plugins: se cargan al final, cuando la interfaz ya está lista. Si fallan, la aplicación sigue funcionando.
(async () => {
  try {
    pluginHost.version = (await window.api.appInfo()).version;
    initPlugins(pluginHost);
    await startPlugins();
    if (failedCount()) toast(`${failedCount()} ${failedCount() === 1 ? 'plugin no se ha podido cargar' : 'plugins no se han podido cargar'}. Revisa Ayuda > Administrar plugins.`, true);
    let savedSkin = null;
    try { savedSkin = localStorage.getItem('skin'); } catch { /* sin almacenamiento */ }
    // Un skin de plugin no existe al arrancar: se aplica ahora que ya está registrado.
    if (savedSkin && hasSkin(savedSkin) && document.documentElement.dataset.skin !== savedSkin) await chooseSkin(savedSkin);
    emit('app:ready');
  } catch (e) {
    console.error('[plugins] error al iniciar', e);
  }
})();

$('zoom').addEventListener('input', (e) => setZoom(+e.target.value));
window.addEventListener('wheel', (e) => {
  if (!e.ctrlKey || (cur && cur.kind === 'draw')) return;
  e.preventDefault();
  setZoom(state.zoom + (e.deltaY < 0 ? 10 : -10));
}, { passive: false });

window.api.onOpenFile(openFile);

// ---- Arrastrar ficheros .md sobre la ventana: cada uno se abre en su pestaña ----
const MD_RE = /\.(md|markdown|txt|json)$/i;
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
let dragDepth = 0;
const endDrag = () => { dragDepth = 0; $('dropzone').hidden = true; };
// En fase de captura, para que el editor no inserte el contenido del fichero como texto.
window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  $('dropzone').hidden = false;
}, true);
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  e.stopPropagation();
  e.dataTransfer.dropEffect = 'copy';
}, true);
window.addEventListener('dragleave', (e) => {
  if (!hasFiles(e)) return;
  if (--dragDepth <= 0) endDrag();
}, true);
window.addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  e.stopPropagation();
  endDrag();
  const paths = [...e.dataTransfer.files].map((f) => window.api.pathForFile(f)).filter(Boolean);
  const files = [];
  let skipped = 0;
  for (const p of paths) {
    if (await window.api.isDir(p)) await explorer.setRoot(p); // una carpeta abre el panel de carpetas
    else if (MD_RE.test(p)) files.push(p);
    else skipped++;
  }
  if (skipped) showBanner('Solo se pueden abrir ficheros .md, .markdown, .txt o .json, o carpetas.');
  for (const p of files) await openFile(p);
}, true);

window.addEventListener('beforeunload', (e) => {
  if (docs.some((d) => d.dirty)) { e.preventDefault(); e.returnValue = ''; }
});

window.addEventListener('keydown', async (e) => {
  if (!e.ctrlKey) return;
  const k = e.key.toLowerCase();
  if (k === 's') { e.preventDefault(); e.shiftKey ? saveAs() : save(); }
  else if (k === 'o' && !e.shiftKey) { e.preventDefault(); commands.open(); }
  else if (k === 'n') { e.preventDefault(); newDoc(); }
  else if (k === 'w') { e.preventDefault(); closeDoc(cur); }
  else if (k === 'tab') {
    e.preventDefault();
    if (docs.length < 2) return;
    const i = docs.indexOf(cur);
    activate(docs[(i + (e.shiftKey ? docs.length - 1 : 1)) % docs.length]);
  }
  else if (k === 'p' && e.shiftKey) { e.preventDefault(); commands.palette(); }
  else if (k === 'p') { e.preventDefault(); commands['quick-open'](); }
  else if (e.key === '\\') { e.preventDefault(); commands['split-view'](); }
  else if (k === 'e' && e.shiftKey) { e.preventDefault(); explorer.toggle(); }
  else if (cur && cur.kind === 'draw' && ['e', '=', '+', '-', '0'].includes(k)) return; // atajos del lienzo
  else if (k === 'o' && e.shiftKey) { e.preventDefault(); explorer.openFolderDialog(); }
  else if (k === 'e') { e.preventDefault(); setMode(state.mode === 'read' ? 'source' : 'read'); }
  else if (k === '=' || k === '+') { e.preventDefault(); setZoom(state.zoom + 10); }
  else if (k === '-') { e.preventDefault(); setZoom(state.zoom - 10); }
  else if (k === '0') { e.preventDefault(); setZoom(100); }
});
