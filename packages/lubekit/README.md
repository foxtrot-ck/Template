# @f-ck/lubekit

Build a site on the worker-sovereign profile gateway: a club's site, one worker's own site, a regional directory.
Everything a site learns about a worker comes from the gateway's API, and only what that worker granted the site.

```ts
import { createGatewayClient, readWebhook } from '@f-ck/lubekit';
import { toProfileView } from '@f-ck/lubekit/profile-view';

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
- **Ask on every page view.** `profiles()` and `isStillGranted()` ask the gateway who may be shown right now, never from
  a cache, and give nobody without a yes: a gateway that does not answer, or a site that was cut off, means an empty
  list. So render these pages per request (no `revalidate`, no static export), and do not keep the result between
  requests. The kit may cache the profile *texts* for five minutes; it checks them against the live answer each time.
- **Use the photo links as they come.** Every photo's `url` is this place's own link on the gateway, checked on every
  request. Do not download, re-host, proxy or optimise photos (no `/_next/image`): a copy outlives her decision.
- **Purge when told.** The gateway's webhook (`readWebhook`, header `X-WSP-Signature`) means: delete every copy you
  keep, now. It is the backup for the live question; drop your cache on every one.
- **Keep the token on the server.** The view models may run in the browser; the client may not.
- **Show the anonymous view to anonymous visitors.** Each profile comes as `directory` (what the worker signed for
  sites) and `public` (filtered with the schema's visibility defaults).

## Modules

| Import | What |
|---|---|
| `@f-ck/lubekit` | the client, the webhook, signatures, JCS, the audience filter, the schema's visibility defaults |
| `@f-ck/lubekit/profile-view` | the profile view model and `reportUrl()` (every profile page links to the report form) |
| `@f-ck/lubekit/profile-labels` | labels for the profile vocabulary |
| `@f-ck/lubekit/club-view` | the club record view model |
| `@f-ck/lubekit/roster-view` | "in now", "later today", the week |
| `@f-ck/lubekit/guest-chat` | the site's own route for the chat bubble (server: it holds the token) |
| `@f-ck/lubekit/guest-bubble` | the chat bubble itself (browser, no framework) |
| `@f-ck/lubekit/site-files` | a sandbox site's own private files at the gateway: its texts, pictures and looks (server: it holds the token) |
| `@f-ck/lubekit/preview-client` | a club's private preview of import drafts (unsigned; never public) |
| `@f-ck/lubekit/market` | the trade board's vocabulary and shapes (listings, posters, facts, cantons) |
| `@f-ck/lubekit/market-query` | its filters, order and paging (the gateway uses the same code) |
| `@f-ck/lubekit/market-client` | reads the public listings: `createMarketClient({ gatewayUrl })`. A fault is an error, never an empty board |

## Guest chat

Visitors write to the club without an account; the club answers in its console, where it also switches the chat on (off
at first). Two parts:

```ts
// a route of the site, e.g. app/api/guest-chat/route.ts
import { createGuestChat } from '@f-ck/lubekit/guest-chat';
const chat = createGuestChat({ gatewayUrl, directoryId, token, realm });
export { chat as GET, chat as POST, chat as DELETE };

// in the browser, once, on every page
import { mountGuestChat } from '@f-ck/lubekit/guest-bubble';
const unmount = mountGuestChat({ lang: 'de' }); // en, de, fr, it
```

Never cache the route. It reads the visitor's address from `x-forwarded-for` (the last one in it,
which the nearest proxy wrote; on Vercel the only one); behind more than one proxy pass `visitorIp`. Without an address messages are refused, because no limit or block could
hold. The address does not leave the site: the gateway gets a code that changes
every day.

On a woman's own page, pass her `profile` (her `profile_id`): the chat goes to her when the club chose that, else to the
club, and its first line says which. The site's own buttons open the chat with `openGuestChat()` from
`@f-ck/lubekit/guest-open`; it returns false when there is no chat to open, so the button can do what it did before.
With `quiet: true` the corner button comes only with an unread answer, and then stays while the page is open.

Colours, font and position are CSS properties on `[data-guest-chat]`, listed at the top of
`src/guest-bubble.ts`. If the site has a bar fixed to the top, set `--guest-chat-open-z` above the bar: on a small
phone the open chat reaches up there, and the bar would cover its close button. `--guest-chat-bottom` lifts the button
over a tab bar.

The package ships TypeScript source (Node 22+ with type stripping, or any bundler; in Next.js it needs
`transpilePackages: ['@f-ck/lubekit']` when installed from a registry). After a profile schema change, run
`npm run generate` here; a test fails until the generated visibility defaults match the schema.
