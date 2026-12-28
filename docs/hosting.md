# Hosting Roundup

[Back to Roundup](../README.md)

## Private deployment for friends

Use a dedicated HTTPS domain and a single trusted host with Node 22+, Caddy with basic_auth support, and persistent storage. Share only `out/share/index.html` for offline use. Never serve the project directory or expose port 4173 publicly.

1. Install the project without your local profile, .env, backups or out directory. Run `npm ci` and `npm run discover -- --days 60` on the host. Keep the app working directory writable by its service account.
2. Point a domain to the host. Set `ROUNDUP_ORIGIN=https://roundup.example.org` in the Node service environment, substituting the actual origin without a trailing slash. Run `npm run serve` under a service manager. Hosted mode serves only the blank-profile report. Gmail sync stays local-only.
3. In the supplied Caddyfile replace alice and bob with individual usernames using letters, numbers, underscores or hyphens. Use distinct lowercase names. Generate a different password hash interactively for each user with `caddy hash-password`. Set `ROUNDUP_DOMAIN` to the hostname alone and the corresponding `ALICE_HASH` and `BOB_HASH` in Caddy's environment. Pass hashes literally. Add one line per additional user. Validate with `caddy validate --config Caddyfile --adapter caddyfile` and run Caddy with this configuration on the same host as Node.
4. Caddy authenticates each request and overwrites X-Roundup-User. Node trusts that local proxy. Use a host without untrusted local users or processes. Verify anonymous requests require authentication, then sign in with two separate browser profiles and check backup isolation. Use separate browser profiles on shared machines because browser storage and HTTP credentials persist.
5. Each user can explicitly save or restore their account backup in **My profile**. Data is stored in plaintext under `out/accounts/`. Protect that directory and back it up before replacing the deployment. The latest upload replaces that user's previous backup. The server operator can read it. Discovery results are shared. All users can trigger refresh and use any configured AI key, so leave AI disabled unless you intend to cover the cost.


## Roundup on Sites

The public dashboard opens in guest mode. A guest's browser holds their profiles and tracker. To move to a signed-in account, download a backup first, sign in under My profile, restore the file and choose Save to account. Account backups use a separate storage key for each signed-in visitor.

Refresh checks Bharat.digital, Inc42, Entrackr, YourStory and public VCCircle headlines, YC and mapped company sites. A new funding report alone does not qualify a company for Explore. Counts compare eligible startups, addresses and role titles with the last scan across all profiles. NEW lasts seven days after a startup enters the eligible set. The funding date is the latest report, while Last scan is the completion time in India. Failed sources are listed separately. The hosted scan is shared. Keep the tab open during an interactive scan. The scheduled poll procedure is in roundup-site/README.md.

Run `npm run discover -- --days 60` and `npm run build:worker`. This produces `roundup-site/worker/index.js`. The generated Worker uses a blank report and the public source caches. Keep the deployment checkout separate from this source repository.

The hosted entry requires an R2 binding named `BUCKET` and a platform that strips untrusted identity headers and supplies an authenticated `oai-authenticated-user-id`. Do not trust a user-supplied identity header. Use the Node server behind Caddy for a private deployment.

### Daily refresh

The public instance has an external daily schedule at 09:00 Asia/Kolkata. A clone needs its own scheduler. Send a JSON POST containing `{}` to `/refresh` on the hosted Worker. Set Origin to the site origin and Content-Type to application/json. While state is running, POST the same request to `/status` every three seconds. Each request advances one batch. Stop on done or failed, and time out after 15 minutes. Check the dashboard's last scan time and warnings. The local Node server runs the full scan as a child process instead.
