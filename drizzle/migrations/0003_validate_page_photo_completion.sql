REVOKE UPDATE ON public.page_photo_pages FROM authenticated;
GRANT UPDATE(status,submitted_at,updated_at) ON public.page_photo_pages TO authenticated;
CREATE FUNCTION public.validate_page_photo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner_uuid uuid; expected_path text;
BEGIN
  SELECT user_id INTO owner_uuid FROM public.page_photo_owner WHERE singleton=true;
  IF owner_uuid IS NULL OR auth.uid() IS DISTINCT FROM owner_uuid THEN RAISE EXCEPTION 'Photo access denied'; END IF;
  expected_path := owner_uuid::text || '/' || NEW.page_number::text || '/' || NEW.id::text || CASE NEW.mime_type WHEN 'image/jpeg' THEN '.jpg' WHEN 'image/png' THEN '.png' ELSE '.webp' END;
  IF NEW.object_path IS DISTINCT FROM expected_path THEN RAISE EXCEPTION 'Invalid photo path'; END IF;
  IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.page_number IS DISTINCT FROM OLD.page_number OR NEW.object_path IS DISTINCT FROM OLD.object_path OR NEW.mime_type IS DISTINCT FROM OLD.mime_type OR NEW.byte_size IS DISTINCT FROM OLD.byte_size) THEN RAISE EXCEPTION 'Photo identity is immutable'; END IF;
  IF NEW.status='ready' AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='book-page-photos' AND name=NEW.object_path AND (metadata->>'size')::bigint=NEW.byte_size AND metadata->>'mimetype'=NEW.mime_type) THEN RAISE EXCEPTION 'Photo upload is incomplete'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_page_photo() FROM public, anon, authenticated;
CREATE TRIGGER validate_book_page_photo BEFORE INSERT OR UPDATE ON public.page_photos FOR EACH ROW EXECUTE FUNCTION public.validate_page_photo();
CREATE FUNCTION public.validate_page_photo_submission() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.status='submitted' THEN
   IF NOT EXISTS(SELECT 1 FROM public.page_photos WHERE page_number=NEW.page_number AND status='ready') OR EXISTS(SELECT 1 FROM public.page_photos WHERE page_number=NEW.page_number AND status='uploading') THEN RAISE EXCEPTION 'Finish uploading every photo before submitting the page'; END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_page_photo_submission() FROM public, anon, authenticated;
CREATE TRIGGER validate_book_photo_submission BEFORE UPDATE ON public.page_photo_pages FOR EACH ROW EXECUTE FUNCTION public.validate_page_photo_submission();