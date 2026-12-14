# Card Keeper

A personal Magic: The Gathering inventory. Search your collection, add exact printings by collector number, and import or export a ManaBox CSV.

Quick entry accepts a set or a unique collector number, plus quantity, finish (`normal`, `foil`, `etched`), a three-letter language code, and condition. For example, `PLST LRW-7 normal ENG NM` adds Burrenton Forge-Tender from The List. When a number is ambiguous, add the set code.

## Run locally

You need Node.js 22, npm, Docker, and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

1. Run `npm ci`, then `supabase init` from the project root.
2. In the generated Supabase auth config, set the site URL to `http://localhost:5173` and allow that same redirect URL. Start the local stack with `supabase start`; it applies the migrations in this repository. Do not expose the local stack publicly.
3. Copy `.env.example` to `.env`. Run `supabase status` for your local API URL and keys. Use the URL for both URL variables, the publishable (or local anon) key for both publishable-key variables. For optional persistent Scryfall caching, set `CARD_KEEPER_CACHE_WRITER_EMAIL` to your verified account and set the local service-role key. Never put the service-role key in a `VITE_` variable, a commit, or frontend code.
4. Start the app and open `http://localhost:5173`:

   ```sh
   node --env-file=.env node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort
   ```

5. Create a local account. If email confirmation is enabled, use the local email catcher shown in `supabase status`.

Run `npm test` for the test suite and `npm run build` for the Node build. To serve it, provide the server environment as above and run `node --env-file=.env .output/server/index.mjs`. Client URL and publishable key are configured at build time. A hosted installation needs its own Supabase project, auth redirect settings, and deployment security; it is not connected to anyone else's inventory.

Card data and artwork come from [Scryfall](https://scryfall.com/); the schema supports importing optional price and identifier data from [MTGJSON](https://mtgjson.com/). This app is not affiliated with Wizards of the Coast. The repository does not include a card-image library or a real collection. Automatic MTGJSON synchronization is not enabled in this release.
