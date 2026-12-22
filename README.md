# PureRef Advanced (web)

Offline-first reference board with notes, connector lines, task progress, time log and reminders.
No build step, no dependencies.

## Publish on GitHub Pages
1. Copy the `docs/` folder into your repository and push.
2. Settings > Pages > Deploy from a branch > `main`, folder `/docs`.

## Run locally
`cd docs && python -m http.server 8000`, then open http://localhost:8000

## Controls
Left-drag: move. Right-drag: pan. Wheel: zoom. Double-click note: edit.
Drag the dot on an item to another item: connect. Click a line: remove it.
Delete: remove selected. Ctrl+Z / Ctrl+Y: undo / redo. F: fit all.
Drop or paste images onto the board.

## Data
Stored in this browser (IndexedDB). Use Export to back up. Nothing is uploaded.
Reminders fire only while the page is open.

This is commit

