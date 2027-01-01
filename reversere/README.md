# ReverseRE

Start from your cash, not from a listing. ReverseRE turns available cash into a maximum U.S. purchase
price for a non-resident investor, then shows which properties cover their own mortgage.

## Run it

Needs Node.js 22.

```bash
npm install
cp .env.example .env.local   # optional: every value can stay empty
npm run dev                  # http://localhost:3000
```

Without API keys the app uses 83 invented homes from `data/mock-properties.json` and labels them as sample data.

| Command | Does |
| --- | --- |
| `npm test` | Math engine, cache and provider tests |
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm run db:generate` | New migration after editing `lib/db/schema.ts` |
| `npm run data:mock` | Rebuild the sample data |
| `npm run icons` | Rebuild the PNG icons from `icon.svg` |

The service worker runs in production builds only.

## Deploy on Coolify

1. New resource, pick this repository, set **Base Directory** to `/reversere` and **Build Pack** to Dockerfile.
2. Port: `3000`.
3. Add a persistent **volume** mounted at `/app/storage`. Without it, each deploy erases saved deals. For a
   bind mount, run `chown 1000:1000` on the host folder first.
4. Set the variables from `.env.example`. Leave `DATABASE_URL` out: the image sets it.
5. Set `APP_PASSWORD`. Without it, anyone with the URL can edit your deals and spend your API credits.
6. Use HTTPS. Installing the app and offline mode need it.

Migrations run on first use. The image has a health check at `/api/health`.

## The math

```
C    = P × (down% + closing%) + months × PITIA(P)
P    = (C − months × HOA) / (down% + closing% + months × k)
k    = (1 − down%) × payment factor + (tax rate + insurance rate) / 12
DSCR = gross rent / PITIA
```

PITIA is linear in price, so the answer is exact, with no iteration. The headline price uses average tax and
insurance rates for the state and no HOA. Each listing is then checked against your cash with its own numbers.

- **Net cash flow** is rent minus PITIA. Vacancy, management and repairs are left out until you raise the
  operating costs slider.
- **Move-in equity** is home value minus loan balance.
- **Net proceeds** is move-in equity minus 6% selling costs, before tax.
- State tax, insurance and rent ratios in `lib/states.ts` are planning approximations. Get real quotes before you offer.

## Live data and API credits

| Action | RentCast calls |
| --- | --- |
| Open a new state | 2 (sale listings, rental listings) |
| Cross into a new price band ($200k, $400k, $800k, $1.6M, $3.2M) | 1 |
| Check rent and tax on one property | 2 |
| Move any slider inside a band, or repeat any of these within 24 hours | 0 |

- A search loads the 500 most recently seen listings for the state and band, not the whole market.
- Rent starts as the median of nearby rental listings with the same bedroom count. Where there are too few, it
  falls back to a state average and the card says so. The check button replaces it with RentCast's estimate.
- Multi-family buildings are excluded: RentCast estimates rent for one unit, not the building.
- RentCast has no insurance data, so insurance is always an estimate.

## Layout

```
app/               pages and API routes
components/        screens; components/ui holds the shadcn/ui parts
lib/engine/        pure math: mortgage, reverse solver, analysis, hold simulator
lib/providers/     rentcast, fred and mock adapters behind one interface
lib/client/        browser state, IndexedDB deals, data hooks
lib/cache.ts       24-hour provider cache
lib/db/, drizzle/  schema and migrations
public/sw.js       offline support
```

To add a listing source, implement `ListingProvider` in `lib/providers/types.ts` and return it from `lib/providers/index.ts`.
