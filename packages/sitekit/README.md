# @f-ck/sitekit

Build a site on the worker-sovereign profile gateway: a club's site, one worker's own site, a regional directory.
Everything a site learns about a worker comes from the gateway's API, and only what that worker granted the site.

```ts
import { createGatewayClient, readWebhook } from '@f-ck/sitekit';
import { toProfileView } from '@f-ck/sitekit/profile-view';

const gateway = createGatewayClient({
  gatewayUrl: process.env.GATEWAY_URL!,   // the gateway's origin
  directoryId: process.env.DIRECTORY_ID!, // this site's id on the gateway
  token: process.env.DIRECTORY_TOKEN!,    // this site's bearer token (server only)
});

const profiles = await gateway.profiles();             // verified, granted; `directory` and `public` audiences
if (!(await gateway.isStillGranted(id))) return notFound(); // before one profile's page
const clubs = await gateway.clubs('public');
const roster = await gateway.clubRoster(clubId, { from, to });
```

## What every site must do

- **Never show an unchecked profile.** The client verifies every projection's Ed25519 signature (RFC 8785 JCS,
  purpose `wsp/public-projection/v1`) and drops anything that fails, is not granted, or answers for another site.
- **Purge when told.** `403 { purge: true }` drops the profile at once (`isStillGranted`). The gateway's webhook
  (`readWebhook`, header `X-WSP-Signature`) means: delete every copy you keep, now. Cache gateway answers for at most
  five minutes, and drop the cache on every webhook.
- **Keep the token on the server.** The view models may run in the browser; the client may not.
- **Show the anonymous view to anonymous visitors.** Each profile comes as `directory` (what the worker signed for
  sites) and `public` (filtered with the schema's visibility defaults).

## Modules

| Import | What |
|---|---|
| `@f-ck/sitekit` | the client, the webhook, signatures, JCS, the audience filter, the schema's visibility defaults |
| `@f-ck/sitekit/profile-view` | the profile view model and `reportUrl()` (every profile page links to the report form) |
| `@f-ck/sitekit/profile-labels` | labels for the profile vocabulary |
| `@f-ck/sitekit/club-view` | the club record view model |
| `@f-ck/sitekit/roster-view` | "in now", "later today", the week |
| `@f-ck/sitekit/guest-chat` | the site's own route for the chat bubble (server: it holds the token) |
| `@f-ck/sitekit/guest-bubble` | the chat bubble itself (browser, no framework) |
| `@f-ck/sitekit/preview-client` | a club's private preview of import drafts (unsigned; never public) |

## Guest chat

Visitors write to the club without an account; the club answers in its console, where it also switches the chat on (off
at first). Two parts:

```ts
// a route of the site, e.g. app/api/guest-chat/route.ts
import { createGuestChat } from '@f-ck/sitekit/guest-chat';
const chat = createGuestChat({ gatewayUrl, directoryId, token, realm });
export { chat as GET, chat as POST, chat as DELETE };

// in the browser, once, on every page
import { mountGuestChat } from '@f-ck/sitekit/guest-bubble';
const unmount = mountGuestChat({ lang: 'de' }); // en, de, fr, it
```

Never cache the route. It reads the visitor's address from `x-forwarded-for` (the last one in it,
which the nearest proxy wrote; on Vercel the only one); behind more than one proxy pass `visitorIp`. Without an address messages are refused, because no limit or block could
hold. The address does not leave the site: the gateway gets a code that changes
every day. Colours, font and position are CSS properties on `[data-guest-chat]`, listed at the top of
`src/guest-bubble.ts`.

The package ships TypeScript source (Node 22+ with type stripping, or any bundler; in Next.js it needs
`transpilePackages: ['@f-ck/sitekit']` when installed from a registry). After a profile schema change, run
`npm run generate` here; a test fails until the generated visibility defaults match the schema.
