-- EcoCruz v2 Backend — Supabase PostgreSQL Schema + Storage + Realtime
-- Supports 3 verticals (eco_incendios, eco_basura, eco_alcantarillado),
-- Fire Intelligence (SIPPCI/NFPA), Wind Telemetry, Hydrants, Institutional Routing, and Legal Frameworks.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$ BEGIN
  CREATE TYPE organization_type AS ENUM (
    'industry',
    'municipality',
    'university',
    'school',
    'private_company'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM (
    'super_admin',
    'org_admin',
    'hse_supervisor',
    'operator',
    'reporter'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE ecocruz_module AS ENUM (
    'eco_incendios',
    'eco_basura',
    'eco_alcantarillado'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE incident_severity AS ENUM ('low', 'medium', 'high', 'critical');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE incident_status AS ENUM (
    'detected',
    'assigned',
    'in_progress',
    'verified_closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE incident_category AS ENUM (
    'structural_fire',
    'electrical_fire',
    'industrial_fire',
    'interface_fire',
    'hazardous_waste',
    'critical_accumulation',
    'chemical_spill',
    'route_obstruction',
    'missing_ppe',
    'operational_failure',
    'recycling_segregation',
    'urban_sanitation',
    'sewer_overflow',
    'water_leak',
    'drain_obstruction',
    'hydrant_failure',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE fire_class AS ENUM ('A', 'B', 'C', 'D', 'K', 'mixed', 'none');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE extinguishing_agent AS ENUM (
    'water_fog',
    'afff_foam',
    'co2',
    'dry_chemical_pqs',
    'wet_chemical_k',
    'class_d_powder',
    'containment_only'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE fire_load_level AS ENUM ('bajo', 'medio', 'alto');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE water_utility AS ENUM (
    'SAGUAPAC',
    'COOPLAN_LTDA',
    'COOPAPPI_RL',
    'COSPAIL_RL',
    'PRIVATE_PLANT'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE hydrant_operational_status AS ENUM (
    'operational',
    'low_pressure',
    'damaged',
    'obstructed',
    'out_of_service',
    'unverified'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE hydrant_type AS ENUM ('columna', 'subterraneo');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE alert_channel AS ENUM ('realtime', 'whatsapp', 'telegram', 'webhook');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Organizations (Multi-tenant B2B / B2G / Educational)
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_code TEXT UNIQUE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  type organization_type NOT NULL,
  city TEXT NOT NULL DEFAULT 'Santa Cruz de la Sierra',
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  alert_thresholds JSONB NOT NULL DEFAULT '{"min_severity_for_alert": "high", "critical_response_minutes": 15}'::jsonb,
  normative_rules JSONB NOT NULL DEFAULT '{"enabled_laws": ["LEY-755-ART23", "LEY-1333-RASIM", "DL-16998-ART75", "LEY-449-DS2995", "NFPA-1710"]}'::jsonb,
  incentive_scheme JSONB NOT NULL DEFAULT '{"points_by_severity": {"low": 15, "medium": 30, "high": 60, "critical": 100}, "daily_user_cap": 500, "rewards_catalog": []}'::jsonb,
  webhook_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Zones
CREATE TABLE IF NOT EXISTS public.zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  external_code TEXT NOT NULL,
  name TEXT NOT NULL,
  zone_type TEXT NOT NULL DEFAULT 'operational',
  risk_level incident_severity NOT NULL DEFAULT 'medium',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  custom_thresholds JSONB,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, external_code)
);

-- 3. Users
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  password_hash TEXT,
  role user_role NOT NULL DEFAULT 'reporter',
  institution_profile TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS institution_profile TEXT;

-- 4. Legal Frameworks (SIPPCI, Ley 449/DS 2995, Ley 602, NB 58000, ISO, NFPA, Ley 755, Ley 1333, DL 16998, GAMSC)
CREATE TABLE IF NOT EXISTS public.legal_frameworks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  module ecocruz_module,
  code TEXT UNIQUE NOT NULL,
  law_name TEXT NOT NULL,
  category incident_category NOT NULL,
  article_ref TEXT NOT NULL,
  summary TEXT NOT NULL,
  required_action TEXT NOT NULL,
  min_severity incident_severity NOT NULL DEFAULT 'medium',
  applicable_org_types JSONB NOT NULL DEFAULT '[]'::jsonb,
  penalty_risk_level TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Incidents (Unified across 3 EcoCruz verticals + Wind Telemetry)
CREATE TABLE IF NOT EXISTS public.incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_code TEXT UNIQUE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  zone_id UUID NOT NULL REFERENCES public.zones(id) ON DELETE RESTRICT,
  reporter_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_to_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  legal_framework_id UUID REFERENCES public.legal_frameworks(id) ON DELETE SET NULL,
  module ecocruz_module NOT NULL DEFAULT 'eco_incendios',
  title TEXT NOT NULL,
  description TEXT,
  category incident_category NOT NULL,
  severity incident_severity NOT NULL,
  status incident_status NOT NULL DEFAULT 'detected',
  evidence_url TEXT NOT NULL,
  evidence_path TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  wind_telemetry JSONB,
  source TEXT NOT NULL DEFAULT 'webcam',
  reported_by_label TEXT,
  is_valid_report BOOLEAN NOT NULL DEFAULT true,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  assigned_at TIMESTAMPTZ,
  in_progress_at TIMESTAMPTZ,
  verified_closed_at TIMESTAMPTZ,
  closure_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. AI Analyses (Structured multimodal vision output + Fire Intelligence)
CREATE TABLE IF NOT EXISTS public.ai_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  module ecocruz_module NOT NULL DEFAULT 'eco_incendios',
  provider TEXT NOT NULL,
  model_name TEXT NOT NULL,
  detected_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  category incident_category NOT NULL,
  severity incident_severity NOT NULL,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 0,
  is_valid_report BOOLEAN NOT NULL,
  matched_regulation TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  estimated_risk_impact TEXT NOT NULL,
  fire_class fire_class NOT NULL DEFAULT 'none',
  recommended_extinguishing_agent extinguishing_agent,
  prohibited_agents JSONB NOT NULL DEFAULT '[]'::jsonb,
  smoke_color_indicator TEXT,
  hazard_scenarios JSONB NOT NULL DEFAULT '[]'::jsonb,
  decision_tree_rationale TEXT,
  estimated_fire_load_level fire_load_level,
  raw_response JSONB,
  latency_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Fire Assessments (Dedicated SIPPCI/NFPA technical decision-tree snapshot per fire/industrial incident)
CREATE TABLE IF NOT EXISTS public.fire_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID UNIQUE NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  fire_class fire_class NOT NULL,
  recommended_extinguishing_agent extinguishing_agent NOT NULL,
  prohibited_agents JSONB NOT NULL DEFAULT '[]'::jsonb,
  smoke_color_indicator TEXT,
  hazard_scenarios JSONB NOT NULL DEFAULT '[]'::jsonb,
  decision_tree_rationale TEXT NOT NULL,
  estimated_fire_load_level fire_load_level NOT NULL DEFAULT 'medio',
  matched_lesson_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Hydrants & Operational Status Logs
CREATE TABLE IF NOT EXISTS public.hydrants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  hydrant_type hydrant_type NOT NULL DEFAULT 'columna',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  address_ref TEXT NOT NULL,
  zone_name TEXT NOT NULL,
  water_utility water_utility NOT NULL,
  operational_status hydrant_operational_status NOT NULL DEFAULT 'operational',
  flow_rate_lpm INTEGER,
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_by_role TEXT,
  source TEXT NOT NULL DEFAULT 'cooperative_seed',
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hydrant_status_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hydrant_id UUID NOT NULL REFERENCES public.hydrants(id) ON DELETE CASCADE,
  previous_status hydrant_operational_status NOT NULL,
  new_status hydrant_operational_status NOT NULL,
  reported_by_role TEXT,
  notes TEXT,
  photo_url TEXT,
  maintenance_ticket_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Institutional Router & Gradual Escalation
CREATE TABLE IF NOT EXISTS public.institutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  institution_type TEXT NOT NULL,
  supported_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  min_escalation_level INTEGER NOT NULL DEFAULT 1,
  contact_channel TEXT,
  webhook_url TEXT,
  jurisdiction_zones JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.routing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  module ecocruz_module NOT NULL,
  min_severity incident_severity NOT NULL,
  escalation_level INTEGER NOT NULL,
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  priority_order INTEGER NOT NULL DEFAULT 1,
  auto_dispatch_message TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.incident_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  escalation_level INTEGER NOT NULL,
  dispatch_status TEXT NOT NULL DEFAULT 'dispatched',
  rationale TEXT NOT NULL,
  dispatched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at TIMESTAMPTZ
);

-- 10. Historical Santa Cruz Fire Case Lessons
CREATE TABLE IF NOT EXISTS public.fire_case_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  incident_date TEXT NOT NULL,
  location_ref TEXT NOT NULL,
  fire_class fire_class NOT NULL,
  root_cause TEXT NOT NULL,
  structural_loss_pct INTEGER,
  deficiencies JSONB NOT NULL DEFAULT '[]'::jsonb,
  tactical_warning TEXT NOT NULL,
  applicable_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  applicable_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Incentives Ledger
CREATE TABLE IF NOT EXISTS public.incentives_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  incident_id UUID UNIQUE NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  points INTEGER NOT NULL CHECK (points >= 0),
  reason TEXT NOT NULL,
  partner_program TEXT,
  status TEXT NOT NULL DEFAULT 'credited',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. Alerts Log
CREATE TABLE IF NOT EXISTS public.alerts_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  severity incident_severity NOT NULL,
  channel alert_channel NOT NULL,
  target TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_zones_org ON public.zones(organization_id);
CREATE INDEX IF NOT EXISTS idx_users_org ON public.users(organization_id);
CREATE INDEX IF NOT EXISTS idx_legal_cat_org ON public.legal_frameworks(category, organization_id);
CREATE INDEX IF NOT EXISTS idx_incidents_org_mod_status_sev ON public.incidents(organization_id, module, status, severity, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_zone ON public.incidents(zone_id);
CREATE INDEX IF NOT EXISTS idx_ai_analyses_incident ON public.ai_analyses(incident_id);
CREATE INDEX IF NOT EXISTS idx_hydrants_status_util ON public.hydrants(operational_status, water_utility);
CREATE INDEX IF NOT EXISTS idx_routing_mod_sev ON public.routing_rules(module, min_severity, escalation_level);
CREATE INDEX IF NOT EXISTS idx_dispatches_incident ON public.incident_dispatches(incident_id);
CREATE INDEX IF NOT EXISTS idx_incentives_org_user ON public.incentives_ledger(organization_id, user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_org_incident ON public.alerts_log(organization_id, incident_id, sent_at DESC);

-- Supabase Storage Bucket for Evidences
INSERT INTO storage.buckets (id, name, public)
VALUES ('evidences', 'evidences', true)
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  CREATE POLICY "Public read evidences"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'evidences');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Enable Supabase Realtime
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.incidents;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts_log;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.hydrants;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.incident_dispatches;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
