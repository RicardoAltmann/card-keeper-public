# Card Keeper

A personal Magic: The Gathering inventory. Search your collection, add exact printings by collector number, import ManaBox or Moxfield collections, and export to ManaBox.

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


## Importing Moxfield

Export the **collection** as CSV (not a decklist). In Card Keeper choose **More → Import**, select the file, and review the preview before saving. It matches a Scryfall ID when supplied; otherwise it requires the exact edition, collector number and language, including The List collector numbers. Quantity, normal/foil/etched, condition, language and altered flags are preserved. Proxies and rows without an exact match are listed and not imported. Tags, trade counts and historical purchase prices are not imported. Large lists are batched; split files with more than 100 unique non-English printings without IDs.

For a deck, open **More → Download / Export → Copy for Moxfield**, then **More → Import → Paste from Moxfield** in Card Keeper. Unlike Copy Plain Text, this includes set and collector number. Choose the language, condition and finish for unmarked lines before checking the printings. Review the matches and skipped lines, then confirm only the cards you own. Considered cards and lines without exact printing information are not added. Pasting does not fetch anything from Moxfield or synchronize your collection.

## License and card data

The [MIT License](LICENSE) covers original Card Keeper code and documentation, not third-party libraries, upstream data, Magic artwork, logos or trademarks. Those materials remain subject to their own terms. Card Keeper is unofficial fan content and is not approved or endorsed by Wizards of the Coast. Materials belonging to Wizards remain its property (© Wizards of the Coast LLC). See the [Wizards Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) and [Scryfall API guidance](https://scryfall.com/docs/faqs/i-m-having-trouble-accessing-the-scryfall-api-or-i-m-blocked-17).
