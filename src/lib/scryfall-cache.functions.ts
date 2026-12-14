import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const CacheRow = z.object({
  scryfall_id: z.string().min(1).max(64),
  data: z.unknown(),
  image_url: z.string().url().nullable().optional(),
  fetched_at: z.string().optional(),
});

export const upsertScryfallCache = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { rows: unknown }) =>
    z.object({ rows: z.array(CacheRow).min(1).max(200) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const writer = process.env.CARD_KEEPER_CACHE_WRITER_EMAIL?.trim().toLowerCase();
    const email = typeof context.claims.email === "string" ? context.claims.email.toLowerCase() : null;
    if (!writer || email !== writer || !process.env.SUPABASE_SERVICE_ROLE_KEY) return { upserted: 0 };
    const { error } = await supabaseAdmin
      .from("scryfall_cache")
      .upsert(data.rows as never);
    if (error) throw new Error(error.message);
    return { upserted: data.rows.length };
  });
