# SCC — Sheriff's Communications Center

Created by **cirano**.

A dispatch tycoon game: run the LSSD dispatch console for Los Santos County. Start in Davis, then grow until you cover the whole county up to Paleto Bay.

## Play
- **In a browser / GitHub Pages:** open `index.html`. To host it, push the folder to a GitHub repo, then enable *Settings → Pages → Deploy from branch (main, / root)*. It's plain HTML/JS with no build step.
- **Desktop:** double-click **`Play SCC.bat`**. It opens the Electron window (F11 toggles fullscreen). If `node_modules` is missing, run `npm install` once. Until then the launcher falls back to Microsoft Edge app mode. Build a standalone `.exe` folder with `npm run package` (output goes to `dist/SCC-win32-x64/SCC.exe`).

## Saves
Progress is stored in the browser's `localStorage` (per site), so each player keeps their own saves:
- `scc_save` holds the current watch, with `scc_save_bak` as the previous good copy (used automatically if the main save is damaged).
- `scc_meta` holds Challenge Coins, perks, daily challenges and commendations. It survives prestige.

Saves are **forward-compatible**. On load, `S.migrate()` (in `js/game.js`) fills in new fields from defaults and drops anything the current build no longer knows. Routes are rebuilt, so updating the game never wipes players' progress.

When you publish an update:
1. Bump `?v=N` on the script/style tags in `index.html` (search-and-replace `?v=21`), so browsers fetch the new files instead of cached ones.
2. If you change the *shape* of the save in a way defaults can't cover, bump `S.SAVE_VERSION` and add a step to `S.migrate()`.
3. Don't rename the `scc_*` keys, or everyone's saves will appear empty.

## Files
- `js/data.js`: stations, units, calls, codes, upgrades, sergeants, perks and weather (tune the game here)
- `js/streets.js`: the hand-laid street map (freeways, boulevards, county roads, neighborhood blocks)
- `js/roads.js`: builds the road graph from the street map (intersections, routing)
- `js/game.js`: simulation (calls, dispatch, patrol, suspects, economy, weather, saves, prestige)
- `js/goals.js`: daily challenges and commendations
- `js/map.js`: tactical map renderer
- `js/ui.js`, `js/main.js`, `style.css`, `index.html`: interface
