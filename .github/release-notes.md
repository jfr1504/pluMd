PluMd 0.4.5: Folio aesthetic.

The interface is in Spanish; menu names are given as they appear in the app, with their meaning in brackets. [Versión en español: ver `README.es.md`.]

## Download

Windows (main platform):

- `PluMd-Setup-0.4.5.exe`: installer. Lets you choose the folder, adds a Start menu shortcut and registers `.md` files so they open with a double click.
- `PluMd-portable-0.4.5.exe`: no installation needed. Download it and run it with a double click.

Linux (experimental, community-supported):

- `PluMd-0.4.5-amd64.deb`: primary format for Debian and Ubuntu, with desktop integration for Markdown files.
- `PluMd-0.4.5-x86_64.AppImage`: portable alternative. It needs executable permissions (`chmod +x PluMd-*.AppImage`) and FUSE 2. Use the `.deb` if FUSE is unavailable.

`SHA256SUMS.txt` has the checksums of every file in the release. GitHub builds them from the code in this repository. The Linux packages are published only if the Linux build succeeds; a Linux build failure does not block the Windows files.

## Before running it

- None of the files are signed yet. Windows SmartScreen may show "Windows protected your PC": click "More info" and then "Run anyway".
- The portable version does not register `.md` files. To open them with a double click, use "Open with" on a `.md` file once and choose PluMd, or use the installer.
- On Ubuntu 24.04 and later, AppArmor may stop the AppImage from starting, because it restricts the user namespaces that Electron's sandbox needs. Follow the application-specific profile guidance in the README; do not disable the Electron sandbox or the global AppArmor restrictions.
- This is a work-in-progress version (0.4.5): there is no MCP connection or plugin catalogue yet.

## New in 0.4.5

- Folio aesthetic, contributed by @Ohkuninush (Vista > Estética [View > Aesthetic]): a modern look for the whole interface, next to Clásica (the usual one). Rounder corners, a ribbon and panels with relief, glass menus and dialogs, the Inter typeface, serif headings (Newsreader) and a 720 px reading column on a sheet-like page. Soft motion: buttons that lift, tabs with an animated underline, dialogs that enter with a small bounce, a fade of the whole window when changing mode, theme or look, and a thin reading-progress bar. It sits on top of the look (PluMd, Windows, Mac) and the light or dark mode, so all three combine, and it is remembered between sessions. «Reduce motion» in Windows turns every animation off. It also fixes the large ribbon buttons with a two-line label (Panel de carpetas, Pantalla completa), whose text overlapped their bottom edge in every aesthetic.
- Under Folio, the JSON tree panel of 0.4.4 fills its half of the window instead of inheriting the page margin.

## Changes in 0.4.4

- JSON viewer: `.json` files can now be opened (Abrir, drag and drop, folder panel). The text is shown as code with highlighting, and next to it a read-only tree: collapsible nodes, a search box over keys and values, and a click on any node copies its path (`$.servers[0].host`). Ctrl+\ shows or hides the tree. The Formatear [Format] button rewrites the text with a two-space indent; it refuses to touch files with integers of more than 15 digits, which would lose precision. If the JSON is invalid, the panel shows the error with a link to its line and column. Files with a leading BOM are read correctly. The Markdown formatting groups of the ribbon are dimmed while a `.json` is active. Meant for configuration and API files; JSON with comments (`.jsonc`) is not supported. The installer does not register `.json` files, so double click still opens them with your usual program.
- Because `.json` now counts as a document, a folder that holds only `.md`, `.markdown`, `.txt` and `.json` files can be deleted from the folder panel (to the Recycle Bin, on fixed disks only, as before).

## Changes in 0.4.3

- Split view, contributed by @Ohkuninush (Vista > Dividida [View > Split], or Ctrl+\): the Markdown code on the left and the same document in Lectura [Reading] on the right. Typing on the left shows on the right, and ticking a task or editing a table cell on the right changes the text. Both panes scroll together by line of text, so headings, tables and code blocks stay facing each other. Pick Lectura or Código, or press Ctrl+\ again, to leave it. Not available for drawings.

## Changes in 0.4.2

- Internal links, contributed by @Ohkuninush: `[[Note]]`, `[[Note|text]]` and `[[Note#Heading]]`, as in Obsidian. In Lectura [Reading] mode they look like links and Ctrl+click opens the note, offering to create it if it does not exist. Typing `[[` suggests the notes of the open folder. The folder panel has a «Vínculos entrantes» [backlinks] block with the notes that link to the open document. Hovering over one shows the Ctrl+click hint.
- Quick open (Ctrl+P) and the internal-link index no longer take minutes on a huge folder such as a network drive: the scan stops after 1500 folders or 5 seconds and shows what it has gathered, reading several folders at once. On such a drive the list may be partial; open a project subfolder to get all of it. While the index is being built, typing `[[` shows "Indexando la carpeta…" and the list opens by itself when it is ready.

## Changes in 0.4.1

- Quick open by name (Ctrl+P), contributed by @Ohkuninush: a box to jump to a document by typing part of its name, ignoring case and accents, with the letters in order. It searches the open folder and its subfolders plus the open tabs, which come first. Also in Archivo > Abrir por nombre [File > Open by name] and in the Ayuda [Help] tab.
- Local links: a link to a folder or note whose path has spaces, written between angle brackets (`[text](<file:///T:/my folder/my project>)`), did nothing when clicked. It now opens: a folder in the file explorer, a Markdown note in a tab.
- In Lectura [Reading] mode, hovering over a link shows a hint: Ctrl+click opens it (Cmd+click on Mac).

## Changes in 0.4.0

- Linux port, contributed by @mjuliac and tested on KDE and Ubuntu by @alonsomaniaco:
  - Paths, images and drawings follow the rules of each system: case sensitivity on Linux, backslash separators and UNC paths on Windows.
  - Local documents go to the desktop Trash. If sending a document to the Trash fails, it is not deleted.
  - Network filesystems (NFS, SMB/CIFS, sshfs, GVFS, WebDAV, rclone and others) are detected from `/proc/mounts`. Deleting a document there needs an explicit confirmation and is permanent. If the mount cannot be determined, deletion is blocked.
  - Deleting folders from PluMd is not available on Linux; use the file manager.
  - The `.deb` registers `.md` and `.markdown` files with the desktop. The interface fonts fall back to Cantarell, Ubuntu, Noto Sans and DejaVu Sans Mono when Segoe UI or Cascadia Code are missing.
  - The workflow builds and tests both platforms on every Pull Request. The port was checked on Windows with the automated tests and a manual test before release.
- Thanks to both for the work and for the patience through the review rounds.

## Changes in 0.3.0

- Drawings with Excalidraw, contributed by @Ohkuninush (Archivo > Nuevo dibujo [File > New drawing]):
  - A drawing is a `.excalidraw.md` note in the same format as the Excalidraw plugin for Obsidian, so each program can open the other's files.
  - A new drawing is created straight away in your Downloads folder (changeable in the Dibujo [Drawing] tab) and is saved automatically a moment after each change.
  - The Dibujo tab has full screen (F11), grid, zen and read-only modes, fit to content, export to PNG or SVG, and inserting the drawing into the open note as an image in `imagenes/`.
  - The Excalidraw shape library (Biblioteca [Library]) is kept between sessions.
  - Excalidraw is loaded only when the first drawing is opened, so the editor starts as fast as before. The installer is about 2.5 MB larger than in 0.2.6 because it includes Excalidraw.
- Image size and position, also by @Ohkuninush: drag the handle at the bottom-right corner of an image to resize it (double-click it to restore the original size); the width is stored Obsidian-style in the description, `![text|300](path)`. Drag the image itself through the text to move it; Esc cancels.

## Earlier changes (0.2.1 to 0.2.6)

- Right-click menus in the editor, tables, tabs and folder panel (0.2.6, contributed by @Ohkuninush). Plugins can add entries to them (`contextMenu` targets `editor`, `editor-selection`, `editor-link`, `editor-image`, `editor-code`, `editor-table` and `tab`; see `docs/plugins/README.md`).
- Deleting a folder sends it to the Recycle Bin, and only if it is empty or holds nothing but `.md`, `.markdown` and `.txt` files (and subfolders with the same), on a fixed disk. Anything the panel does not show (other file types, hidden files, links) blocks the deletion, and the message says how many such files there are. Folders on network or removable drives are not deleted from PluMd.
- Copying an image or showing it in Explorer requires a saved document that PluMd is allowed to open.
- Documentation: the README is in English, with the Spanish version in `README.es.md`.

- Windows installer (NSIS) alongside the portable version.
- Tables: drag the header border to resize a column (double click to make them equal); the width is kept in the Markdown itself as dash counts in the delimiter row, the Pandoc convention. Cell text wraps instead of being cut.
- Tabs: all of them can be closed; with no documents open, a screen offers Nuevo [New] and Abrir [Open].
- Pasting images: Ctrl+V with a screenshot saves it as `imagenes/yymmdd_hhmm.png` next to the document and inserts the link. The document must be saved first.
- Folder panel: typing a path in the box and pressing Enter opens the folder dialog already placed there (for example `C:\Data` or `\\server\share`).
- Security: junctions and links leading outside the open folder are not listed or used; reading and saving only work on files chosen by the user or inside the open folder (plugins included); atomic saving with an error warning; remote images blocked until you click «Cargar» [Load].
- Deleting a file on a network drive is possible after a separate confirmation warning that it is permanent (there is no Recycle Bin). On local drives it goes to the Recycle Bin.
- Automated tests (`npm test`) on every Pull Request.

MIT licence.
