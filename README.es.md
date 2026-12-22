<p align="center"><img src="assets/logo.png" alt="Logo de PluMd" width="128"></p>

<p align="center"><a href="README.md">English</a> | Español</p>

# PluMd

Editor y visor de ficheros Markdown (`.md`) para Windows y Linux, con cinta de opciones tipo Word. Pensado como primer servicio de una plataforma de herramientas internas con arquitectura de plugins.

<p align="center"><img src="docs/screenshots/plumd-oscuro.png" alt="PluMd con el panel de carpetas, pestañas de documentos y la cinta de opciones, en modo oscuro"></p>

## Descargar

Ve a la página de [versiones](https://github.com/jfr1504/pluMd/releases/latest). En Windows, descarga `PluMd-Setup-X.Y.Z.exe` (instalador, registra los `.md`) o `PluMd-portable-X.Y.Z.exe` (no necesita instalación: se ejecuta con doble clic). En Linux, mira la sección Linux más abajo.

- Windows SmartScreen puede mostrar "Windows protegió su PC", porque el programa aún no está firmado. Pulsa "Más información" y luego "Ejecutar de todos modos".
- Cada versión incluye `SHA256SUMS.txt` para comprobar que el fichero descargado es el publicado. Los `.exe` y los paquetes de Linux los compila GitHub a partir del código de este repositorio.
- El portable no registra por sí solo los `.md` como suyos. Para abrirlos con doble clic, usa "Abrir con" sobre un `.md` una vez y elige PluMd, o instala con el instalador.

## Linux

El soporte de Linux es experimental y lo mantiene la comunidad. Windows sigue siendo la plataforma principal. El formato principal para Debian y Ubuntu es `PluMd-X.Y.Z-amd64.deb`; `PluMd-X.Y.Z-x86_64.AppImage` es la alternativa portable. Descarga los paquetes disponibles desde las versiones. El AppImage necesita permisos de ejecución (`chmod +x PluMd-*.AppImage`) y compatibilidad con FUSE 2; si falta FUSE, usa el `.deb`.

En Ubuntu 24.04 y posteriores, AppArmor puede impedir el arranque del AppImage al restringir los espacios de nombres de usuario que necesita el sandbox de Electron, incluso con FUSE instalado. Consulta la [documentación de Ubuntu](https://documentation.ubuntu.com/security/security-features/privilege-restriction/apparmor/) para configurar un perfil específico para la aplicación. No desactives el sandbox de Electron ni las restricciones globales de AppArmor.

Linux consulta `/proc/mounts` y utiliza el punto de montaje más específico de la ruta real para detectar sistemas de archivos de red (NFS, SMB/CIFS, sshfs, GVFS, WebDAV y rclone, entre otros). Los documentos locales conocidos se envían a la Papelera del escritorio; un fallo nunca provoca borrado permanente. Los documentos de red requieren confirmación explícita para el borrado definitivo. Si no hay información del montaje o su tipo no se reconoce, se bloquea el borrado. El borrado de carpetas sigue deshabilitado en Linux; utiliza el gestor de archivos.

## Qué hace

- Abre un fichero `.md` suelto (doble clic, botón Abrir o Ctrl+O). No necesita carpeta de trabajo.
- Dos vistas: Lectura (documento limpio y editable, sin símbolos Markdown) y Código (el Markdown tal cual). Ctrl+E alterna.
- Cinta de opciones a todo el ancho, con pestañas Inicio, Insertar, Vista y Ayuda: estilos de título, negrita, cursiva, subrayado, listas, tareas, tablas editables (el ancho de las columnas se ajusta arrastrando el borde de la cabecera y el texto se ajusta a la celda), imágenes, vínculos (a páginas web o a carpetas, incluidas las de red), bloques de código con resaltado, búsqueda y zoom. Al escribir `/` en el editor se abre un menú de comandos para insertar títulos, listas, tablas y más.
- Pegar imágenes: Ctrl+V con una captura en el portapapeles la guarda en `imagenes/aammdd_hhmm.png` junto al documento y deja el vínculo. El documento debe estar guardado. Las imágenes remotas (https) no se cargan hasta pulsar «Cargar» en cada una.
- Tamaño y posición de las imágenes: arrastra el asa de la esquina inferior derecha para cambiar el tamaño (doble clic: tamaño original); el ancho se guarda como en Obsidian, en la descripción: `![texto|300](ruta)`. Arrastra la propia imagen por el texto para moverla; Esc cancela.
- Vista dividida (Vista > Dividida, o Ctrl+\): el código Markdown a la izquierda y el mismo documento en Lectura a la derecha, a la vez. Los dos paneles se desplazan juntos. Se escribe a la izquierda; el panel derecho es de solo lectura, pero marcar una tarea o editar una celda de tabla allí también cambia el texto. Para salir, elige Lectura o Código o pulsa Ctrl+\ otra vez; no está disponible para dibujos.
- Visor de JSON: los `.json` se abren como código con resaltado y, al lado, un árbol plegable con búsqueda, copia de la ruta al hacer clic (`$.a.b[0]`) y un botón Formatear. Los errores de sintaxis se muestran con su línea y columna. Pensado para ficheros de configuración y de API; el árbol es de solo lectura. Se alterna con Ctrl+\.
- Varios documentos a la vez en pestañas. Se abren con Abrir, con doble clic o arrastrando los `.md` sobre la ventana. Se pueden cerrar todas; sin documentos abiertos aparece una pantalla con Nuevo y Abrir.
- Panel de carpetas a la izquierda, abierto por defecto (se cierra con la cruz y se vuelve a abrir desde Vista) (Archivo > Abrir carpeta, o arrastrando una carpeta): muestra los `.md`, `.markdown` y `.txt`, se abren en pestaña con un clic y se recuerda la última carpeta. Escribir una ruta (`C:\Datos` o `\\servidor\recurso`) en la caja del panel y pulsar Intro abre el diálogo de carpeta ya situado en ella. Con el botón derecho: nuevo documento, nueva carpeta, renombrar, copiar, duplicar, pegar, copiar la ruta o el nombre y borrar. Borrar envía a la Papelera con confirmación; en unidades de red de Windows no hay Papelera, así que pide una confirmación aparte y el borrado es definitivo. Una carpeta solo se puede borrar si está vacía o contiene únicamente `.md`, `.markdown` y `.txt` (y subcarpetas con lo mismo), y solo en un disco fijo; va a la Papelera tras una confirmación. Cualquier otra cosa, ficheros ocultos incluidos, se borra desde el gestor de archivos. Nada se sobrescribe y solo se actúa dentro de la carpeta abierta.
- Abrir por nombre (Ctrl+P): busca documentos por nombre, sin distinguir mayúsculas ni tildes y con las letras en orden, en la carpeta abierta y sus subcarpetas y en las pestañas abiertas, que salen primero. Intro abre el seleccionado.
- Enlaces internos: `[[Nota]]`, `[[Nota|texto]]` y `[[Nota#Título]]`, como en Obsidian. Se ven como vínculos; Ctrl+clic abre la nota (se busca por nombre, sin distinguir mayúsculas ni tildes, en la carpeta abierta y sus subcarpetas) y ofrece crearla si no existe. Al escribir `[[` se sugieren las notas de la carpeta. El panel de carpetas muestra «Vínculos entrantes»: las notas que enlazan al documento abierto. Los incrustados `![[...]]` no se tratan como enlaces.
- Los títulos se pueden contraer con la flecha de su izquierda, como en Obsidian.
- Dibujos con Excalidraw (Archivo > Nuevo dibujo). Un dibujo es una nota `.excalidraw.md` con el mismo formato que el plugin de Excalidraw de Obsidian, así que cada programa puede abrir los ficheros del otro. Un dibujo nuevo se crea al instante en la carpeta Descargas (se cambia en la pestaña Dibujo) y se guarda solo un momento después de cada cambio. La pestaña Dibujo ofrece además pantalla completa (F11), cuadrícula, modo zen y solo lectura, ver todo el dibujo, exportar a PNG o SVG e insertar el dibujo en la nota abierta como imagen en `imagenes/`. La biblioteca de formas de Excalidraw se conserva entre sesiones. Excalidraw solo se carga al abrir el primer dibujo.
- Menús del botón derecho: en el editor (cortar, copiar, pegar, formato, convertir en título, lista o cita), sobre vínculos, imágenes, tablas (insertar y eliminar filas y columnas, alinear), bloques de código (copiar, cambiar el lenguaje) y títulos (contraer la sección); en las pestañas (cerrar, copiar ruta); y en el panel de carpetas.
- Tres aspectos (PluMd, Windows y Mac), cada uno en modo claro y oscuro (Vista > Aspecto). Solo cambian el aspecto, no la distribución. Los skins son hojas CSS con un registro (`src/renderer/skins.js`), pensado para que los futuros plugins añadan los suyos.
- Estéticas (Vista > Estética): Clásica (el aspecto de siempre) y Folio, una estética moderna para toda la interfaz: esquinas más redondeadas, cinta y paneles con relieve, menús y cuadros de cristal, tipografía Inter, titulares con serifa y columna de lectura de 720 px en el documento. Con movimiento suave: botones que se elevan, pestañas con subrayado animado, cuadros que entran con un pequeño rebote, fundido de toda la ventana al cambiar de modo, tema o aspecto y una barra fina de progreso de lectura. Va por encima del aspecto y del modo claro u oscuro, así que las tres elecciones se combinan. Con «reducir movimiento» activado en Windows se apagan las animaciones.
- Colores personalizables para títulos, negrita, texto, vínculos y más (Vista > Personalizar colores).
- Plugins: se pueden añadir aspectos, botones y grupos de cinta, comandos (con paleta Ctrl+Mayús+P), paneles laterales, bloques de código con contenido propio, extensiones del editor y ajustes. Se gestionan en Ayuda > Administrar plugins. Guía para escribir uno en [docs/plugins/README.md](docs/plugins/README.md) y ejemplos en [plugins-ejemplo/](plugins-ejemplo/).
- Solo toca tus ficheros cuando se lo pides: al guardar, al pegar una imagen (crea `imagenes/`), o al crear, renombrar, copiar o borrar desde el panel. Avisa si un fichero cambió en disco desde que se abrió y no lo sobrescribe sin preguntar.

## Capturas

| Windows, modo claro | Mac, modo oscuro |
| --- | --- |
| <img src="docs/screenshots/windows-claro.png" alt="Aspecto Windows en modo claro"> | <img src="docs/screenshots/mac-oscuro.png" alt="Aspecto Mac en modo oscuro"> |

Un dibujo hecho con Excalidraw dentro de PluMd, con la pestaña Dibujo:

<p align="center"><img src="docs/screenshots/plumd-excalidraw.png" alt="Un dibujo de Excalidraw abierto en PluMd, con la pestaña Dibujo de la cinta y el panel de carpetas"></p>

Los documentos de las capturas son ficticios.

## Desarrollo

Requisitos: Node.js 24 o superior.

```bash
npm install
npm start          # compila y abre la aplicación
npm test           # pruebas del acceso a ficheros, el pegado de imágenes, el modelo de tablas y los dibujos
npm run dist       # genera el instalador y la versión portable en release/
npm run dist:linux # genera AppImage y .deb en release/
```

Las pruebas de detección de unidades y borrado de carpetas de Windows solo se ejecutan en Windows (`npm test`); las de Linux se ejecutan en Linux. El CI de la PR compila y prueba ambas plataformas.

El empaquetado incluye todo `dist/**`, incluidos los bundles y las fuentes. La compilación genera `dist/draw.js` y las fuentes de Excalidraw en `dist/excalidraw-assets/fonts`. Al validar una versión, comprueba que ambos recursos estén incluidos en el AppImage y el `.deb`.

## Estructura

- `src/main/`: proceso principal de Electron (ventana, ficheros, portapapeles). `acceso.js` guarda las rutas reales, los accesos autorizados y la escritura atómica; `fsops.js` las operaciones del panel de carpetas.
- `src/renderer/`: interfaz (editor CodeMirror 6, cinta, tablas, imágenes, diálogos, panel de carpetas, skins).
- `src/renderer/plugins/` y `src/main/plugins.js`: sistema de plugins (registros, API, cargador, pantalla de plugins).
- `src/renderer/draw/` y `src/renderer/drawView.js`: la vista de dibujo con Excalidraw (un paquete aparte que se carga bajo demanda). `src/renderer/excalidrawModelo.mjs` lee y escribe el formato `.excalidraw.md`; `src/main/dibujos.js` guarda la carpeta de los dibujos nuevos.
- `plugins-ejemplo/` y `docs/`: plugins de ejemplo y documentación.
- `tests/`: pruebas con `node:test`, que se ejecutan también en cada Pull Request.
- `scripts/build.js`: empaquetado del renderer con esbuild.
- `.github/workflows/`: compilación del instalador y el portable en GitHub y publicación de versiones al crear una etiqueta `vX.Y.Z`.

## Estado

Versión de trabajo. Las operaciones con ficheros comprueban siempre la ruta real (sin seguir enlaces fuera de la carpeta abierta), solo se lee y guarda lo que el usuario eligió o está en la carpeta abierta, y el guardado es atómico. El instalador, el portable y los paquetes de Linux aún no están firmados. El sistema de plugins está en su primera versión (API 1). Pendiente: tipos de fichero y pestañas con editor propio para plugins, conexión MCP para agentes y un catálogo de plugins.

## Colaborar

Las propuestas de cambio (Pull Requests) y los avisos de errores (Issues) son bienvenidos, en español o en inglés. Las normas están en [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE) © 2026 Jorge Ferreira Rey

## Créditos

- La tipografía Inter del aspecto Mac y de Folio es de The Inter Project Authors, y la tipografía Newsreader de los titulares de Folio es de The Newsreader Project Authors, ambas bajo licencia SIL Open Font License 1.1.
- Electron, CodeMirror, Lezer, Excalidraw, React y lz-string, bajo licencia MIT.
- La vista de dibujo de Excalidraw incluye las tipografías que trae `@excalidraw/excalidraw` (Assistant, Cascadia Code, Comic Shanns, Excalifont, Liberation Sans, Lilita One, Nunito y Virgil), cada una con su propia licencia, casi todas SIL Open Font License 1.1.
