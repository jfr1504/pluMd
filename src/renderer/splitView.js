import { EditorState, Annotation } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { livePreview } from './livePreview.js';
import { tableField } from './tables.js';
import { blockField } from './plugins/blockRenderers.js';
import { codeLanguages, codeHighlight } from './highlight.js';
import { alturaEquivalente } from '../main/alineado.js';

// Vista dividida: el editor de la izquierda en Código y, a la derecha, el mismo documento en Lectura.
// El panel derecho es un segundo editor de solo lectura. Los dos textos son siempre idénticos: cada cambio
// de un panel se copia al otro con el mismo conjunto de cambios (la anotación evita que rebote). Así también
// llegan al texto los cambios que hace la propia vista, como marcar una tarea o editar una celda de tabla.
const desdeOtroPanel = Annotation.define();
const MAX_CORRECCIONES = 4; // fotogramas que se sigue ajustando el desplazamiento tras un salto

const extensiones = (onChange) => [
  markdown({ base: markdownLanguage, codeLanguages }),
  codeHighlight,
  EditorView.lineWrapping,
  livePreview({ reveal: false }),
  tableField,
  blockField,
  EditorState.readOnly.of(true),
  EditorView.editable.of(false),
  EditorView.updateListener.of((u) => {
    if (u.docChanged && !u.transactions.some((t) => t.annotation(desdeOtroPanel))) onChange(u.changes);
  }),
];

// main: el EditorView principal. left y right: los contenedores con desplazamiento propio de cada panel.
export function createSplitView({ main, left, right }) {
  let mirror = null;
  let soltar = null; // quita los avisos de desplazamiento al cerrar
  let pideAvance = false;

  // Desplazamiento por posición en el texto: el panel que se mueve arrastra al otro hasta la misma línea.
  // Se toma la línea que hay arriba del panel de origen y se lleva el otro panel a esa línea, de modo que los
  // títulos, las tablas y los bloques de código queden enfrentados aunque midan distinto en cada panel.
  const sincronizarScroll = () => {
    // Lleva `a` a la línea que hay arriba de `de` y devuelve cuánto lo ha movido.
    const alinear = (de, vistaDe, a, vistaA) => {
      const antes = a.scrollTop;
      if (de.scrollTop <= 0) a.scrollTop = 0;
      else {
        const y = de.getBoundingClientRect().top - vistaDe.documentTop;
        const origen = vistaDe.lineBlockAtHeight(y);
        const objetivo = alturaEquivalente(y, origen, (pos) => vistaA.lineBlockAt(pos));
        a.scrollTop += objetivo - (a.getBoundingClientRect().top - vistaA.documentTop);
      }
      return a.scrollTop - antes;
    };
    const seguir = (de, vistaDe, a, vistaA) => () => {
      if (pideAvance) return;
      if (de.scrollHeight - de.clientHeight <= 0) return;
      pideAvance = true;
      // Las alturas de lo que aún no se había dibujado son estimadas: al llegar se miden y se corrige el desvío.
      let pasadas = 0;
      const corregir = () => {
        const movido = alinear(de, vistaDe, a, vistaA);
        if (Math.abs(movido) > 1 && ++pasadas < MAX_CORRECCIONES) requestAnimationFrame(corregir);
        else pideAvance = false;
      };
      alinear(de, vistaDe, a, vistaA);
      requestAnimationFrame(corregir);
    };
    const l = seguir(left, main, right, mirror);
    const r = seguir(right, mirror, left, main);
    left.addEventListener('scroll', l, { passive: true });
    right.addEventListener('scroll', r, { passive: true });
    return () => {
      left.removeEventListener('scroll', l);
      right.removeEventListener('scroll', r);
    };
  };

  const estado = (doc) => EditorState.create({
    doc,
    extensions: extensiones((changes) => main.dispatch({ changes, annotations: desdeOtroPanel.of(true) })),
  });

  return {
    isOpen: () => !!mirror,
    open(doc) {
      if (mirror) return;
      right.hidden = false;
      main.dom.closest('main')?.classList.add('split');
      mirror = new EditorView({ parent: right, state: estado(doc) });
      soltar = sincronizarScroll();
    },
    // Otro documento en el panel principal: la vista derecha se rehace con su texto.
    update(doc) {
      if (mirror) mirror.setState(estado(doc));
    },
    // Copia al panel derecho un cambio hecho en el principal.
    forward(u) {
      if (!mirror || !u.docChanged || u.transactions.some((t) => t.annotation(desdeOtroPanel))) return;
      mirror.dispatch({ changes: u.changes, annotations: desdeOtroPanel.of(true) });
    },
    close() {
      if (!mirror) return;
      soltar?.();
      mirror.destroy();
      mirror = null;
      right.hidden = true;
      main.dom.closest('main')?.classList.remove('split');
    },
  };
}
