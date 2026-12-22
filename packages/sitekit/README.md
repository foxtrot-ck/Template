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
| `@f-ck/sitekit/preview-client` | a club's private preview of import drafts (unsigned; never public) |

The package ships TypeScript source (Node 22+ with type stripping, or any bundler; in Next.js it needs
`transpilePackages: ['@f-ck/sitekit']` when installed from a registry). After a profile schema change, run
`npm run generate` here; a test fails until the generated visibility defaults match the schema.
