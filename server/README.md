# The server

It keeps the roster and the edited texts. Put it online once, from this folder:

1. `npx wrangler login` and sign in to Cloudflare.
2. `npx wrangler deploy`. It shows the address of the server.
3. `npx wrangler secret put PASSWORD` and type the password for editors.
4. Put the address in `docs/config.js`.

A new password signs everybody out. The last 20 saves are kept as a backup.
