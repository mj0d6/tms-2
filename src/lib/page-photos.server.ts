import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { PHOTO_BUCKET, photoPath, type PhotoInput, type PhotoGroup, type SavedPhoto } from './page-photos';
import { setResponseHeader } from '@tanstack/react-start/server';

type Client = SupabaseClient<Database>;
const failure = (message: string) => new Error(message);
export async function requirePhotoOwner(client: Client, userId: string) {
  setResponseHeader('Cache-Control', 'private, no-store');
  const { data, error } = await client.from('page_photo_owner').select('user_id').eq('user_id', userId).maybeSingle();
  if (error) throw failure('تعذّر التحقق من صلاحية الحساب. أعد المحاولة.');
  if (!data) throw failure('هذا القسم خاص بصاحب الكتاب. ادخل بحساب Google المحدد لرفع الصور.');
}
export async function readGroups(client: Client, userId: string): Promise<PhotoGroup[]> {
  await requirePhotoOwner(client, userId);
  const { data, error } = await client.from('page_photo_pages').select('page_number,status,page_photos(count)').eq('page_photos.status', 'ready').order('page_number');
  if (error) throw failure('تعذّر تحميل تقدم الصفحات. أعد المحاولة.');
  return (data ?? []).map(row => ({ page: row.page_number, status: row.status, count: row.page_photos[0]?.count ?? 0 }));
}
export async function readPhotos(client: Client, userId: string, page: number): Promise<SavedPhoto[]> {
  await requirePhotoOwner(client, userId);
  const result: SavedPhoto[] = [];
  // Read all photos for this page even when the Data API response cap is lower than requested.
  let offset = 0;
  while (true) {
    const { data, error } = await client.from('page_photos').select('id,file_name,object_path,byte_size,status').eq('page_number', page).order('created_at').order('id').range(offset, offset + 99);
    if (error) throw failure('تعذّر تحميل صور الصفحة. أعد المحاولة.');
    if (!data?.length) break;
    const ready = data.filter(p => p.status === 'ready');
    const urls = new Map<string, string>();
    if (ready.length) {
      const signed = await client.storage.from(PHOTO_BUCKET).createSignedUrls(ready.map(p => p.object_path), 900);
      if (signed.error || !signed.data || signed.data.some(p => !p.signedUrl)) throw failure('تعذّر فتح الصور الخاصة. أعد المحاولة.');
      for (const [i, photo] of ready.entries()) {
        const url = signed.data[i]?.signedUrl;
        if (!url) throw failure('تعذّر فتح الصورة. أعد المحاولة.');
        const browserBase = import.meta.env['VITE_SUPABASE_URL'];
        const serverBase = process.env['SUPABASE_URL'];
        urls.set(photo.id, browserBase && serverBase && url.startsWith(`${serverBase}/`) ? browserBase.replace(/\/$/, '') + url.slice(serverBase.length) : url);
      }
    }
    for (const photo of data) {
      result.push({ id: photo.id, name: photo.file_name, size: photo.byte_size, ready: photo.status === 'ready', url: urls.get(photo.id) ?? '' });
    }
    offset += data.length;
  }
  return result;
}
async function storedPhoto(client: Client, id: string) {
  const { data, error } = await client.from('page_photos').select('*').eq('id', id).single();
  if (error || !data) throw failure('لم نعثر على الصورة. أعد اختيارها.');
  return data;
}
async function markReady(client: Client, photo: Database['public']['Tables']['page_photos']['Row']) {
  const { data, error } = await client.storage.from(PHOTO_BUCKET).info(photo.object_path);
  if (error || !data) throw failure('لم يكتمل رفع الصورة. أعد المحاولة.');
  if (data.size !== photo.byte_size || data.contentType !== photo.mime_type) throw failure('الصورة المرفوعة لا تطابق الملف المختار. أعد اختيارها.');
  if (photo.status !== 'ready') {
    const update = await client.from('page_photos').update({ status: 'ready' }).eq('id', photo.id);
    if (update.error) throw failure('الصورة وصلت، لكن تعذّر حفظ حالتها. أعد المحاولة دون اختيارها من جديد.');
  }
}
export async function prepareUpload(client: Client, userId: string, input: PhotoInput) {
  await requirePhotoOwner(client, userId);
  const path = photoPath(userId, input);
  const found = await client.from('page_photos').select('*').eq('id', input.id).maybeSingle();
  if (found.error) throw failure('تعذّر تجهيز الصورة للرفع.');
  if (found.data && (found.data.object_path !== path || found.data.byte_size !== input.size || found.data.mime_type !== input.mime)) throw failure('بيانات الصورة تغيّرت. أعد اختيارها.');
  if (found.data) {
    const info = await client.storage.from(PHOTO_BUCKET).info(path);
    if (!info.error && info.data) {
      await markReady(client, found.data);
      return { done: true, path, token: '' };
    }
  } else {
    const insert = await client.from('page_photos').insert({ id: input.id, page_number: input.page, object_path: path, file_name: input.name, mime_type: input.mime, byte_size: input.size });
    if (insert.error) throw failure('تعذّر تجهيز الصورة للرفع. أعد المحاولة.');
  }
  const signed = await client.storage.from(PHOTO_BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) throw failure('تعذّر تجهيز رفع الصورة. أعد المحاولة.');
  return { done: false, path, token: signed.data.token };
}
export async function confirmUpload(client: Client, userId: string, id: string) {
  await requirePhotoOwner(client, userId);
  await markReady(client, await storedPhoto(client, id));
  return { ok: true };
}
export async function submitPage(client: Client, userId: string, page: number) {
  await requirePhotoOwner(client, userId);
  const photos = await client.from('page_photos').select('id', { count: 'exact', head: true }).eq('page_number', page).eq('status', 'ready');
  if (photos.error || !photos.count) throw failure('أضف صورة واحدة على الأقل، وانتظر اكتمال رفعها قبل الإرسال.');
  const pending = await client.from('page_photos').select('id', { count: 'exact', head: true }).eq('page_number', page).eq('status', 'uploading');
  if (pending.error || pending.count) throw failure('فيه صور ما اكتمل رفعها. أعد المحاولة، أو احذفها قبل إرسال الصفحة.');
  const update = await client.from('page_photo_pages').update({ status: 'submitted', submitted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('page_number', page);
  if (update.error) throw failure('الصور محفوظة، لكن تعذّر إرسال الصفحة للمراجعة. أعد المحاولة.');
  return { ok: true };
}
export async function deletePhoto(client: Client, userId: string, id: string) {
  await requirePhotoOwner(client, userId);
  const found = await client.from('page_photos').select('object_path').eq('id', id).maybeSingle();
  if (found.error) throw failure('تعذّر حذف الصورة. أعد المحاولة.');
  if (!found.data) return { ok: true };
  const photo = found.data;
  const removed = await client.storage.from(PHOTO_BUCKET).remove([photo.object_path]);
  if (removed.error) throw failure('تعذّر حذف الصورة. أعد المحاولة.');
  const deleted = await client.from('page_photos').delete().eq('id', id);
  if (deleted.error) throw failure('تعذّر تحديث قائمة الصور بعد الحذف. أعد المحاولة.');
  return { ok: true };
}