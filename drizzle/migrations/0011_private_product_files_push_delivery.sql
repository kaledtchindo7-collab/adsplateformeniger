CREATE POLICY "Digital files owner upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'product-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Digital files owner delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'product-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Digital files owner read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'product-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE TABLE public.push_deliveries (notification_id uuid PRIMARY KEY REFERENCES public.notifications(id) ON DELETE CASCADE, delivery_token uuid NOT NULL DEFAULT gen_random_uuid(), status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz, sent_count integer NOT NULL DEFAULT 0);
GRANT ALL ON public.push_deliveries TO service_role;
ALTER TABLE public.push_deliveries ENABLE ROW LEVEL SECURITY;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE OR REPLACE FUNCTION public.dispatch_notification_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_token uuid;
BEGIN
 INSERT INTO public.push_deliveries(notification_id) VALUES(NEW.id) RETURNING delivery_token INTO v_token;
 BEGIN
 PERFORM net.http_post(url := 'https://adsplateformeniger.lovable.app/api/public/notifications/push', headers := jsonb_build_object('Content-Type','application/json'), body := jsonb_build_object('notificationId',NEW.id,'token',v_token), timeout_milliseconds := 10000);
 EXCEPTION WHEN OTHERS THEN NULL;
 END;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.dispatch_notification_push() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER ads_notification_push AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.dispatch_notification_push();