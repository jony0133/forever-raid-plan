# Forever raid plan & play test

A raid plan for WoW Forever: the bosses of Hyjal Summit and the last four of Barrow Deeps, with maps, assignments, the top logs, a replay of the fastest kill, and fights to practise in the browser.

**Page:** https://jony0133.github.io/forever-raid-plan/

## Folders

| Folder | What it is |
| --- | --- |
| `docs` | The page. GitHub Pages serves it as it is, nothing has to be built |
| `server` | A small Cloudflare Worker that keeps the roster and the edited texts, see [server/README.md](server/README.md) |
| `tests` | `npm test` checks the server. `node tests/dev.mjs` runs page and server on your computer |

The roster is not in this repository. It is on the server and only shown to people who know the password.

World of Warcraft and Blizzard Entertainment are trademarks or registered trademarks of Blizzard Entertainment, Inc. This is a fan page, not made or endorsed by Blizzard. Game pictures belong to Blizzard. Logs come from [Warcraft Logs](https://www.warcraftlogs.com).
