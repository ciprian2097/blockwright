# Blockwright

A private, ad-free block puzzle that installs on a phone (PWA) and works offline.
Plain HTML, CSS and JavaScript: no build step, no server, no accounts. Scores stay on the device.

- Fit pieces on the 8×8 bench; full rows and columns clear.
- Consecutive clears build a streak that multiplies points.
- Optional shelf (Settings, off by default) holds one piece for later.
- Clearing the whole bench moves on to the next of seven materials.

## Run

    npm start      # http://localhost:8080
    npm test       # rules
    node tools/simulate.js   # difficulty check with a bot

## Publish

Serve this folder as is from any static HTTPS host (no build command, output directory `/`).
After every change, bump `VERSION` in `sw.js`, otherwise phones keep the old files.

## Layout

`js/core.js` rules · `js/materials.js` block textures · `js/audio.js` synthesised music and effects · `js/main.js` drawing, input, dialogs
