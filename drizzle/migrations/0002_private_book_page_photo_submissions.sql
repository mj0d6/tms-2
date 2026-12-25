CREATE TABLE public.page_photo_owner (singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton), user_id uuid NOT NULL UNIQUE);
GRANT SELECT ON public.page_photo_owner TO authenticated;
GRANT ALL ON public.page_photo_owner TO service_role;
ALTER TABLE public.page_photo_owner ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner can read own access" ON public.page_photo_owner FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.bind_page_photo_owner() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'mjooode99999@gmail.com' AND NEW.email_confirmed_at IS NOT NULL AND NEW.raw_app_meta_data->>'provider' = 'google' THEN
    INSERT INTO public.page_photo_owner(singleton,user_id) VALUES(true, NEW.id) ON CONFLICT (singleton) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.bind_page_photo_owner() FROM public, anon, authenticated;
CREATE TRIGGER bind_book_photo_owner AFTER INSERT OR UPDATE OF email, email_confirmed_at, raw_app_meta_data ON auth.users FOR EACH ROW EXECUTE FUNCTION public.bind_page_photo_owner();
INSERT INTO public.page_photo_owner(singleton,user_id) SELECT true,id FROM auth.users WHERE lower(email)='mjooode99999@gmail.com' AND email_confirmed_at IS NOT NULL AND raw_app_meta_data->>'provider'='google' ORDER BY created_at LIMIT 1 ON CONFLICT (singleton) DO NOTHING;

CREATE TABLE public.page_photo_pages (page_number integer PRIMARY KEY, status text NOT NULL DEFAULT 'not_sent' CHECK(status IN ('not_sent','saved','submitted')), submitted_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, UPDATE ON public.page_photo_pages TO authenticated;
GRANT ALL ON public.page_photo_pages TO service_role;
ALTER TABLE public.page_photo_pages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads page groups" ON public.page_photo_pages FOR SELECT TO authenticated USING ((select auth.uid()) IN (select user_id from public.page_photo_owner));
CREATE POLICY "Owner updates page groups" ON public.page_photo_pages FOR UPDATE TO authenticated USING ((select auth.uid()) IN (select user_id from public.page_photo_owner)) WITH CHECK ((select auth.uid()) IN (select user_id from public.page_photo_owner));
INSERT INTO public.page_photo_pages(page_number) VALUES (28),(30),(32),(36),(38),(40),(41),(43),(52),(60),(61),(62),(64),(65),(67),(70),(73),(76),(79),(85),(87),(91),(93),(97),(104),(106),(109),(111),(114),(120),(126),(131),(134),(137),(141),(144),(146),(149);

CREATE TABLE public.page_photos (id uuid PRIMARY KEY, page_number integer NOT NULL REFERENCES public.page_photo_pages(page_number), object_path text NOT NULL UNIQUE, file_name text NOT NULL, mime_type text NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','image/webp')), byte_size bigint NOT NULL CHECK(byte_size>0 AND byte_size<=26214400), status text NOT NULL DEFAULT 'uploading' CHECK(status IN ('uploading','ready')), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX page_photos_page_order ON public.page_photos(page_number, created_at, id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_photos TO authenticated;
GRANT ALL ON public.page_photos TO service_role;
ALTER TABLE public.page_photos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads photos" ON public.page_photos FOR SELECT TO authenticated USING ((select auth.uid()) IN (select user_id from public.page_photo_owner));
CREATE POLICY "Owner inserts photos" ON public.page_photos FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) IN (select user_id from public.page_photo_owner));
CREATE POLICY "Owner updates photos" ON public.page_photos FOR UPDATE TO authenticated USING ((select auth.uid()) IN (select user_id from public.page_photo_owner)) WITH CHECK ((select auth.uid()) IN (select user_id from public.page_photo_owner));
CREATE POLICY "Owner deletes photos" ON public.page_photos FOR DELETE TO authenticated USING ((select auth.uid()) IN (select user_id from public.page_photo_owner));

CREATE FUNCTION public.refresh_photo_page_status() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE p integer; has_photos boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN p := OLD.page_number; ELSE p := NEW.page_number; END IF;
  SELECT EXISTS(SELECT 1 FROM public.page_photos WHERE page_number=p AND status='ready') INTO has_photos;
  UPDATE public.page_photo_pages SET status=CASE WHEN has_photos THEN 'saved' ELSE 'not_sent' END, submitted_at=NULL, updated_at=now() WHERE page_number=p;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.refresh_photo_page_status() FROM public, anon, authenticated;
CREATE TRIGGER refresh_photo_page AFTER INSERT OR DELETE OR UPDATE OF status ON public.page_photos FOR EACH ROW EXECUTE FUNCTION public.refresh_photo_page_status();

CREATE POLICY "Owner reads private book files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='book-page-photos' AND (select auth.uid()) IN (select user_id from public.page_photo_owner));
CREATE POLICY "Owner uploads private book files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='book-page-photos' AND (select auth.uid()) IN (select user_id from public.page_photo_owner) AND name IN (select object_path from public.page_photos WHERE status='uploading'));
CREATE POLICY "Owner removes private book files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='book-page-photos' AND (select auth.uid()) IN (select user_id from public.page_photo_owner));