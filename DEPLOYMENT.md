# EA ARCHITECT — Cloudflare Workers

The TanStack Start application and its `/api/submit` server route deploy together to Cloudflare Workers. No Lovable Cloud, database, user accounts or browser storage is used.

## Build and deploy

- Build command: `bun run build`
- Deploy command: `npx wrangler deploy`
- `wrangler.jsonc` points to the generated Worker at `dist/server/index.mjs` and static assets at `dist/client`.
- Configure `TURNSTILE_SECRET_KEY`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` as Cloudflare Worker secrets or variables. The server route reads them only from `cloudflare:workers` environment bindings; do not put them in frontend code or `VITE_*` variables.
- Configure the public `VITE_TURNSTILE_SITE_KEY` in the build environment. Use a real Turnstile widget whose allowed hostnames include your domain.
- Replace the placeholder security contact in `public/.well-known/security.txt` before deployment.

## Submission endpoint

The frontend sends one multipart POST to `/api/submit` containing the order fields, honeypot, Turnstile response and image files. The route independently checks the request origin, content length, honeypot and Turnstile response; validates all fields; verifies PNG, JPEG and WebP magic bytes and file limits; then forwards the order and images to Telegram. Successful non-HTML 2xx responses show the receipt. Errors and 30-second timeouts show the generic retry message.

The frontend remains locked without a configured public site key and successful Turnstile challenge. No success is simulated. A retry requires a fresh challenge and an explicit click, never an automatic network retry.

All strategy details and files stay only in React memory in the browser. After success only the bot name and contact are retained temporarily to display the receipt; starting a new project clears that receipt too.
