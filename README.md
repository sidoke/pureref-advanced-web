# PureRef Advanced (web)

Offline-first reference board with sturdy notes, 20-point connector lines, discrete size snapping, themed UIs, task progress, time log, and reminders.
No build step, no dependencies.

## Publish on GitHub Pages
1. Copy the `docs/` folder into your repository and push.
2. Settings > Pages > Deploy from a branch > `main`, folder `/docs`.

## Run locally
`cd docs && python3 -m http.server 8000`, then open http://localhost:8000

## Controls
- **Move / Pan / Zoom**: Left-drag to move (`Shift` snaps to grid), Right-drag or middle-drag to pan, Wheel to zoom, `F` to fit all, `+`/`-`/`0` zoom controls.
- **20-Point Lines**: Hover any card to reveal 5 dots on all 4 sides. Drag any dot to any dot on any card (or press `L` for click-to-connect mode). Drag either endpoint handle on an existing line to re-attach it freely. Click a line to remove it (`Ctrl+Z` to undo).
- **Discrete Resizing**: Drag the concentric bottom-right corner handle or press `[` / `]` to lock cleanly to the next size step.
- **Notes**: `N` new note, Double-click or `Enter` to edit, `Esc` to finish, `C` cycle color.
- **Themes (`1`–`7` or `T`)**: Graphite, Cinema night, Playlist, Golden diner, Candy park, Blueprint, Daylight.
- **Grid (`G`)**: Drafting lines, Dot matrix, or Clean canvas.
- **Shortcuts (`H`)**: Transparent side rail with every command clickable by mouse.
- **Images**: Drop, paste, or press `I` to add images.

## Data
Stored locally in this browser (IndexedDB). Use Export (`E`) to back up. Nothing is uploaded.
Reminders fire only while the page is open.
