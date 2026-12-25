import { describe, expect, it, vi } from 'vitest';
import { PHOTO_PAGES, MAX_PHOTO_BYTES, photoInputSchema, photoPath, sendPhotoBatch, validatePhotoFile } from '@/lib/page-photos';
import { readGroups, prepareUpload, confirmUpload, submitPage, deletePhoto } from '@/lib/page-photos.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

vi.mock('@tanstack/react-start/server', () => ({ setResponseHeader: vi.fn() }));
const id = 'fa8464a6-bd9d-41f9-b9b0-4b44c1f95180';
function fakeClient(owner: boolean, photo: Record<string, unknown> | null = null) {
  const storage = { info: vi.fn().mockResolvedValue({ data: { size: 120, contentType: 'image/jpeg' }, error: null }), createSignedUploadUrl: vi.fn().mockResolvedValue({ data: { token: 'test-only' }, error: null }), remove: vi.fn().mockResolvedValue({ error: null }) };
  const calls: string[] = [];
  const mutations: Record<string, unknown>[] = [];
  const client = { storage: { from: vi.fn(() => storage) }, from: vi.fn((table: string) => {
    calls.push(table);
    let count = 1;
    let isHead = false;
    const chain = {
      select: vi.fn((_s: string, opts?: { head?: boolean }) => { isHead = opts?.head ?? false; return chain; }),
      eq: vi.fn((column: string, value: unknown) => { if (column === 'status' && value === 'uploading') count = 0; return chain; }),
      order: vi.fn(() => chain),
      maybeSingle: vi.fn(async () => ({ data: table === 'page_photo_owner' ? owner ? { user_id: 'owner' } : null : photo, error: null })),
      single: vi.fn(async () => ({ data: photo, error: null })),
      insert: vi.fn((data: Record<string, unknown>) => { mutations.push(data); return chain; }),
      update: vi.fn((data: Record<string, unknown>) => { mutations.push(data); return chain; }),
      delete: vi.fn(() => chain),
      then: (resolve: (r: unknown) => unknown) => Promise.resolve({ data: isHead ? null : [], error: null, count }).then(resolve),
    };
    return chain;
  }) };
  return { client: client as unknown as SupabaseClient<Database>, storage, calls, mutations };
}
describe('private page photo rules', () => {
  it('contains exactly the 38 requested printed page numbers', () => {
    expect(PHOTO_PAGES).toEqual([28,30,32,36,38,40,41,43,52,60,61,62,64,65,67,70,73,76,79,85,87,91,93,97,104,106,109,111,114,120,126,131,134,137,141,144,146,149]);
  });
  it('rejects an unrequested page and unsupported or oversized images', () => {
    const valid = { id, page: 28, name: 'page.jpg', mime: 'image/jpeg', size: 120 };
    expect(photoInputSchema.safeParse(valid).success).toBe(true);
    expect(photoInputSchema.safeParse({ ...valid, page: 29 }).success).toBe(false);
    expect(validatePhotoFile({ type: 'image/heic', size: 120, name: 'p.heic' })).not.toBeNull();
    expect(validatePhotoFile({ type: 'image/jpeg', size: MAX_PHOTO_BYTES + 1, name: 'p.jpg' })).not.toBeNull();
    expect(validatePhotoFile({ type: 'image/jpeg', size: MAX_PHOTO_BYTES, name: 'p.jpg' })).toBeNull();
  });
  it('derives paths from verified owner, page and ID, not the file name', () => {
    expect(photoPath('owner', { id, page: 28, name: '../../other.jpg', mime: 'image/jpeg', size: 120 })).toBe(`owner/28/${id}.jpg`);
  });
  it.each(['read', 'prepare', 'confirm', 'submit', 'delete'])('rejects another account before %s can touch private data', async operation => {
    const f = fakeClient(false);
    const action = operation === 'read' ? () => readGroups(f.client, 'other') : operation === 'prepare' ? () => prepareUpload(f.client, 'other', { id, page: 28, name: 'p.jpg', mime: 'image/jpeg', size: 120 }) : operation === 'confirm' ? () => confirmUpload(f.client, 'other', id) : operation === 'submit' ? () => submitPage(f.client, 'other', 28) : () => deletePhoto(f.client, 'other', id);
    await expect(action()).rejects.toThrow('خاص بصاحب الكتاب');
    expect(f.calls).toEqual(['page_photo_owner']);
    expect(f.storage.info).not.toHaveBeenCalled();
    expect(f.mutations).toEqual([]);
  });
  it('checks actual stored size and type before marking an image saved', async () => {
    const f = fakeClient(true, { id, object_path: 'owner/28/p.jpg', byte_size: 120, mime_type: 'image/jpeg', status: 'uploading' });
    f.storage.info.mockResolvedValueOnce({ data: { size: 100, contentType: 'image/jpeg' }, error: null });
    await expect(confirmUpload(f.client, 'owner', id)).rejects.toThrow('لا تطابق');
    expect(f.mutations).toEqual([]);
    await confirmUpload(f.client, 'owner', id);
    expect(f.mutations).toEqual([{ status: 'ready' }]);
  });
  it('reuses an already uploaded image on retry instead of issuing another upload', async () => {
    const input = { id, page: 28, name: 'p.jpg', mime: 'image/jpeg' as const, size: 120 };
    const f = fakeClient(true, { id, object_path: photoPath('owner', input), byte_size: 120, mime_type: 'image/jpeg', status: 'ready' });
    expect((await prepareUpload(f.client, 'owner', input)).done).toBe(true);
    expect(f.storage.createSignedUploadUrl).not.toHaveBeenCalled();
    expect(f.mutations).toEqual([]);
  });
  it('submits only the photo group and never alters book or knowledge records', async () => {
    const f = fakeClient(true);
    await submitPage(f.client, 'owner', 28);
    expect(f.calls).toEqual(['page_photo_owner', 'page_photos', 'page_photos', 'page_photo_pages']);
    expect(f.mutations[0]?.['status']).toBe('submitted');
  });
  it('never submits after a partial failure and skips saved photos on retry', async () => {
    const photos = [{ id: 'top', saved: false }, { id: 'bottom', saved: false }];
    const upload = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const mark = vi.fn(); const submit = vi.fn().mockResolvedValue(undefined);
    await expect(sendPhotoBatch(photos, upload, mark, submit)).rejects.toThrow('offline');
    expect(photos.map(p => p.saved)).toEqual([true, false]);
    expect(submit).not.toHaveBeenCalled();
    await sendPhotoBatch(photos, upload, mark, submit);
    expect(upload.mock.calls.map(c => c[0].id)).toEqual(['top', 'bottom', 'bottom']);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(photos.every(p => p.saved)).toBe(true);
  });
});