# markdown-share

Cloudflare Worker backend for the Markdown tool. Three responsibilities:

- **Share Snapshots** — JSON documents in KV (`share:<id>`, 90-day TTL), with a
  per-snapshot delete token.
- **Media storage** — content-addressed bytes in KV (`media:<sha256[:32]>`, 90-day
  TTL, refreshed on every upload).
- **Live Share** — a Durable Object (`LiveRoom`) that relays binary Yjs/awareness
  frames between clients. It never persists document content; only the room
  capabilities are stored.

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/share` | body `{ content, mode: "view"|"edit", title }` → `201 { id, deleteToken }` |
| GET | `/api/share/:id` | → `{ content, mode, title, createdAt }` or `404` |
| DELETE | `/api/share/:id` | requires `x-delete-token` header → `204` |
| PUT | `/api/media` | raw bytes + `Content-Type` → `{ url }` |
| GET | `/api/media/:id` | streams bytes (CORS `*`) |
| GET | `/live-room/:roomId` | WebSocket upgrade (Live Share) |

CORS is enforced on every response: the request `Origin` must be listed in
`ALLOWED_ORIGINS`, be a `localhost`/`127.0.0.1` origin, or be the literal
`null`. Requests without an `Origin` header (non-browser clients) are allowed.
`GET /api/media/:id` is public (CORS `*`) so exported HTML can embed media.

## Local development

```sh
npm install
npx wrangler dev --local
```

KV and the Durable Object are simulated locally; the worker listens on
`http://localhost:8787` by default.

## Deploy

1. `npm install`
2. `npx wrangler kv namespace create SHARE_KV` — paste the returned id into
   `wrangler.toml` (`REPLACE_WITH_KV_NAMESPACE_ID`).
3. Set `ALLOWED_ORIGINS` in `wrangler.toml` to your app origin
   (`REPLACE_WITH_APP_ORIGIN`); comma-separate multiple origins.
4. `npx wrangler deploy`
5. In the Next.js app set
   `NEXT_PUBLIC_MARKDOWN_SHARE_URL=https://<your-worker-url>` (e.g. in
   `.env.local`) so the Markdown tool can reach this backend.
