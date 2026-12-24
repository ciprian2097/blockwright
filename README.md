# Blockwright

A private, ad-free block puzzle that installs on a phone (PWA) and works offline.
Home screen, saved game, settings, seven looks. Plain HTML, CSS and JavaScript: no build step, no server, no accounts. Scores stay on the device.

- Fit pieces on the 8×8 board; full rows and columns clear.
- Consecutive clears build a combo that multiplies points.
- Assisted deals three pieces that each have a good spot of their own, whenever the board allows it. Easy (default) does the same, but in one set out of four a piece is random. Normal helps now and then. Every set fits. Chosen before a game starts and fixed until it ends.
- The voice praises big clears and runs of smaller ones, with a rest in between: `public/js/praise.js`.
- Optional hold slot (Settings, off by default) holds one piece for later.
- Clearing the whole board moves on to the next of seven materials.

## Run

    npm start      # http://localhost:8080
    npm test       # rules
    node tools/simulate.js   # difficulty check with a bot
    node tools/audio-check.cjs out   # renders sounds to WAV and measures them (needs Playwright)

## Publish

Cloudflare: import the repository, leave the build command empty, deploy command `npx wrangler deploy`.
Any other static HTTPS host: no build command, output directory `public`.
After every change, bump `VERSION` in `public/sw.js`, otherwise phones keep the old files.

## Layout

In `public/`: `js/core.js` rules · `js/materials.js` block textures · `js/audio.js` synthesised music and effects · `js/main.js` drawing, input, dialogs

Font: Fredoka, SIL Open Font License (`public/fonts/LICENSE.txt`).
