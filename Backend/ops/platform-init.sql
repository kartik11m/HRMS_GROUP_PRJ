INSERT INTO public.saas_subscriptions(workspace,seats)
 SELECT w.workspace,count(m.email) FROM public.workspaces w
 LEFT JOIN public.member_directory m ON m.workspace=w.workspace
 GROUP BY w.workspace ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.new_subscription() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO public.saas_subscriptions(workspace) VALUES(NEW.workspace) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER new_subscription AFTER INSERT ON public.workspaces
 FOR EACH ROW EXECUTE FUNCTION public.new_subscription();

-- The directory is updated by every user creation path in the same transaction.
CREATE OR REPLACE FUNCTION public.account_seat() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  UPDATE public.saas_subscriptions SET seats=seats-1 WHERE workspace=OLD.workspace;
  RETURN OLD;
 END IF;
 UPDATE public.saas_subscriptions SET seats=seats+1
 WHERE workspace=NEW.workspace AND seats < CASE WHEN ends<=now() THEN 10 ELSE capacity END;
 IF NOT FOUND THEN RAISE EXCEPTION 'Workspace at capacity' USING ERRCODE='P5001'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER account_seat AFTER INSERT OR DELETE ON public.member_directory
 FOR EACH ROW EXECUTE FUNCTION public.account_seat();

CREATE OR REPLACE VIEW public.saas_overview AS
 SELECT s.*,w.name,
 CASE WHEN ends<=now() THEN 'Starter' ELSE tier END AS active_tier,
 CASE WHEN ends<=now() THEN 10 ELSE capacity END AS seat_limit,
 CASE WHEN ends<=now() THEN 'Expired' WHEN cancel THEN 'Ending' WHEN trial THEN 'Trial' WHEN tier='Starter' THEN 'Free' ELSE 'Active' END AS state
 FROM public.saas_subscriptions s JOIN public.workspaces w USING(workspace);
