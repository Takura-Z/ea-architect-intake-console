# EA Architect

A secure order-intake web app for a freelance MetaTrader 5 / MT4 Expert Advisor development service. Clients describe their trading strategy, upload chart screenshots, and submit an order. The developer receives it, neatly formatted, in Telegram within seconds.

**Live demo:** https://ea-architect-intake-console.ea-architect.workers.dev/

## Why I built it

I needed a free, always-on way for clients to send trading rules and screenshots without chasing details across chat apps. This replaced an earlier Streamlit prototype that went to sleep when idle.

## Features

- Four-step intake form: bot setup, strategy logic, risk and capital, review and submit
- Image uploads (entry and exit screenshots, optional EA background)
- Orders delivered to a private Telegram chat as text plus images
- Dark terminal-style UI, responsive on desktop and mobile
- Runs 24/7 on a free hosting tier

## Tech stack

- TanStack Start, React, TypeScript, Tailwind CSS, Vite
- Cloudflare Workers (hosting and the `/api/submit` server route)
- Cloudflare Turnstile (bot protection)
- Telegram Bot API (order delivery)
- Vitest and Testing Library for tests

## How it works

```
Browser form  ->  /api/submit (Cloudflare Worker)  ->  Telegram Bot API  ->  Developer
                     |
                     +-- verifies Turnstile token, validates every field and file
```

## Security measures

- Server-side validation of every field (lengths, ranges, allowed values); client-side checks are for usability only
- Cloudflare Turnstile verified on the server, plus a honeypot field
- Same-origin check on the API endpoint
- Uploads accepted only as PNG, JPEG or WebP, identified by file signature rather than file name, with per-file and total size limits
- Telegram messages sent as plain text, so user input cannot inject markup
- No secrets in the repository: the bot token, chat ID and Turnstile secret are encrypted Cloudflare environment secrets
- Generic error responses; user data is never logged

## Project structure

```
src/components/order-form.tsx   multi-step form UI
src/lib/order.ts                form model, validation, payload builder
src/lib/submit.ts               server-side validation and Telegram delivery
src/routes/api/submit.ts        API route
```

## Run locally

```sh
npm install
npm run dev
```

Production needs these Cloudflare secrets: `TURNSTILE_SECRET_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and the build variable `VITE_TURNSTILE_SITE_KEY` (a public key).

## Roadmap

- Quote and deposit workflow
- Custom domain
