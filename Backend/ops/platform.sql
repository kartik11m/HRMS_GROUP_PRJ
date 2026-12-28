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
