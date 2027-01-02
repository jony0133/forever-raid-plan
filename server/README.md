# The server

It keeps the roster and the edited texts. Put it online once, from this folder:

1. `npx wrangler login` and sign in to Cloudflare.
2. `npx wrangler deploy`. It shows the address of the server.
3. `npx wrangler secret put PASSWORD` and type the password for editors.
4. Put the address in `docs/config.js`.

The page itself is served from there too, out of `docs`. A guild's page has the address `/the-guild/<code>/<boss>`, which shows the guild and the boss in chats.

To update it with every push, connect the repository in Cloudflare: the Worker, **Settings**, **Builds**, branch `main`, root directory `/server`, deploy command `npx wrangler deploy`.

Editors sign in at the address of the page followed by `#admin`, or with Ctrl+Shift+E.

The boss guides (map, assignments, encounter, notes) are only shown to people who opened the guild's link once in that browser. Admins find it under **Guild link** in the admin column, where **New link** ends the old one. Everything from Warcraft Logs is open to all.

On a new, empty server the admin column shows **Load copy**: it fills the server once from a file `{ "roster": …, "ovr": … }`.

A new password signs everybody out. The last 20 saves are kept as a backup.
