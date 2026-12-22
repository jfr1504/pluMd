// Operaciones de ficheros del panel de carpetas.
// Reglas de seguridad:
//  - Solo se opera dentro de la carpeta raíz que el usuario eligió, comparando la ruta REAL: un enlace
//    simbólico o junction que salga de la raíz se trata como fuera de ella.
//  - Los documentos son de texto (.md, .markdown, .txt, .json); nunca se renombra una carpeta. Una carpeta solo se crea
//    (un nivel) o se envía a la Papelera, y solo si está en un disco fijo y no guarda nada que el panel no
//    muestre (otros tipos de fichero, ocultos, enlaces). Nunca la abierta en el panel ni un enlace.
//  - Crear y copiar nunca sobrescriben nada.
//  - Borrar envía a la Papelera de reciclaje. En unidades de red no hay Papelera y el borrado es definitivo:
//    solo se hace si el llamador lo confirma de forma expresa (permanent). Si no se puede determinar el tipo
//    de unidad, se trata como red. La comprobación usa la ruta real, así que una junction al NAS cuenta como red.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { MD_RE, key: norm, within, realPath } = require('./acceso');
const { enlacesDeDocumento } = require('./wikilinks');

const SKIP_DIRS = new Set(['node_modules', '$recycle.bin', 'system volume information']);
const INVALID_WINDOWS = /[<>:"/\\|?*\x00-\x1f]/;
const RESERVED_WINDOWS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const FIXED_DRIVE = 3; // tipos de unidad de Windows: 3 = disco fijo, 4 = red
const NETWORK_DRIVE = 4;
const MAX_LINK_FILES = 3000; // documentos que scanLinks revisa como máximo
const MAX_LINK_DEPTH = 12; // niveles de subcarpetas que recorre scanLinks
const MAX_LINK_BYTES = 1024 * 1024; // un documento más grande no se revisa en busca de enlaces
const NETWORK_FS = new Set(['nfs', 'nfs4', 'cifs', 'smb3', 'smbfs', 'sshfs', 'fuse.sshfs',
  'fuse.gvfsd-fuse', 'davfs', 'davfs2', 'fuse.davfs', 'fuse.rclone', '9p', 'ceph', 'fuse.ceph', 'glusterfs', 'fuse.glusterfs']);
const LOCAL_FS = new Set(['ext2', 'ext3', 'ext4', 'xfs', 'btrfs', 'f2fs', 'zfs', 'vfat', 'exfat',
  'ntfs', 'ntfs3', 'fuseblk', 'fuse.ntfs-3g', 'tmpfs', 'ramfs', 'overlay', 'squashfs', 'iso9660', 'udf']);
const MAX_SCAN = 20000; // entradas que se revisan como máximo antes de borrar una carpeta
const MAX_LIST = 5000; // documentos que devuelve listAll como máximo
const MAX_DEPTH = 12; // niveles de subcarpetas que recorre listAll
const MAX_WALK_DIRS = 1500; // carpetas que visita un recorrido completo (listAll) como máximo
const MAX_WALK_MS = 5000; // tiempo máximo de ese recorrido: en una unidad de red enorme devuelve lo reunido hasta entonces
const WALK_PARALLEL = 8; // carpetas que el recorrido lee a la vez
const COLLATOR = new Intl.Collator('es', { numeric: true, sensitivity: 'base' }); // crearlo cuesta: uno solo para todo

// El panel no muestra los nombres que empiezan por punto ni estas carpetas.
const isHidden = (name) => name.startsWith('.') || SKIP_DIRS.has(name.toLowerCase());
const fail = (error) => ({ ok: false, error });

const msg = {
  outside: 'La ruta está fuera de la carpeta abierta.',
  notDoc: 'Solo se pueden gestionar documentos .md, .markdown, .txt o .json.',
  exists: 'Ya existe un documento con ese nombre.',
  invalidName: 'El nombre no es válido: no puede estar vacío ni llevar \\ / : * ? " < > |',
  unknownMount: 'No se pudo determinar el montaje del documento. No se ha borrado; utiliza el gestor de archivos.',
  network: 'El documento está en una unidad de red: no hay Papelera y el borrado es definitivo.',
  existsDir: 'Ya existe una carpeta o un documento con ese nombre.',
  invalidDirName: 'El nombre no es válido: no puede estar vacío, empezar por un punto, acabar en punto o espacio, ni llevar \\ / : * ? " < > |',
  isRoot: 'No se puede borrar la carpeta abierta en el panel.',
  linkDir: 'Es un enlace o una unión a otra carpeta: bórrala desde el gestor de archivos.',
  notFixed: 'Solo se pueden borrar carpetas en discos fijos. Bórrala desde el gestor de archivos.',
  linuxFolders: 'El borrado de carpetas no está disponible en Linux. Bórrala desde el gestor de archivos.',
  hiddenFiles: (n) => `Esta carpeta contiene ${n} ${n === 1 ? 'fichero' : 'ficheros'} que PluMd no muestra (otros tipos, ocultos o enlaces). Bórrala desde el gestor de archivos.`,
  tooBig: 'La carpeta tiene demasiados elementos para comprobarla. Bórrala desde el gestor de archivos.',
  notDir: 'No es una carpeta.',
};

// Tipo de unidad de Windows (3 = disco fijo, 4 = red). Devuelve null si no se puede saber.
function windowsDriveType(letter) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='${letter.toUpperCase()}:'").DriveType`],
      { timeout: 8000, windowsHide: true },
      (err, out) => {
        const n = parseInt(String(out || '').trim(), 10);
        resolve(err || Number.isNaN(n) ? null : n);
      },
    );
  });
}

// Cuenta los ficheros de `dir` (a cualquier profundidad) que el panel no muestra: todo lo que no sea un documento
// de texto visible, es decir otros tipos, ocultos y enlaces. Falla si hay demasiadas entradas para revisarlas.
async function countHiddenFiles(dir, budget = { left: MAX_SCAN }, shown = true) {
  let count = 0;
  for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
    if (--budget.left < 0) throw new Error(msg.tooBig);
    const visible = shown && !isHidden(e.name);
    if (e.isDirectory()) count += await countHiddenFiles(path.join(dir, e.name), budget, visible);
    else if (!(visible && e.isFile() && MD_RE.test(e.name))) count++;
  }
  return count;
}

// Reúne los documentos de la raíz con listDir y con cuatro límites: documentos, profundidad, carpetas visitadas
// y tiempo. Si se agota alguno devuelve lo reunido hasta ese momento con truncated = true. t0 es el inicio,
// para que quien lo llame reparta el mismo presupuesto de tiempo con lo que haga después.
// Recorre por niveles (primero lo más cercano a la raíz, que es lo que importa si se corta) y lee varias
// carpetas a la vez: en una unidad de red el tiempo se va en esperar a cada lectura, no en procesarla.
async function walkDocuments(readEntries, rootPath, { limit, depth, maxDirs, maxMs }) {
  const files = [];
  const t0 = Date.now();
  let dirs = 0;
  let truncated = false;
  let level = [rootPath];
  for (let nivel = 0; level.length && !truncated; nivel++) {
    const next = [];
    let i = 0;
    const worker = async () => {
      while (!truncated && i < level.length) {
        const dir = level[i++];
        if (dirs >= maxDirs || Date.now() - t0 >= maxMs) { truncated = true; return; }
        dirs += 1;
        for (const e of await readEntries(dir)) {
          if (files.length >= limit) { truncated = true; return; }
          if (!e.dir) files.push({ name: e.name, path: e.path, rel: path.relative(rootPath, e.path).replace(/\\/g, '/') });
          else if (nivel < depth) next.push(e.path);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(WALK_PARALLEL, level.length) }, worker));
    level = next;
  }
  files.sort((a, b) => COLLATOR.compare(a.rel, b.rel));
  return { files, truncated, t0 };
}

function createFsOps({ trash, driveType = windowsDriveType, unlink = (p) => fs.promises.unlink(p), platform = process.platform,
  readMounts = () => fs.promises.readFile('/proc/mounts', 'utf8') } = {}) {
  let root = null;
  const driveCache = new Map();

  // ¿La ruta está dentro de la carpeta abierta, tanto en texto como en su destino real?
  const contains = async (p) => {
    if (!root || !p || typeof p !== 'string') return false;
    if (!within(norm(p), root.key)) return false;
    try {
      return within(norm(await realPath(p)), root.realKey);
    } catch {
      return false;
    }
  };

  // Entradas de una carpeta, sin ordenar. NO comprueba la carpeta en sí: quien llama debe haberla validado
  // (listDir con `contains`) o haberla obtenido de este mismo método, porque una subcarpeta real (no enlace)
  // de una carpeta de la raíz está dentro de la raíz. Los enlaces y uniones sí se comprueban uno a uno.
  const readEntries = async (dir) => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const out = [];
    for (const e of entries) {
      if (isHidden(e.name)) continue;
      const full = path.join(dir, e.name);
      let isDir = e.isDirectory();
      let isFile = e.isFile();
      if (e.isSymbolicLink()) {
        try {
          // Un enlace o junction que apunta fuera de la carpeta abierta no se muestra.
          if (!(await contains(full))) continue;
          const st = await fs.promises.stat(full);
          isDir = st.isDirectory();
          isFile = st.isFile();
        } catch {
          continue;
        }
      }
      if (isDir) out.push({ name: e.name, path: full, dir: true });
      else if (isFile && MD_RE.test(e.name)) out.push({ name: e.name, path: full, dir: false });
    }
    return out;
  };

  // /proc/mounts escapa espacios, tabuladores, saltos de línea y barras inversas en octal.
  // Se consulta en cada operación: una unidad de red puede montarse o desmontarse con la app abierta.
  async function linuxNetworkPath(p) {
    try {
      const real = await realPath(p);
      const mounts = await readMounts();
      let match = null;
      for (const line of mounts.split('\n')) {
        if (!line.trim() || line.trimStart().startsWith('#')) continue;
        const fields = line.trim().split(/\s+/);
        if (fields.length < 6 || !fields[1].startsWith('/')) return null;
        const mount = fields[1].replace(/\\(040|011|012|134)/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
        if (real !== mount && !real.startsWith(mount === '/' ? '/' : mount + '/')) continue;
        if (!match || mount.length >= match.mount.length) match = { mount, type: fields[2] };
      }
      if (!match) return null;
      if (NETWORK_FS.has(match.type)) return true;
      return LOCAL_FS.has(match.type) ? false : null;
    } catch {
      return null;
    }
  }

  // Tipo de unidad de la ruta: una ruta UNC es de red; sin letra de unidad reconocible o sin poder saberlo, null.
  async function driveTypeOf(p) {
    if (platform !== 'win32') return null;
    const s = String(p || '');
    if (/^\\\\/.test(s) || /^\/\//.test(s)) return NETWORK_DRIVE;
    const m = /^([a-zA-Z]):/.exec(path.resolve(s));
    if (!m) return null;
    const letter = m[1].toLowerCase();
    if (!driveCache.has(letter)) driveCache.set(letter, driveType(letter));
    return driveCache.get(letter);
  }

  // En caso de duda (tipo desconocido) se trata como red: es lo prudente para el borrado definitivo.
  async function isNetworkPath(p) {
    if (platform === 'linux') return (await linuxNetworkPath(p)) !== false;
    if (platform !== 'win32') return false;
    const t = await driveTypeOf(p);
    return t === null || t === NETWORK_DRIVE;
  }

  // Disco fijo: ni extraíble, ni de red, ni de tipo desconocido.
  const isFixedDrive = async (p) => (await driveTypeOf(p)) === FIXED_DRIVE;

  function cleanName(raw, keepExt) {
    let name = String(raw || '').trim();
    const invalid = INVALID_WINDOWS;
    const reserved = platform === 'win32' && RESERVED_WINDOWS.test(name);
    if (!name || name === '.' || name === '..' || invalid.test(name) || reserved || name.length > 200) return null;
    if (!MD_RE.test(name)) name += keepExt || '.md';
    return name;
  }

  // Nombre de carpeta: sin extensión añadida, sin puntos ni espacios finales (Windows los descarta) y sin
  // empezar por punto ni llamarse como las carpetas que el panel oculta (no se vería después de crearla).
  function cleanDirName(raw) {
    const name = String(raw || '').trim();
    if (!name || name === '.' || name === '..' || INVALID_WINDOWS.test(name) || (platform === 'win32' && RESERVED_WINDOWS.test(name)) || name.length > 200) return null;
    if (isHidden(name) || name.endsWith('.')) return null;
    return name;
  }

  async function exists(p) {
    try {
      await fs.promises.access(p);
      return true;
    } catch {
      return false;
    }
  }

  // Reglas para borrar una carpeta: null si se puede, o { ok: false, error } con el motivo. Nunca la carpeta
  // abierta en el panel ni un enlace; solo en un disco fijo (en red o extraíbles no se garantiza la Papelera);
  // y solo si no guarda nada que el panel no muestre, para no mandar a la Papelera ficheros que el usuario no ve.
  async function dirBlocker(p) {
    if (!(await contains(p))) return fail(msg.outside);
    try {
      const real = await realPath(p);
      if (norm(p) === root.key || norm(real) === root.realKey) return fail(msg.isRoot);
      if ((await fs.promises.lstat(p)).isSymbolicLink()) return fail(msg.linkDir);
      if (!(await fs.promises.stat(real)).isDirectory()) return fail(msg.notDir);
      if (!(await isFixedDrive(real))) return fail(platform === 'linux' ? msg.linuxFolders : msg.notFixed);
      const hidden = await countHiddenFiles(real);
      return hidden ? fail(msg.hiddenFiles(hidden)) : null;
    } catch (e) {
      return fail(e.message);
    }
  }

  return {
    isNetworkPath,
    isFixedDrive,
    contains,
    getRoot: () => root && root.path,

    async setRoot(dir) {
      const st = await fs.promises.stat(dir);
      if (!st.isDirectory()) throw new Error('No es una carpeta.');
      const p = path.resolve(dir);
      const real = await realPath(p);
      root = { path: p, key: norm(p), realKey: norm(real) };
      return { path: p, network: await isNetworkPath(real), fixed: await isFixedDrive(real) };
    },

    async listDir(dir) {
      if (!(await contains(dir))) throw new Error(msg.outside);
      const out = await readEntries(dir);
      out.sort((a, b) => (a.dir === b.dir ? COLLATOR.compare(a.name, b.name) : a.dir ? -1 : 1));
      return out;
    },

    // Todos los documentos de la carpeta abierta, en cualquier nivel (para el selector rápido).
    // Reutiliza listDir, así que respeta ocultos y enlaces que salen de la raíz. Acotado en número, profundidad,
    // carpetas visitadas y tiempo, para que una raíz enorme (una unidad de red) no tarde minutos.
    async listAll({ limit = MAX_LIST, depth = MAX_DEPTH, maxDirs = MAX_WALK_DIRS, maxMs = MAX_WALK_MS } = {}) {
      if (!root) throw new Error(msg.outside);
      if (!(await contains(root.path))) throw new Error(msg.outside);
      const { files, truncated } = await walkDocuments(readEntries, root.path, { limit, depth, maxDirs, maxMs });
      return { files, truncated };
    },

    // Crea un documento vacío. Nunca sobrescribe.
    async create(dir, rawName) {
      if (!(await contains(dir))) return { ok: false, error: msg.outside };
      const name = cleanName(rawName);
      if (!name) return { ok: false, error: msg.invalidName };
      const target = path.join(dir, name);
      try {
        await fs.promises.writeFile(target, '', { flag: 'wx' });
        return { ok: true, path: target };
      } catch (e) {
        return { ok: false, error: e.code === 'EEXIST' ? msg.exists : e.message };
      }
    },

    // Crea una carpeta (un solo nivel) dentro de la carpeta abierta. Nunca sobrescribe.
    async createDir(dir, rawName) {
      if (!(await contains(dir))) return { ok: false, error: msg.outside };
      const name = cleanDirName(rawName);
      if (!name) return { ok: false, error: msg.invalidDirName };
      const target = path.join(dir, name);
      try {
        await fs.promises.mkdir(target);
        return { ok: true, path: target };
      } catch (e) {
        return { ok: false, error: e.code === 'EEXIST' ? msg.existsDir : e.message };
      }
    },

    // Cambia el nombre dentro de la misma carpeta. Nunca sobrescribe otro documento.
    async rename(p, rawName) {
      if (!(await contains(p))) return { ok: false, error: msg.outside };
      if (!MD_RE.test(p)) return { ok: false, error: msg.notDoc };
      const name = cleanName(rawName, path.extname(p));
      if (!name) return { ok: false, error: msg.invalidName };
      const target = path.join(path.dirname(p), name);
      if (target === p) return { ok: true, path: p };
      // Un cambio solo de mayúsculas es el mismo fichero en Windows: se permite.
      if (norm(target) !== norm(p) && (await exists(target))) return { ok: false, error: msg.exists };
      try {
        await fs.promises.rename(p, target);
        return { ok: true, path: target };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },

    // Copia un documento a una carpeta. Si el nombre ya existe, añade " - copia". Nunca sobrescribe.
    async copy(src, destDir) {
      if (!(await contains(src)) || !(await contains(destDir))) return { ok: false, error: msg.outside };
      if (!MD_RE.test(src)) return { ok: false, error: msg.notDoc };
      try {
        if (!(await fs.promises.stat(src)).isFile()) return { ok: false, error: msg.notDoc };
        const ext = path.extname(src);
        const base = path.basename(src, ext);
        for (let n = 0; n < 200; n++) {
          const name = n === 0 ? base + ext : `${base} - copia${n > 1 ? ' ' + n : ''}${ext}`;
          const target = path.join(destDir, name);
          try {
            await fs.promises.copyFile(src, target, fs.constants.COPYFILE_EXCL);
            return { ok: true, path: target };
          } catch (e) {
            if (e.code !== 'EEXIST') throw e;
          }
        }
        return { ok: false, error: msg.exists };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },

    // Borra un documento (nunca carpetas). Local: a la Papelera. En red: definitivo, y solo con permanent=true;
    // sin él devuelve needsPermanent para que la interfaz pida una confirmación expresa.
    async remove(p, { permanent = false } = {}) {
      if (!(await contains(p))) return { ok: false, error: msg.outside };
      if (!MD_RE.test(p)) return { ok: false, error: msg.notDoc };
      try {
        const real = await realPath(p);
        const network = platform === 'linux' ? await linuxNetworkPath(real) : await isNetworkPath(real);
        if (network === null) return fail(msg.unknownMount);
        const net = network;
        if (net && !permanent) return { ok: false, error: msg.network, needsPermanent: true };
        if (!(await fs.promises.stat(real)).isFile()) return { ok: false, error: msg.notDoc };
        if (net) await unlink(real);
        else {
          try {
            await trash(p);
          } catch (e) {
            return fail(`No se pudo enviar el documento a la Papelera; no se ha borrado. (${e.message})`);
          }
        }
        return { ok: true, permanent: net };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },

    // ¿Se puede borrar esta carpeta? { ok: true }, o { ok: false, error } con el motivo. Lo usa la interfaz
    // para avisar antes de pedir la confirmación; removeDir vuelve a comprobarlo.
    async canRemoveDir(p) {
      return (await dirBlocker(p)) || { ok: true };
    },

    // Documentos de la carpeta abierta (todos los niveles) y los enlaces [[...]] que contiene cada uno.
    // Solo lee dentro de la raíz (usa listDir) y con límites: número de documentos, profundidad, carpetas visitadas,
    // tamaño y tiempo (el mismo presupuesto para recorrer y para leer). Si se agota, devuelve lo reunido con truncated = true.
    async scanLinks({ limit = MAX_LINK_FILES, depth = MAX_LINK_DEPTH, maxDirs = MAX_WALK_DIRS, maxMs = MAX_WALK_MS } = {}) {
      if (!root) throw new Error(msg.outside);
      if (!(await contains(root.path))) throw new Error(msg.outside);
      const walked = await walkDocuments(readEntries, root.path, { limit, depth, maxDirs, maxMs });
      const { files, t0 } = walked;
      let truncated = walked.truncated;
      // Varios documentos a la vez; el resultado conserva el orden de `files`.
      const found = new Array(files.length).fill(null);
      let next = 0;
      const worker = async () => {
        while (next < files.length) {
          const i = next++;
          if (Date.now() - t0 >= maxMs) { truncated = true; return; }
          try {
            const st = await fs.promises.stat(files[i].path);
            if (st.size > MAX_LINK_BYTES) continue;
            const list = enlacesDeDocumento(await fs.promises.readFile(files[i].path, 'utf8'));
            if (list.length) found[i] = { path: files[i].path, links: list.map(({ target, heading, line, text }) => ({ target, heading, line, text })) };
          } catch {
            /* un fichero ilegible no impide revisar el resto */
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(WALK_PARALLEL, files.length) }, worker));
      return { files, links: found.filter(Boolean), truncated };
    },

    // Envía una carpeta a la Papelera, para poder recuperarla, si dirBlocker no lo impide.
    async removeDir(p) {
      const blocked = await dirBlocker(p);
      if (blocked) return blocked;
      try {
        await trash(p);
        return { ok: true };
      } catch (e) {
        const error = e.message.startsWith('Failed to move item to trash')
        ? 'No se ha podido mover el elemento a la Papelera.'
        : e.message;
        return fail(error);
      }
    },
  };
}

module.exports = { createFsOps, MD_RE, msg };
