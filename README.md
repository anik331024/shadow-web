# Employment Passport — Prototype v0.5 (shadow build)

A **lightweight prototype** of the Employment Passport app. Same core idea as the
full `web/` app, but intentionally smaller and built with plain
`index.html` + `style.css` + `app.js` (vanilla JS, **no build step, no backend**).
All data lives in the browser's `localStorage`.

It's the "v0.5 that came before" the polished Arwes/cyberpunk app in `web/`:
a clean, modern-ish UI with just the essential features.

## Features

| Role | Can do |
|------|--------|
| **Training Center** | Issue a skill certificate (a content **hash** is computed + "anchored") |
| **Worker** | See own certificates, **search** jobs, apply, track applications, view auto-generated **contracts** |
| **Company** | Post jobs, see applicants + their certs, **verify** a cert's anchor hash, **hire** (auto-creates a signed contract, marks job filled) |
| **BMET (Admin)** | Network stats, **revoke** fraudulent certificates, per-center **trust scores**, full **activity log**, reset demo |

Core flow: *Training Center issues a cert → Worker searches & applies to a job →
Company verifies the cert on-chain-style → hires → a contract is generated → BMET
can revoke fraud, which lowers that center's trust score.*

Extras over the old v0.1: tabbed portals, toast notifications, certificate hashing
+ verification, certificate revocation, per-center trust scores, auto-generated
contracts, job search, worker DID-lite identity, and an activity log.

## Still intentionally NOT included
Real crypto/blockchain, a real backend, real auth, and the full app's extra actors
(agency, bank, ministry, RJSC, BFIU) and flows (reviews, endorsements, enforcement,
data-flow visualization). Those all live in the full `web/` app.

## Run it

```
cd shadow-web
python3 -m http.server 8000
# then open http://localhost:8000
```

(or just open `index.html` directly in a browser)

## Demo logins

| Role | Name field | Password |
|------|-----------|----------|
| Worker | type any name | `worker123` |
| Training Center | — | `ttc123` |
| Company | type company name | `comp123` |
| BMET Admin | — | `bmet123` |

Seeded so you can try the flow immediately: worker **Rahim Uddin** has a *Welding L3*
cert, **Gulf Construction** has a *Construction Welder* job needing *Welding*. Log in
as Gulf Construction (`comp123`) → Applicants tab to verify & hire once Rahim applies.
