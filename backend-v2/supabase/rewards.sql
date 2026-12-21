BEGIN;
ALTER TABLE public.reward_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_point_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_redemptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reward_profiles, public.reward_catalog_items, public.reward_point_entries, public.reward_redemptions FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.reward_profiles, public.reward_catalog_items, public.reward_point_entries, public.reward_redemptions FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.reward_profiles, public.reward_catalog_items, public.reward_point_entries, public.reward_redemptions FROM authenticated;
  END IF;
END
$$;
COMMIT;
