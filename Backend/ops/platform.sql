CREATE TABLE IF NOT EXISTS public.saas_subscriptions (
 workspace text PRIMARY KEY REFERENCES public.workspaces(workspace),
 tier text NOT NULL DEFAULT 'Starter' CHECK(tier IN ('Starter','Team','Scale','Custom')),
 capacity integer NOT NULL DEFAULT 10 CHECK(capacity BETWEEN 1 AND 100000),
 seats integer NOT NULL DEFAULT 0 CHECK(seats>=0),
 monthly_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK(monthly_inr>=0),
 begins timestamptz DEFAULT now(), ends timestamptz,
 trial boolean NOT NULL DEFAULT false, cancel boolean NOT NULL DEFAULT false,
 requested text, request_note text, requested_at timestamptz,
 revision integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS public.saas_owners (
 owner integer PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
 email text NOT NULL, granted timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.saas_auth (
 owner integer PRIMARY KEY REFERENCES public.saas_owners(owner) ON DELETE CASCADE,
 session_key text NOT NULL, challenge text, attempts integer DEFAULT 0,
 sent_at timestamptz NOT NULL DEFAULT now(), expires timestamptz NOT NULL, ticket text
);
CREATE TABLE IF NOT EXISTS public.saas_history (
 id serial PRIMARY KEY, workspace text NOT NULL, actor integer NOT NULL, platform boolean NOT NULL,
 action text NOT NULL, details jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saas_workspace_history ON public.saas_history(workspace,id DESC);
CREATE TABLE IF NOT EXISTS public.saas_recovery (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 verified timestamptz NOT NULL, tables integer NOT NULL
);

CREATE TABLE IF NOT EXISTS public.billing_contracts(
 provider text PRIMARY KEY, workspace text NOT NULL, tier text NOT NULL, plan text NOT NULL,
 amount integer NOT NULL, actor integer NOT NULL, status text NOT NULL, checkout text,
 closed boolean DEFAULT false, stopping boolean DEFAULT false, created timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_open ON public.billing_contracts(workspace) WHERE NOT closed;
CREATE TABLE IF NOT EXISTS public.billing_invoices(
 invoice text PRIMARY KEY, payment text UNIQUE NOT NULL, workspace text NOT NULL, tier text NOT NULL,
 amount integer NOT NULL, url text NOT NULL, paid timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.cloud_runs(day date PRIMARY KEY, verified timestamptz DEFAULT now(), tables integer NOT NULL);
CREATE TABLE IF NOT EXISTS public.customer_setup(workspace text PRIMARY KEY, reviewed timestamptz DEFAULT now());
