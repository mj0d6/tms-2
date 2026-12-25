import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { photoInputSchema, photoPageSchema } from './page-photos';

export const listPhotoGroups = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { readGroups } = await import('./page-photos.server');
    return readGroups(context.supabase, context.userId);
  });
export const listPagePhotos = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ page: photoPageSchema }).parse(data))
  .handler(async ({ context, data }) => {
    const { readPhotos } = await import('./page-photos.server');
    return readPhotos(context.supabase, context.userId, data.page);
  });
export const preparePhotoUpload = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => photoInputSchema.parse(data))
  .handler(async ({ context, data }) => {
    const { prepareUpload } = await import('./page-photos.server');
    return prepareUpload(context.supabase, context.userId, data);
  });
export const confirmPhotoUpload = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    const { confirmUpload } = await import('./page-photos.server');
    return confirmUpload(context.supabase, context.userId, data.id);
  });
export const submitPhotoPage = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ page: photoPageSchema }).parse(data))
  .handler(async ({ context, data }) => {
    const { submitPage } = await import('./page-photos.server');
    return submitPage(context.supabase, context.userId, data.page);
  });
export const deletePagePhoto = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    const { deletePhoto } = await import('./page-photos.server');
    return deletePhoto(context.supabase, context.userId, data.id);
  });