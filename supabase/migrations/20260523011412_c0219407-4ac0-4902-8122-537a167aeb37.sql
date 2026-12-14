
-- Enums
CREATE TYPE public.card_condition AS ENUM ('NM', 'LP', 'MP', 'HP', 'DMG');

-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile select" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Collections
CREATE TABLE public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  parent_id UUID REFERENCES public.collections(id) ON DELETE CASCADE,
  color TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_collections_user ON public.collections(user_id);
CREATE INDEX idx_collections_parent ON public.collections(parent_id);
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own collections all" ON public.collections FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Cards
CREATE TABLE public.cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  collection_id UUID NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
  scryfall_id TEXT NOT NULL,
  set_code TEXT NOT NULL,
  collector_number TEXT NOT NULL,
  quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
  foil BOOLEAN NOT NULL DEFAULT false,
  condition public.card_condition NOT NULL DEFAULT 'NM',
  language TEXT NOT NULL DEFAULT 'en',
  notes TEXT,
  added_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_cards_user ON public.cards(user_id);
CREATE INDEX idx_cards_collection ON public.cards(collection_id);
CREATE INDEX idx_cards_scryfall ON public.cards(scryfall_id);
CREATE UNIQUE INDEX uniq_card_variant ON public.cards
  (collection_id, scryfall_id, foil, condition, language);
ALTER TABLE public.cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own cards all" ON public.cards FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Scryfall cache (shared)
CREATE TABLE public.scryfall_cache (
  scryfall_id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  image_url TEXT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.scryfall_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cache read auth" ON public.scryfall_cache FOR SELECT TO authenticated USING (true);
CREATE POLICY "cache write auth" ON public.scryfall_cache FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "cache update auth" ON public.scryfall_cache FOR UPDATE TO authenticated USING (true);

-- New user trigger: create profile + default "Main" collection
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)));

  INSERT INTO public.collections (user_id, name)
  VALUES (NEW.id, 'Main');

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
