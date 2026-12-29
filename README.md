# Forever raid plan & play test

A raid plan for WoW Forever: the bosses of Hyjal Summit and the last four of Barrow Deeps, with maps, assignments, the top logs, a replay of the fastest kill, and fights to practise in the browser.

**Page:** https://jony0133.github.io/forever-raid-plan/

## Folders

| Folder | What it is |
| --- | --- |
| `docs` | The page. GitHub Pages serves it as it is, nothing has to be built. After a change to `barrow.js`, `sandbox.js`, `start.js` or `config.js`, raise its `?v=` number where it is loaded |
| `server` | A small Cloudflare Worker that keeps the roster and the edited texts, see [server/README.md](server/README.md) |
| `update` | Fetches the newest logs, see below |
| `tests` | `npm test` checks the server and the update. `node tests/dev.mjs` runs page and server on your computer |

## Logs update themselves

Every morning, and whenever someone with write access starts **Actions > Update logs > Run workflow**, GitHub asks Warcraft Logs for the best log of every spec and the fastest kill of every boss. Replays, consumables, damage taken and cooldowns follow the new kill. Whatever cannot be read keeps its old version, and the run then shows as failed with the reason.

A full update takes one to two hours, because a key may only ask for 250 ranking lists an hour and the update waits for the next hour. Naming single bosses under **Run workflow** is quicker.

This needs a Warcraft Logs key of your own: make a client on https://www.warcraftlogs.com/api/clients/ and save its two values under **Settings > Secrets and variables > Actions** as `WCL_ID` and `WCL_SECRET`. Until then the update does nothing.

The maps, assignments and tips are written by hand and stay as they are.

## Roster

The roster is not in this repository. It is on the server and only shown to people who know the password.

Every guild has a plan of its own: a roster, texts, maps, a name, an emblem and a colour. Anyone can start one on the page and gets a link (`?g=code`). The link shows the plan, the password of that guild changes it. Without a link the page shows only what comes from the logs.

World of Warcraft and Blizzard Entertainment are trademarks or registered trademarks of Blizzard Entertainment, Inc. This is a fan page, not made or endorsed by Blizzard. Game pictures belong to Blizzard. Logs come from [Warcraft Logs](https://www.warcraftlogs.com).
