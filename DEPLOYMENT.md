# EA ARCHITECT — Cloudflare Pages

This is a frontend-only site. No database, user accounts, browser storage, or submission backend is included.

## Static deployment

- Build command: `bun run build:static`
- Output directory: `dist-pages`
- Configure the public `VITE_TURNSTILE_SITE_KEY` in your Pages build environment. Use a real Turnstile widget whose allowed hostnames include your domain. Never add a Turnstile secret to this frontend.
- The separate static export mounts the same page in React and emits external JavaScript and CSS only, with no server or inline script. The existing TanStack Start build remains in place for the Lovable preview.
- `public/_headers` is copied into the static output and contains the requested Pages CSP and security headers. No production source maps are emitted.
- Replace the placeholder security contact in `public/.well-known/security.txt` before deployment.

## Submission endpoint (not included)

Provide your own same-origin `/api/submit` endpoint separately. The frontend sends one multipart POST containing the specified order fields, honeypot, Turnstile response and image files. Successful non-HTML 2xx responses show the receipt; errors and 30-second timeouts show the generic retry message. The endpoint must verify Turnstile with its server-held secret, reject honeypot entries, validate all fields and file contents independently, apply request limits and protect submissions. Client validation alone is not security.

The frontend is intentionally locked without a configured public site key and a successful Turnstile challenge. No success is simulated. Without an endpoint it cannot accept orders. A retry requires a fresh challenge and an explicit click, never an automatic network retry.

All strategy details and files stay only in React memory. After success only the bot name and contact are retained temporarily to display the requested receipt; starting a new project clears that receipt too.