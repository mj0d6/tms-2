import { z } from 'zod';

export const PHOTO_PAGES = [28, 30, 32, 36, 38, 40, 41, 43, 52, 60, 61, 62, 64, 65, 67, 70, 73, 76, 79, 85, 87, 91, 93, 97, 104, 106, 109, 111, 114, 120, 126, 131, 134, 137, 141, 144, 146, 149] as const;
export const PHOTO_BUCKET = 'book-page-photos';
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
export const PHOTO_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const photoPageSchema = z.number().int().refine(n => (PHOTO_PAGES as readonly number[]).includes(n), 'هذه الصفحة ليست ضمن الصفحات المطلوبة');
export const photoInputSchema = z.object({
  id: z.uuid(), page: photoPageSchema,
  name: z.string().trim().min(1).max(240),
  mime: z.enum(PHOTO_MIMES), size: z.number().int().positive().max(MAX_PHOTO_BYTES),
});
export type PhotoInput = z.infer<typeof photoInputSchema>;
export interface SavedPhoto { id: string; name: string; url: string; size: number; ready: boolean }
export interface PhotoGroup { page: number; status: string; count: number }
export interface LocalPhoto { id: string; file: File; preview: string; saved: boolean }
export function arabicNumber(n: number) { return String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)] ?? d); }
export function photoStatus(status: string) {
  return status === 'submitted' ? 'تم الإرسال للمراجعة' : status === 'saved' ? 'صور محفوظة' : 'لم تُرسل';
}
export function photoPath(userId: string, input: PhotoInput) {
  const ext = input.mime === 'image/jpeg' ? 'jpg' : input.mime === 'image/png' ? 'png' : 'webp';
  return `${userId}/${input.page}/${input.id}.${ext}`;
}
export function validatePhotoFile(file: Pick<File, 'type' | 'size' | 'name'>): string | null {
  if (!(PHOTO_MIMES as readonly string[]).includes(file.type)) return 'اختر صورة JPG أو PNG أو WebP. إذا كانت HEIC، صدّرها بصيغة JPG أولًا.';
  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) return 'حجم كل صورة لازم يكون أكبر من صفر ولا يتجاوز ٢٥ ميجابايت.';
  if (!file.name || file.name.length > 240) return 'اسم الصورة طويل جدًا؛ اختصره وأعد اختيارها.';
  return null;
}

/** Stop at the first failed upload; saved IDs survive a retry, and submission is last. */
export async function sendPhotoBatch<T extends { id: string; saved: boolean }>(
  photos: T[], upload: (photo: T) => Promise<void>, markSaved: (id: string) => void, submit: () => Promise<void>,
) {
  for (const photo of photos) {
    if (photo.saved) continue;
    await upload(photo);
    photo.saved = true;
    markSaved(photo.id);
  }
  await submit();
}