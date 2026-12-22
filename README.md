<p align="center"><img src="assets/logo.png" alt="PluMd logo" width="128"></p>

<p align="center">English | <a href="README.es.md">Español</a></p>

# PluMd

Markdown (`.md`) editor and viewer for Windows and Linux, with a Word-style ribbon. It is the first service of a platform of internal tools built around plugins.

The interface is in Spanish. Menu and button names below are given as they appear in the app, with their meaning in brackets.

<p align="center"><img src="docs/screenshots/plumd-oscuro.png" alt="PluMd with the folder panel, document tabs and the ribbon, in dark mode"></p>

## Download

Go to the [releases](https://github.com/jfr1504/pluMd/releases/latest) page. On Windows, download `PluMd-Setup-X.Y.Z.exe` (installer, registers `.md` files) or `PluMd-portable-X.Y.Z.exe` (no installation, runs with a double click). On Linux, see the Linux section below.

- Windows SmartScreen may show "Windows protected your PC", because the program is not signed yet. Click "More info" and then "Run anyway".
- Each release includes `SHA256SUMS.txt` to check that the downloaded file is the published one. GitHub builds the `.exe` files and the Linux packages from the code in this repository.
- The portable version does not register `.md` files by itself. To open them with a double click, use "Open with" on a `.md` file once and choose PluMd, or use the installer.

## Linux

Linux support is experimental and community-supported. Windows remains the main platform. The primary format for Debian and Ubuntu is `PluMd-X.Y.Z-amd64.deb`; `PluMd-X.Y.Z-x86_64.AppImage` is the portable alternative. Download the available packages from the releases. The AppImage needs executable permissions (`chmod +x PluMd-*.AppImage`) and FUSE 2 compatibility; use the `.deb` if FUSE is unavailable.

On Ubuntu 24.04 and later, AppArmor may prevent the AppImage from starting by restricting the user namespaces required by Electron's sandbox, even with FUSE installed. See the [Ubuntu documentation](https://documentation.ubuntu.com/security/security-features/privilege-restriction/apparmor/) to configure an application-specific profile. Do not disable Electron's sandbox or the global AppArmor restrictions.

Linux reads `/proc/mounts` and uses the most specific mount point of the real path to detect network filesystems (NFS, SMB/CIFS, sshfs, GVFS, WebDAV and rclone, among others). Known local documents go to the desktop Trash; a failure never triggers permanent deletion. Network documents require explicit confirmation for permanent deletion. If mount information is unavailable or the filesystem type is unrecognised, deletion is blocked. Folder deletion remains disabled on Linux; use the file manager.

## Features

- Opens a single `.md` file (double click, Abrir [Open] button or Ctrl+O). No working folder needed.
- Two views: Lectura [Reading], a clean editable document without Markdown symbols, and Código [Code], the raw Markdown. Ctrl+E switches between them.
- Full-width ribbon with the Inicio [Home], Insertar [Insert], Vista [View] and Ayuda [Help] tabs: heading styles, bold, italic, underline, lists, tasks, editable tables (drag the header border to resize a column; text wraps inside the cell), images, links (to web pages or to folders, including network shares), code blocks with highlighting, search and zoom. Typing `/` in the editor opens a command menu to insert headings, lists, tables and more.
- Pasting images: Ctrl+V with a screenshot on the clipboard saves it as `imagenes/yymmdd_hhmm.png` next to the document and inserts the link. The document must be saved first. Remote images (https) are not loaded until you click «Cargar» [Load] on each one.
- Image size and position: drag the handle at the bottom-right corner of an image to resize it (double-click it to restore the original size); the width is stored Obsidian-style in the description, `![text|300](path)`. Drag the image itself through the text to move it; Esc cancels.
- Split view (Vista > Dividida, or Ctrl+\): the Markdown code on the left and the same document in Lectura on the right, side by side. Both panes scroll together. You type on the left; the right pane is read-only, but ticking a task or editing a table cell there also changes the text. Pick Lectura or Código, or press Ctrl+\ again, to leave it; it is not available for drawings.
- JSON viewer: `.json` files open as code with highlighting and, next to it, a collapsible tree with search, copy-path on click (`$.a.b[0]`) and a Formatear [Format] button. Syntax errors are shown with their line and column. Meant for configuration and API files; the tree is read-only. Toggle it with Ctrl+\.
- Several documents at once in tabs. Open them with Abrir, with a double click or by dragging `.md` files onto the window. All tabs can be closed; with no documents open, a screen offers Nuevo [New] and Abrir.
- Folder panel on the left, open by default (close it with the cross and reopen it from Vista; open a folder with Archivo > Abrir carpeta [File > Open folder] or by dragging it in). It shows `.md`, `.markdown` and `.txt` files, opens them in a tab with one click and remembers the last folder. Typing a path (`C:\Data` or `\\server\share`) in the panel box and pressing Enter opens the folder dialog already placed there. Right click offers new document, new folder, rename, copy, duplicate, paste, copy path or name, and delete. Delete sends the file to the Recycle Bin after a confirmation; Windows network drives have no Recycle Bin, so a separate confirmation is required and the deletion is permanent. A folder can only be deleted if it is empty or holds nothing but `.md`, `.markdown` and `.txt` files (and subfolders with the same), and only on a fixed disk; it goes to the Recycle Bin after a confirmation. Anything else, hidden files included, must be deleted from the file manager. Nothing is overwritten and nothing is touched outside the open folder.
- Quick open: Ctrl+P searches documents by name (ignoring case and accents, letters in order) across the open folder and its subfolders, plus the open tabs, which come first. Enter opens the selected one.
- Internal links: `[[Note]]`, `[[Note|text]]` and `[[Note#Heading]]`, as in Obsidian. They look like links; Ctrl+click opens the note (it looks for it by name, ignoring case and accents, in the open folder and its subfolders) and offers to create it if it does not exist. Typing `[[` suggests the notes of the folder. The folder panel shows «Vínculos entrantes» [backlinks]: the notes that link to the open document. Embeds `![[...]]` are not links.
- Headings can be collapsed with the arrow on their left, as in Obsidian.
- Drawings with Excalidraw (Archivo > Nuevo dibujo [File > New drawing]). A drawing is a `.excalidraw.md` note in the same format as the Excalidraw plugin for Obsidian, so each program can open the other's files. A new drawing is created straight away in your Downloads folder (changeable in the Dibujo [Drawing] tab) and saved automatically a moment after each change. The Dibujo tab also has full screen (F11), grid, zen and read-only modes, fit to content, export to PNG or SVG, and inserting the drawing into the open note as an image in `imagenes/`. The Excalidraw shape library (Biblioteca [Library]) is kept between sessions. Excalidraw is loaded only when the first drawing is opened.
- Right-click menus: in the editor (cut, copy, paste, formatting, convert to heading, list or quote), on links, images, tables (insert and delete rows and columns, align), code blocks (copy, change language) and headings (collapse the section); on the tabs (close, copy path); and in the folder panel.
- Three looks (PluMd, Windows and Mac), each in light and dark mode (Vista > Aspecto [View > Look]). They change the appearance only, not the layout. Skins are CSS sheets with a registry (`src/renderer/skins.js`), so future plugins can add their own.
- Aesthetics (Vista > Estética [View > Aesthetic]): Clásica (the usual look) and Folio, a modern look for the whole interface: rounder corners, a ribbon and panels with relief, glass menus and dialogs, the Inter typeface, serif headings and a 720 px reading column in the document. With soft motion: buttons that lift, tabs with an animated underline, dialogs that enter with a small bounce, a fade of the whole window when changing mode, theme or look, and a thin reading-progress bar. It sits on top of the look and the light or dark mode, so all three combine. «Reduce motion» in Windows turns the animations off.
- Custom colours for headings, bold, text, links and more (Vista > Personalizar colores [View > Custom colours]).
- Plugins can add looks, ribbon buttons and groups, commands (with a palette, Ctrl+Shift+P), side panels, code blocks with their own content, editor extensions and settings. They are managed in Ayuda > Administrar plugins [Help > Manage plugins]. The guide for writing one is in [docs/plugins/README.md](docs/plugins/README.md) (in Spanish) and there are examples in [plugins-ejemplo/](plugins-ejemplo/).
- It only touches your files when you ask: when saving, when pasting an image (it creates `imagenes/`), or when creating, renaming, copying or deleting from the panel. It warns if a file changed on disk since it was opened and does not overwrite it without asking.

## Screenshots

| Windows, light mode | Mac, dark mode |
| --- | --- |
| <img src="docs/screenshots/windows-claro.png" alt="Windows look in light mode"> | <img src="docs/screenshots/mac-oscuro.png" alt="Mac look in dark mode"> |

A drawing made with Excalidraw inside PluMd, with the Dibujo [Drawing] tab:

<p align="center"><img src="docs/screenshots/plumd-excalidraw.png" alt="An Excalidraw drawing open in PluMd, with the Dibujo tab of the ribbon and the folder panel"></p>

The documents in the screenshots are fictitious.

## Development

Requirements: Node.js 24 or later.

```bash
npm install
npm start          # builds and opens the app
npm test           # tests for file access, image pasting, the table model and drawings
npm run dist       # builds the installer and the portable version in release/
npm run dist:linux # builds AppImage and .deb packages in release/
```

Windows drive detection and folder deletion tests run only on Windows (`npm test`); Linux tests run on Linux. PR CI builds and tests both platforms.

Packaging includes all of `dist/**`, including bundles and fonts. The build generates `dist/draw.js` and the Excalidraw fonts under `dist/excalidraw-assets/fonts`. When validating a release, check that both resources are included in the AppImage and the `.deb`.

## Structure

- `src/main/`: Electron main process (window, files, clipboard). `acceso.js` handles real paths, authorized access and atomic writes; `fsops.js` the folder panel operations.
- `src/renderer/`: interface (CodeMirror 6 editor, ribbon, tables, images, dialogs, folder panel, skins).
- `src/renderer/plugins/` and `src/main/plugins.js`: plugin system (registries, API, loader, plugin screen).
- `src/renderer/draw/` and `src/renderer/drawView.js`: the Excalidraw drawing view (a separate bundle, loaded on demand). `src/renderer/excalidrawModelo.mjs` reads and writes the `.excalidraw.md` format; `src/main/dibujos.js` holds the folder for new drawings.
- `plugins-ejemplo/` and `docs/`: example plugins and documentation.
- `tests/`: tests with `node:test`, also run on every Pull Request.
- `scripts/build.js`: renderer bundling with esbuild.
- `.github/workflows/`: builds the installer and the portable version on GitHub and publishes a release when a `vX.Y.Z` tag is created.

Code comments and some file names are in Spanish.

## Status

Work in progress. File operations always check the real path (links leading outside the open folder are not followed), only files the user chose or that are inside the open folder are read and saved, and saving is atomic. The installer, the portable version and the Linux packages are not signed yet. The plugin system is in its first version (API 1). Pending: file types and tabs with their own editor for plugins, an MCP connection for agents and a plugin catalogue.

## Contributing

Pull Requests and Issues are welcome, in English or Spanish. The guidelines are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE) © 2026 Jorge Ferreira Rey

## Credits

- The Inter typeface used in the Mac look and in Folio is by The Inter Project Authors, and the Newsreader typeface used for the headings in Folio is by The Newsreader Project Authors, both under the SIL Open Font License 1.1.
- Electron, CodeMirror, Lezer, Excalidraw, React and lz-string, under the MIT licence.
- The Excalidraw drawing view bundles the fonts that come with `@excalidraw/excalidraw` (Assistant, Cascadia Code, Comic Shanns, Excalifont, Liberation Sans, Lilita One, Nunito and Virgil), each under its own licence, mostly SIL Open Font License 1.1.
