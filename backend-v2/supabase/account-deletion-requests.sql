BEGIN;

CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  original_user_id UUID PRIMARY KEY,
  user_id UUID UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'account_deletion_requests'
      AND column_name = 'original_user_id'
  ) THEN
    ALTER TABLE public.account_deletion_requests ADD COLUMN original_user_id UUID;
    UPDATE public.account_deletion_requests SET original_user_id = user_id;
    ALTER TABLE public.account_deletion_requests
      DROP CONSTRAINT account_deletion_requests_pkey,
      DROP CONSTRAINT account_deletion_requests_user_id_fkey,
      ALTER COLUMN user_id DROP NOT NULL,
      ADD PRIMARY KEY (original_user_id),
      ADD CONSTRAINT account_deletion_requests_user_id_key UNIQUE (user_id),
      ADD CONSTRAINT account_deletion_requests_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
END
$$;

ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.account_deletion_requests FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.account_deletion_requests FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.account_deletion_requests FROM authenticated;
  END IF;
END
$$;

COMMIT;
