# Club site

A free, minimal site for a club on [f/ck.co](https://f-ck.co): the house, its hours and prices, and the women who
chose to be shown there, kept current by the gateway. It runs in your own Vercel account, on the Hobby plan.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffoxtrot-ck%2FTemplate&project-name=club-site&repository-name=club-site&stores=%5B%7B%22type%22%3A%22blob%22%2C%22access%22%3A%22private%22%7D%5D)

## From nothing to a live site

1. **Deploy.** The button copies this repository into your GitHub account, creates a Vercel project and a private
   Blob store for it, and builds it. Nothing to fill in.
2. **Open the new site.** It shows a code of eight letters and digits, open for 15 minutes.
3. **Link it.** In your club console on f/ck.co, go to **Site**, type the code, check the address, and link it. The
   site picks it up within seconds.
4. **Until we approve your club** the site says "Coming soon" and asks search engines not to index it.
5. **Make it yours.** Choose a look (Calm, Night, Warm) and an accent colour in the console, under Site. For your own
   domain, add it in the Vercel project under Settings, Domains.

What the site shows comes from your signed club record and from the women's own signed profiles, checked by
[@f-ck/lubekit](packages/lubekit). Every page view asks the gateway who may be shown: a woman who stops sharing with your
club is gone from the site at the next one, and her photos with her.

## Settings (all optional)

| Variable | What it does |
| --- | --- |
| `GATEWAY_URL` | Another gateway than f/ck.co's (its sandbox in a demo) |
| `FCKCO_REALM` | `sandbox` for a demo with invented data against f/ck.co's sandbox: every page says so, and search engines are asked to stay away |
| `SITE_LOCALE` | `en` or `de` for every visitor; by default the visitor's browser decides |
| `GATEWAY_DIRECTORY_ID`, `GATEWAY_TOKEN` | A site the operator registered by hand, instead of the code |

The site keeps its link (a directory id and its token) in the private Blob store. Without one on Vercel it says so.
On your own computer (`npm install`, then `npm run dev`) it keeps it in `.club-site/state.json`.

## Licence

AGPL-3.0-or-later.
