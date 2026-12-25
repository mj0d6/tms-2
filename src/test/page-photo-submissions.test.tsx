import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { PagePhotoSubmissions } from '@/components/page-photo-submissions';
import { PHOTO_PAGES } from '@/lib/page-photos';

const mocks = vi.hoisted(() => ({
  listPhotoGroups: vi.fn(), listPagePhotos: vi.fn(), preparePhotoUpload: vi.fn(), confirmPhotoUpload: vi.fn(), submitPhotoPage: vi.fn(), deletePagePhoto: vi.fn(), upload: vi.fn(),
}));
vi.mock('@/lib/page-photos.functions', () => mocks);
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useBlocker: vi.fn() }));
vi.mock('@/hooks/use-photo-session', () => ({ usePhotoSession: () => ({ user: { id: 'test-owner-only' }, loading: false }) }));
vi.mock('@/integrations/lovable', () => ({ lovable: { auth: { signInWithOAuth: vi.fn() } } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from: () => ({ uploadToSignedUrl: mocks.upload }) }, auth: { signOut: vi.fn() } } }));
function open() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><PagePhotoSubmissions open onOpenChange={vi.fn()}/></QueryClientProvider>); }
beforeEach(() => {
  vi.resetAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:test-only'); URL.revokeObjectURL = vi.fn();
  mocks.listPhotoGroups.mockResolvedValue(PHOTO_PAGES.map(page => ({ page, status: 'not_sent', count: 0 })));
  mocks.listPagePhotos.mockResolvedValue([]);
  mocks.preparePhotoUpload.mockResolvedValue({ done: false, path: 'test-only.jpg', token: 'test-only' });
  mocks.confirmPhotoUpload.mockResolvedValue({ ok: true });
  mocks.submitPhotoPage.mockResolvedValue({ ok: true });
  mocks.deletePagePhoto.mockResolvedValue({ ok: true });
  mocks.upload.mockResolvedValue({ error: null });
});
afterEach(cleanup);
describe('page photo window behaviour', () => {
  it('keeps sending disabled until a photo is selected', async () => {
    open();
    await screen.findByText('أضف صور الصفحة ٢٨');
    expect(screen.getByRole('button', { name: 'إرسال والصفحة التالية' })).toBeDisabled();
  });
  it('uploads multiple images under one page before moving to the next', async () => {
    open(); await screen.findByText('أضف صور الصفحة ٢٨');
    fireEvent.change(screen.getByLabelText('اختيار صور الصفحة'), { target: { files: [new File(['top'], 'top.jpg', { type: 'image/jpeg' }), new File(['bottom'], 'bottom.jpg', { type: 'image/jpeg' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'إرسال والصفحة التالية' }));
    await screen.findByRole('heading', { name: 'الصفحة ٣٠' });
    expect(mocks.preparePhotoUpload.mock.calls.map(call => call[0].data.page)).toEqual([28, 28]);
    expect(mocks.upload).toHaveBeenCalledTimes(2);
    expect(mocks.confirmPhotoUpload).toHaveBeenCalledTimes(2);
    expect(mocks.submitPhotoPage).toHaveBeenCalledWith({ data: { page: 28 } });
    expect(screen.queryByAltText('صورة مختارة للصفحة ٢٨')).not.toBeInTheDocument();
  });
  it('does not advance after failure and retries only the incomplete photo', async () => {
    mocks.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'test offline' } }).mockResolvedValueOnce({ error: null });
    open(); await screen.findByText('أضف صور الصفحة ٢٨');
    fireEvent.change(screen.getByLabelText('اختيار صور الصفحة'), { target: { files: [new File(['a'], 'top.jpg', { type: 'image/jpeg' }), new File(['b'], 'bottom.jpg', { type: 'image/jpeg' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'إرسال والصفحة التالية' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('heading', { name: 'الصفحة ٢٨' })).toBeVisible();
    expect(mocks.submitPhotoPage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'إرسال والصفحة التالية' }));
    await screen.findByRole('heading', { name: 'الصفحة ٣٠' });
    expect(mocks.preparePhotoUpload.mock.calls.map(call => call[0].data.name)).toEqual(['top.jpg', 'bottom.jpg', 'bottom.jpg']);
  });
  it('removes a selected photo before sending', async () => {
    open(); await screen.findByText('أضف صور الصفحة ٢٨');
    fireEvent.change(screen.getByLabelText('اختيار صور الصفحة'), { target: { files: [new File(['a'], 'top.jpg', { type: 'image/jpeg' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'حذف الصورة top.jpg' }));
    await waitFor(() => expect(screen.queryByAltText('صورة مختارة للصفحة ٢٨')).not.toBeInTheDocument());
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'إرسال والصفحة التالية' })).toBeDisabled();
  });
  it('restores saved images and resumes at the first unsent page', async () => {
    mocks.listPhotoGroups.mockResolvedValue(PHOTO_PAGES.map(page => ({ page, status: page === 28 ? 'submitted' : page === 30 ? 'saved' : 'not_sent', count: page === 30 ? 1 : 0 })));
    mocks.listPagePhotos.mockImplementation(({ data }: { data: { page: number } }) => Promise.resolve(data.page === 30 ? [{ id: 'test-id', name: 'country.jpg', ready: true, size: 120, url: 'https://example.invalid/test-only.jpg' }] : []));
    open();
    await screen.findByRole('heading', { name: 'الصفحة ٣٠' });
    await screen.findByAltText('صورة محفوظة للصفحة ٣٠');
    expect(screen.getByText('أُرسلت ١ من ٣٨ صفحة')).toBeVisible();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it('shows an incomplete stored upload so it can be removed instead of blocking invisibly', async () => {
    mocks.listPagePhotos.mockResolvedValue([{ id: 'test-id', name: 'incomplete.jpg', ready: false, size: 120, url: '' }]);
    open();
    await screen.findByText('رفع غير مكتمل');
    expect(screen.getByRole('button', { name: 'حذف الصورة incomplete.jpg' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'إرسال والصفحة التالية' })).toBeDisabled();
  });
});