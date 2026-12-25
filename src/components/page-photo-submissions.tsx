import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useBlocker, useNavigate } from '@tanstack/react-router';
import { Camera, Images, LockKeyhole, Check, ArrowLeft, ArrowRight, Trash2, LoaderCircle, CloudUpload, LogOut } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { lovable } from '@/integrations/lovable';
import { supabase } from '@/integrations/supabase/client';
import { usePhotoSession } from '@/hooks/use-photo-session';
import { PHOTO_BUCKET, PHOTO_PAGES, arabicNumber, photoStatus, validatePhotoFile, sendPhotoBatch, type LocalPhoto } from '@/lib/page-photos';
import { listPhotoGroups, listPagePhotos, preparePhotoUpload, confirmPhotoUpload, submitPhotoPage, deletePagePhoto } from '@/lib/page-photos.functions';

const friendlyError = (error: unknown) => error instanceof Error && !/Unauthorized|fetch|JSON|Network|500|401/i.test(error.message) ? error.message : 'تعذّر إكمال العملية. تأكد من الاتصال والدخول، ثم أعد المحاولة.';
function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>;
}

export function PagePhotoSubmissions({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user, loading } = usePhotoSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [page, setPage] = useState<number>(PHOTO_PAGES[0]);
  const [locals, setLocals] = useState<LocalPhoto[]>([]);
  const localRef = useRef(locals); localRef.current = locals;
  const [notice, setNotice] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [initialized, setInitialized] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const fetchGroups = useServerFn(listPhotoGroups);
  const fetchPhotos = useServerFn(listPagePhotos);
  const prepare = useServerFn(preparePhotoUpload);
  const confirm = useServerFn(confirmPhotoUpload);
  const submit = useServerFn(submitPhotoPage);
  const remove = useServerFn(deletePagePhoto);
  const key = ['page-photos', user?.id ?? 'guest'];
  const groups = useQuery({ queryKey: [...key, 'groups'], queryFn: () => fetchGroups(), enabled: open && !!user, retry: false, staleTime: 0 });
  const photos = useQuery({ queryKey: [...key, page], queryFn: () => fetchPhotos({ data: { page } }), enabled: open && !!user && groups.isSuccess, retry: false, staleTime: 0, refetchInterval: 12 * 60 * 1000 });
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: key }); };
  const clearLocals = () => { for (const photo of localRef.current) URL.revokeObjectURL(photo.preview); setLocals([]); };
  useEffect(() => () => { for (const photo of localRef.current) URL.revokeObjectURL(photo.preview); }, []);
  useEffect(() => { clearLocals(); setInitialized(false); setPage(PHOTO_PAGES[0]); }, [user?.id]);
  useEffect(() => {
    if (groups.data && !initialized) {
      setPage(groups.data.find(g => g.status !== 'submitted')?.page ?? PHOTO_PAGES[0]);
      setInitialized(true);
    }
  }, [groups.data, initialized]);

  const send = useMutation({
    mutationFn: async () => {
      const batch = [...localRef.current];
      await sendPhotoBatch(batch, async photo => {
        const prepared = await prepare({ data: { id: photo.id, page, name: photo.file.name, mime: photo.file.type as 'image/jpeg' | 'image/png' | 'image/webp', size: photo.file.size } });
        if (!prepared.done) {
          const uploaded = await supabase.storage.from(PHOTO_BUCKET).uploadToSignedUrl(prepared.path, prepared.token, photo.file, { contentType: photo.file.type });
          if (uploaded.error) throw new Error('تعذّر رفع إحدى الصور. الصور السابقة محفوظة؛ أعد المحاولة لإكمال الباقي.');
          await confirm({ data: { id: photo.id } });
        }
      }, id => setLocals(current => current.map(p => p.id === id ? { ...p, saved: true } : p)), () => submit({ data: { page } }).then(() => {}));
      return page;
    },
    onSuccess: async sentPage => {
      clearLocals();
      setNotice(`تم إرسال صور الصفحة ${arabicNumber(sentPage)} للمراجعة.`);
      await refresh();
      const index = PHOTO_PAGES.indexOf(sentPage as typeof PHOTO_PAGES[number]);
      const next = PHOTO_PAGES[index + 1];
      if (next) setPage(next);
    },
    onError: () => { void refresh(); },
  });
  const deletion = useMutation({
    mutationFn: async (id: string) => { await remove({ data: { id } }); return id; },
    onSuccess: async id => {
      const photo = localRef.current.find(p => p.id === id);
      if (photo) URL.revokeObjectURL(photo.preview);
      setLocals(current => current.filter(p => p.id !== id));
      setNotice('تم حذف الصورة.');
      await refresh();
    },
  });
  const signIn = useMutation({ mutationFn: async () => {
    const result = await lovable.auth.signInWithOAuth('google', { redirect_uri: `${window.location.origin}/?photos=1`, extraParams: { prompt: 'select_account' } });
    if (result.error) throw result.error;
  } });
  const signOut = useMutation({ mutationFn: async () => {
    await queryClient.cancelQueries(); queryClient.clear();
    clearLocals();
    await supabase.auth.signOut();
    onOpenChange(false);
    await navigate({ to: '/', replace: true });
  } });
  const busy = send.isPending || deletion.isPending || signOut.isPending;
  const dirty = busy || locals.some(p => !p.saved);
  useBlocker({ shouldBlockFn: ({ current, next }) => dirty && current.pathname !== next.pathname, enableBeforeUnload: dirty });
  const allowLeave = () => !busy && (!locals.some(p => !p.saved) || window.confirm('الصور المختارة التي ما رفعتها لن تُحفظ. تبي تتركها وتكمل؟'));
  const changePage = (n: number) => {
    if (!allowLeave()) return;
    clearLocals(); setPage(n); setNotice(''); setSelectionError(''); send.reset(); deletion.reset();
  };
  const close = (value: boolean) => {
    if (!value && !allowLeave()) return;
    if (!value) clearLocals();
    onOpenChange(value);
  };
  const addFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.target.files ?? []);
    const valid: LocalPhoto[] = [];
    const errors: string[] = [];
    for (const file of chosen) {
      const error = validatePhotoFile(file);
      if (error) { errors.push(error); continue; }
      valid.push({ id: crypto.randomUUID(), file, preview: URL.createObjectURL(file), saved: false });
    }
    setLocals(current => [...current, ...valid]);
    setSelectionError([...new Set(errors)].join(' ')); setNotice(''); send.reset();
    event.target.value = '';
  };
  const saved = (photos.data ?? []).filter(p => !locals.some(l => l.id === p.id));
  const currentGroup = groups.data?.find(g => g.page === page);
  const index = PHOTO_PAGES.indexOf(page as typeof PHOTO_PAGES[number]);
  const completed = groups.data?.filter(g => g.status === 'submitted').length ?? 0;
  const sendable = !busy && !photos.isPending && !photos.isError && (locals.length > 0 || saved.some(p => p.ready));
  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="photo-dialog" closeLabel="إغلاق نافذة الصور" dir="rtl" onEscapeKeyDown={e => { if (busy) e.preventDefault(); }} onInteractOutside={e => { if (dirty) e.preventDefault(); }}>
      <header className="photo-heading"><div className="photo-heading-icon"><Images size={22}/></div><div><DialogTitle>إرسال صور الصفحات</DialogTitle><DialogDescription>صورك خاصة بحسابك · أرقام الصفحات المطبوعة</DialogDescription></div></header>
      {loading ? <div className="photo-empty" role="status"><LoaderCircle className="animate-spin"/>جارٍ التحقق من الدخول…</div> : !user ? <div className="photo-login">
        <div className="photo-lock"><LockKeyhole size={28}/></div><h2>مساحة خاصة لصور الدليل</h2><p>ادخل بحساب Google المحدد لك، ثم أضف صور كل صفحة كاملة وقريبة. قراءة الكتاب ما تحتاج دخول.</p>
        <Button className="google-photo-button" onClick={() => signIn.mutate()} disabled={signIn.isPending}><GoogleMark/>{signIn.isPending ? 'جارٍ فتح Google…' : 'المتابعة باستخدام Google'}</Button>
        {signIn.isError && <p role="alert">{friendlyError(signIn.error)}</p>}
      </div> : groups.isPending ? <div className="photo-empty" role="status"><LoaderCircle className="animate-spin"/>جارٍ تحميل تقدمك…</div> : groups.isError ? <div className="photo-empty"><LockKeyhole size={30}/><p role="alert">{friendlyError(groups.error)}</p><Button variant="outline" onClick={() => void groups.refetch()}>إعادة المحاولة</Button><Button variant="ghost" onClick={() => signOut.mutate()}>الخروج وتغيير الحساب</Button></div> : <>
        <div className="photo-progress"><span>أُرسلت {arabicNumber(completed)} من {arabicNumber(PHOTO_PAGES.length)} صفحة</span><span><LockKeyhole size={12}/> خاصة</span><div role="progressbar" aria-label="تقدم إرسال الصفحات" aria-valuemin={0} aria-valuemax={38} aria-valuenow={completed}><i style={{ width: `${completed / 38 * 100}%` }}/></div></div>
        <div className="photo-page-bar"><div><span className="photo-eyebrow">{arabicNumber(index + 1)} من {arabicNumber(PHOTO_PAGES.length)}</span><h2>الصفحة {arabicNumber(page)}</h2><span className="photo-status">{photoStatus(currentGroup?.status ?? 'not_sent')}</span></div><Select value={String(page)} onValueChange={n => changePage(Number(n))} disabled={busy} dir="rtl"><SelectTrigger aria-label="اختيار الصفحة" className="photo-page-select"><SelectValue/></SelectTrigger><SelectContent>{PHOTO_PAGES.map(n => <SelectItem key={n} value={String(n)}>الصفحة {arabicNumber(n)} · {photoStatus(groups.data?.find(g => g.page === n)?.status ?? 'not_sent')}</SelectItem>)}</SelectContent></Select></div>
        <div className="photo-scroll">
          <div className="photo-tips"><Camera size={19}/><p>صوّر الصفحة كاملة، وبعدها قرّب الحقول من فوق ومن تحت. خلّ الرقم المطبوع واضح، والجوال موازي للورقة بدون ظل.</p></div>
          <div className="photo-add-actions"><Button variant="outline" disabled={busy} onClick={() => cameraRef.current?.click()}><Camera size={17}/>تصوير صورة</Button><Button variant="outline" disabled={busy} onClick={() => filesRef.current?.click()}><Images size={17}/>اختيار صور</Button></div>
          <input ref={cameraRef} aria-label="تصوير صور الصفحة" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={addFiles} disabled={busy}/>
          <input ref={filesRef} aria-label="اختيار صور الصفحة" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addFiles} disabled={busy}/>
          <p className="photo-file-hint">JPG، PNG، WebP · حتى ٢٥ ميجابايت للصورة · بدون ضغط تلقائي</p>
          {photos.isPending ? <p role="status" className="photo-empty">جارٍ تحميل صور الصفحة…</p> : photos.isError ? <div className="photo-alert"><p role="alert">{friendlyError(photos.error)}</p><Button variant="outline" onClick={() => void photos.refetch()}>إعادة تحميل الصور</Button></div> : <div className="photo-grid">
            {saved.map((p, i) => <div className="photo-card" key={p.id}>{p.ready ? <a href={p.url} target="_blank" rel="noreferrer" aria-label={`فتح صورة ${arabicNumber(i + 1)} للصفحة ${arabicNumber(page)}`}><img src={p.url} alt={`صورة محفوظة للصفحة ${arabicNumber(page)}`} width={300} height={220} loading="lazy"/></a> : <div className="photo-incomplete"><CloudUpload size={25}/><span>رفع غير مكتمل</span><small>احذفها وأعد اختيار الصورة لإكمالها.</small></div>}<div className="photo-card-caption"><span title={p.name}>{p.name}</span><Button variant="ghost" size="icon-sm" aria-label={`حذف الصورة ${p.name}`} onClick={() => deletion.mutate(p.id)} disabled={busy}><Trash2 size={15}/></Button></div><span className="photo-card-status">{p.ready ? <><Check size={12}/> محفوظة</> : 'لم تُرسل'}</span></div>)}
            {locals.map(p => <div className="photo-card" key={p.id}><img src={p.preview} alt={`صورة مختارة للصفحة ${arabicNumber(page)}`} width={300} height={220}/><div className="photo-card-caption"><span title={p.file.name}>{p.file.name}</span><Button variant="ghost" size="icon-sm" aria-label={`حذف الصورة ${p.file.name}`} disabled={busy} onClick={() => deletion.mutate(p.id)}><Trash2 size={15}/></Button></div><span className="photo-card-status">{p.saved ? <><Check size={12}/> محفوظة</> : <><CloudUpload size={12}/> بانتظار الإرسال</>}</span></div>)}
          </div>}
          {!photos.isPending && !photos.isError && !saved.length && !locals.length && <div className="photo-no-images"><Images size={28}/><strong>أضف صور الصفحة {arabicNumber(page)}</strong><p>تقدر تضيف أكثر من صورة، وتراجعها قبل الإرسال.</p></div>}
          {selectionError && <p role="alert" className="photo-alert">{selectionError}</p>}
          {(send.isError || deletion.isError || signOut.isError) && <p role="alert" className="photo-alert">{friendlyError(send.error ?? deletion.error ?? signOut.error)}</p>}
          {notice && <p role="status" className="photo-success"><Check size={15}/>{notice}</p>}
        </div>
        <footer className="photo-footer"><p>الإرسال يحفظ الصور للمراجعة، وما يعني اعتماد المطابقة أو إرفاقها تلقائيًا بالمحادثة. الصور المختارة ما تُحفظ إلا بعد رفعها.</p><div className="photo-submit-row"><Button variant="outline" disabled={busy || index === 0} onClick={() => changePage(PHOTO_PAGES[index - 1] ?? page)}><ArrowRight size={16}/>السابقة</Button><Button disabled={!sendable} onClick={() => send.mutate()}>{send.isPending ? <><LoaderCircle size={16} className="animate-spin"/>جارٍ الإرسال…</> : <>{index === PHOTO_PAGES.length - 1 ? 'إرسال الصفحة الأخيرة' : 'إرسال والصفحة التالية'}<ArrowLeft size={16}/></>}</Button></div><div className="photo-bottom"><span>{locals.length ? `${arabicNumber(locals.filter(p => p.saved).length)} / ${arabicNumber(locals.length)} صور مختارة محفوظة` : 'تقدر ترجع وتضيف صور لاحقًا'}</span><button disabled={busy} onClick={() => { if (allowLeave()) signOut.mutate(); }}><LogOut size={12}/>تسجيل الخروج</button></div></footer>
      </>}
    </DialogContent>
  </Dialog>;
}