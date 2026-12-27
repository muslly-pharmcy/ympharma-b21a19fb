CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
CREATE TABLE IF NOT EXISTS public.air_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  scope TEXT NOT NULL,              -- 'global' | 'agent:<key>' | 'user:<uuid>'
  period TEXT NOT NULL CHECK (period IN ('daily','monthly','emergency')),
  token_limit INT,
  cost_limit_cents INT,
  latency_ms_limit INT,
  consumed_tokens INT NOT NULL DEFAULT 0,
  consumed_cost_cents INT NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, scope, period)
);

ALTER TABLE public.air_budgets ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.air_budgets TO service_role;
