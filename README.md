# FoldPDF

Made by [Ruhtra](https://github.com/ablambot) · [Email](mailto:lambotarthur19@gmail.com) · [Report an issue](https://github.com/ablambot/free-pdf-editor/issues/new)

GitHub issues are public. Please describe how to reproduce the problem without sharing personal information or confidential PDFs.

A local browser PDF editor built with React, TypeScript, Vite, Tailwind, PDF.js and pdf-lib. Files are processed locally. Unsaved edits can save one recovery draft in this browser's IndexedDB, including source files and placed images or signatures. Documents containing protected sources skip draft storage. Exporting the full document successfully or closing it in the editor clears the draft. Download a copy before closing the tab.

## Development

Install Node.js 24 or newer. Run `npm ci` and `npm run dev`. Run `npm run build` to type-check and generate the static site in `dist/`. Serve that directory at the site root over HTTPS or localhost. For a subpath, run `npm run build -- --base=/pdf-editor/` and serve the output under that path. The build copies the PDF.js worker resources, fonts and character maps locally.

Run `npm test` with Google Chrome installed. The Playwright test generates its own PDF, edits it in Chrome, reopens downloads with pdf-lib and saves screenshots in `.test/`.

## Editing

Drop files in order to merge. Ctrl-click or Cmd-click thumbnails for multiple pages. Alt + Up or Down moves a focused thumbnail. Hold Space to pan. Use Ctrl or Cmd with Z, Shift + Z and S for undo, redo and export.

Click to place an image after choosing or pasting it. Drag a replacement over a detected image in Edit image mode. Use a text object's upper-left handle to move it. Drag rectangles for highlighting and text markup. The eraser removes whole added objects.

## Export limits

- **Masks are visual only.** Original content can be recovered. Never use this workflow for secure redaction.
- Text replacement approximates fonts and samples the background. Rotated text, complex image transforms, patterned backgrounds and scans may require manual adjustment. There is no OCR. Local Unicode fonts cover common Latin and currency characters. You can cancel export or remove unsupported characters in the downloaded copy.
- Editable export preserves supported AcroForm controls and writes notes as PDF annotations. Page graphics become permanent content. Multi-page field names receive page prefixes. Complex shared field hierarchies, XFA, document scripts, bookmarks and existing digital signatures may not survive rebuilding.
- After confirmation, protected and XFA inputs export as unencrypted rasterized pages with edits on top. Check the static preview for missing dynamic content. Blank fallback pages block export. They lose original searchable text and form interactivity.
- Large files and many high-resolution images can exhaust browser memory. Test the output before relying on it.
