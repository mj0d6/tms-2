import { createFileRoute, useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, ChevronRight, ChevronsUpDown, Images, List, Minus, PanelLeftClose, Plus, Search, X } from 'lucide-react';
import { contents, COVER_PAGE, PAGE_NUMBERS, TOTAL_PAGES, type BookPage, type BookText } from '@/lib/book';
import { arabicContents, arabicPageHeight, PAPER_WIDTH, type BookLanguage } from '@/lib/book-ar';
import { ArabicPaper, ArabicText } from '@/components/arabic-paper';
import { useBookPage } from '@/hooks/use-book-page';
import logo from '@/assets/book/sama-logo.png.asset.json';
import ribbon from '@/assets/book/cover-ribbon.png.asset.json';
import footerOrnament from '@/assets/book/footer-full.png.asset.json';
import { cellLines, fitTextScale } from '@/lib/book-layout';
import { TmsAssistant } from '@/components/tms-assistant';
import { PagePhotoSubmissions } from '@/components/page-photo-submissions';

function RichCell({ cell, justify }: { cell: string; justify: boolean }) {
  return <>{cellLines(cell).map((line, i) => line.runs.length === 0 ? <div key={i} style={{ height: `${line.gap * 1.52}em` }} /> : <div key={i} className={`book-cell-line ${line.item || line.indent ? 'book-cell-item' : ''} ${line.lead ? 'book-cell-lead' : ''} ${justify && !line.last ? 'book-cell-justify' : ''}`}>{line.item ? <span className="book-cell-dash">-</span> : null}{line.runs.map((run, k) => <span key={k} style={{ fontWeight: run.bold ? 700 : undefined, fontStyle: run.italic ? 'italic' : undefined, textDecoration: run.underline ? 'underline' : undefined }}>{run.text}</span>)}</div>)}</>;
}

export const Route = createFileRoute('/')({
  validateSearch: (search): { q?: string; photos?: boolean; lang?: 'ar' } => ({ ...(search['lang'] === 'ar' ? { lang: 'ar' as const } : {}), ...(typeof search['q'] === 'string' ? { q: search['q'] } : {}), ...(search['photos'] === true || search['photos'] === 1 || search['photos'] === '1' ? { photos: true } : {}) }),
  head: ({ match }) => ({ meta: [
    { title: match.search.lang === 'ar' ? 'دليل مستخدم TMS2 | النسخة العربية الكاملة' : 'TMS2 User Guide | الكتاب الإلكتروني' },
    { name: 'description', content: 'دليل TMS2 للمستخدمين الخارجيين بالعربية والإنجليزية، في كتاب إلكتروني من ٢٠٤ صفحات مع الفهرس والقراءة المتتابعة.' },
    { property: 'og:title', content: 'TMS2 User Guide — External User Version' },
    { property: 'og:description', content: 'اقرأ دليل TMS2 كاملًا وتصفّح فصوله في كتاب إلكتروني متتابع الصفحات.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: BookReader,
});

function PositionedText({ text }: { text: BookText }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let cancelled = false;
    const fit = () => { if (!cancelled) element.style.transform = `scaleX(${fitTextScale(text.w, element.scrollWidth)})`; };
    void document.fonts.ready.then(fit);
    return () => { cancelled = true; };
  }, [text]);
  return <span ref={ref} className="book-text" style={{ left: text.x, top: text.y, fontSize: text.size, color: text.color, fontWeight: text.bold ? 700 : 400, fontStyle: text.italic ? 'italic' : 'normal' }}>{text.runs ? text.runs.map((run, i) => <span key={i} style={{ fontWeight: run.bold ? 700 : 400 }}>{run.text}</span>) : text.text}</span>;
}

function Paper({ data, scale }: { data: BookPage; scale: number }) {
  const width = 794;
  const normalized = width / data.width;
  const height = data.height * normalized;
  return <article aria-label={`محتوى الصفحة ${data.number}`} className="paper-wrap" style={{ width: width * scale, height: height * scale }}>
    <div className="paper" lang="en" dir="ltr" style={{ width: data.width, height: data.height, transform: `scale(${normalized * scale})` }}>
      {data.number === 1 ? <>
        <img className="cover-ribbon" src={ribbon.url} alt="" width={142} height={1852} />
        <img className="cover-logo" src={logo.url} alt="Saudi Central Bank — البنك المركزي السعودي" fetchPriority="high" width={492} height={211} />
        <div className="cover-title"><h1>TMS2 User Guide</h1><p>External User Version</p><span>V1.0</span></div>
        <span className="cover-public">Public - عام</span>
      </> : <>
        <img className="book-footer-ornament" style={data.footerShift ? { bottom: 115 - data.footerShift } : undefined} src={footerOrnament.url} alt="" loading="lazy" decoding="async" width={1489} height={80} />
        {data.rules.map((rule, i) => <div key={`r${i}`} className="book-rule" style={{ left: rule.x, top: rule.y, width: rule.w, height: rule.h, ...(rule.dotted ? { borderBottom: `${rule.h}px dotted ${rule.color}` } : { background: rule.color }) }} />)}
        {data.images.map((image, i) => <img key={`i${i}`} src={image.url} alt={image.alt} loading="lazy" decoding="async" width={Math.round(image.w)} height={Math.round(image.h)} className="book-image" style={{ left: image.x, top: image.y, width: image.w, height: image.h }} />)}
        {data.texts.map((text, i) => <PositionedText key={`t${i}`} text={text} />)}
        {data.contentsLines?.map((line, i) => <div key={`c${i}`} className="book-contents-line" style={{ left: line.x, top: line.y, width: line.w, fontSize: line.size, color: line.color, fontWeight: line.bold ? 700 : 400 }}><span style={{ width: line.titleX - line.x }}>{line.number}</span><span>{line.title}</span><span className="book-contents-dots" /><span>{line.page}</span></div>)}
        {data.tables.map((table, i) => <table key={`table${i}`} className={`book-table ${table.rowSpans ? 'book-matrix' : ''} ${table.rich ? 'book-rich' : ''}`} style={{ left: table.x, top: table.y, width: table.w, height: table.h, fontSize: table.fontSize ?? 25 }}><colgroup>{table.columnWidths.map((w, k) => <col key={k} style={{ width: `${w}%` }} />)}</colgroup><tbody>{table.rows.map((row, j) => <tr key={j} style={{ height: `${table.rowHeights?.[j] ?? 100 / table.rows.length}%` }}>{row.map((cell, k) => {
          const cellStyle = table.styles?.[j]?.[k];
          const rowSpan = table.rowSpans?.[j]?.[k] ?? 1;
          if (rowSpan === 0) return null;
          const style = { background: cellStyle?.background, color: cellStyle?.color, fontWeight: cellStyle?.bold ? 700 : 400, textAlign: cellStyle?.align ?? 'left', verticalAlign: cellStyle?.valign };
          const content = table.rowSpans && cell === '✓' ? <span className="book-matrix-check">✓</span> : table.rich ? <RichCell cell={cell} justify={cellStyle?.align === 'justify'} /> : cell;
          return j === 0 ? <th key={k} style={style}>{content}</th> : <td key={k} rowSpan={rowSpan} style={style} className={table.rowSpans && k === 0 ? 'book-category-cell' : undefined}>{content}</td>;
        })}</tr>)}</tbody></table>)}
      </>}
    </div>
  </article>;
}

function PageSection({ number, scale, language, goTo }: { number: number; scale: number; language: BookLanguage; goTo: (page: number) => void }) {
  const { ref, page, status, retry } = useBookPage(number, language);
  const height = language === 'ar' ? arabicPageHeight(number) * (794 / PAPER_WIDTH) * scale : COVER_PAGE.height * (794 / COVER_PAGE.width) * scale;
  return <section ref={ref} id={`page-${number}`} data-page={number} aria-label={`صفحة ${number}`} className="page-section">
    <div className="page-caption"><span>{number === 1 ? 'الغلاف' : `صفحة ${number}`}</span><span>{String(number).padStart(3, '0')} / {TOTAL_PAGES}</span></div>
    {page ? page.language === 'ar' ? <ArabicPaper data={page.data} scale={scale} goTo={goTo} /> : <Paper data={page.data} scale={scale} /> : <div className="paper-wrap paper-loading" style={{ width: 794 * scale, height }} aria-busy={status === 'loading'}>
      {status === 'error' ? <><span>تعذّر تحميل الصفحة {number}</span><button onClick={retry}>إعادة المحاولة</button></> : <span>جارٍ تحميل الصفحة {number}…</span>}
    </div>}
  </section>;
}

function BookReader() {
  const [sidebar, setSidebar] = useState(false);
  const [expanded, setExpanded] = useState<string | null>('1');
  const { q, photos: photosOpen, lang } = useSearch({ from: '/' });
  const language: BookLanguage = lang ?? 'en';
  const chapters = language === 'ar' ? arabicContents : contents;
  const navigate = useNavigate({ from: '/' });
  const filter = q ?? '';
  const setFilter = (value: string) => { void navigate({ to: '.', search: { ...(lang ? { lang } : {}), ...(value ? { q: value } : {}), ...(photosOpen ? { photos: true } : {}) }, replace: true, resetScroll: false }); };
  const setPhotosOpen = (open: boolean) => { void navigate({ to: '.', search: { ...(lang ? { lang } : {}), ...(q ? { q } : {}), ...(open ? { photos: true } : {}) }, replace: true, resetScroll: false }); };
  const [current, setCurrent] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const pageInputRef = useRef<HTMLInputElement>(null);
  const [zoom, setZoom] = useState(100);
  const [availableWidth, setAvailableWidth] = useState(850);
  const [hydrated, setHydrated] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const scale = Math.min(1, Math.max(0.2, (availableWidth - 48) / 794)) * zoom / 100;
  const active = [...chapters].reverse().find((item) => current >= item.page);

  useEffect(() => { setHydrated(true); if (window.innerWidth >= 1024) setSidebar(true); }, []);
  useEffect(() => {
    if (document.activeElement !== pageInputRef.current) setPageInput(String(current));
  }, [current]);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => { if (entry) setAvailableWidth(entry.contentRect.width); });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const headerBottom = window.innerWidth < 768 ? 148 : 170;
      const focusLine = headerBottom + 32;
      let best = 1;
      for (const element of document.querySelectorAll<HTMLElement>('[data-page]')) {
        const bounds = element.getBoundingClientRect();
        if (bounds.top <= focusLine) best = Number(element.dataset['page']) || best;
        if (bounds.bottom > focusLine) break;
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) best = TOTAL_PAGES;
      setCurrent(best);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, [scale]);

  // Both editions share page numbers but not page heights, so the reader's place is restored after switching.
  const place = useRef<{ page: number; progress: number } | null>(null);
  const setLanguage = (next: BookLanguage) => {
    if (next === language) return;
    const bounds = document.getElementById(`page-${current}`)?.getBoundingClientRect();
    const top = window.innerWidth < 768 ? 148 : 170;
    place.current = { page: current, progress: bounds ? Math.max(0, Math.min(1, (top - bounds.top) / bounds.height)) : 0 };
    void navigate({ to: '.', search: { ...(next === 'ar' ? { lang: next } : {}), ...(photosOpen ? { photos: true } : {}) }, replace: true, resetScroll: false });
  };
  useLayoutEffect(() => {
    const saved = place.current;
    const section = saved && document.getElementById(`page-${saved.page}`);
    if (!saved || !section) return;
    place.current = null;
    const bounds = section.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + bounds.top - (window.innerWidth < 768 ? 148 : 170) + bounds.height * saved.progress, behavior: 'instant' });
  }, [language]);

  const goTo = (number: number) => {
    const n = Math.max(1, Math.min(TOTAL_PAGES, Math.round(number)));
    if (!Number.isFinite(n)) return;
    const section = document.getElementById(`page-${n}`);
    if (section) window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().top - (window.innerWidth < 768 ? 148 : 170), behavior: 'instant' });
    setCurrent(n); setPageInput(String(n));
    if (window.innerWidth < 1024) setSidebar(false);
  };

  return <div className={`reader ${sidebar ? 'with-sidebar' : ''}`}>
    <header className="reader-header">
      <div className="reader-brand"><div className="brand-symbol"><BookOpen size={23} strokeWidth={1.5} /></div><div><strong>TMS2 User Guide</strong><span>EXTERNAL USER VERSION · V1.0</span></div></div>
      <div className="header-right"><button className="photo-launch" aria-label="إرسال صور الصفحات" onClick={() => setPhotosOpen(true)}><Images size={17}/><span>إرسال صور الصفحات</span></button><span className="edition"><span />الكتاب الإلكتروني</span><div className="header-divider" /><img src={logo.url} alt="البنك المركزي السعودي" /></div>
    </header>
    <div className="reader-toolbar">
      <div className="toolbar-start"><button className={`tool-button contents-toggle ${sidebar ? 'selected' : ''}`} onClick={() => setSidebar(!sidebar)} aria-label="عرض الفهرس" aria-expanded={sidebar}><List size={18} /><span>الفهرس</span></button><div className="language-switch" role="group" aria-label="لغة الدليل"><button lang="ar" aria-pressed={language === 'ar'} onClick={() => setLanguage('ar')}>العربية</button><button lang="en" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English</button></div><span className="toolbar-line" /><span className="reading-mode"><ChevronsUpDown size={15} /> قراءة متتابعة</span></div>
      <div className="toolbar-end"><div className="zoom-controls"><button className="icon-button" aria-label="تصغير الصفحة" disabled={zoom <= 75} onClick={() => setZoom(Math.max(75, zoom - 25))}><Minus size={16} /></button><button className="zoom-reset" aria-label="إعادة ضبط التكبير" onClick={() => setZoom(100)}>{zoom}%</button><button className="icon-button" aria-label="تكبير الصفحة" disabled={zoom >= 200} onClick={() => setZoom(Math.min(200, zoom + 25))}><Plus size={16} /></button></div><span className="toolbar-line" /><form className="page-navigation" onSubmit={(event) => { event.preventDefault(); goTo(Number(pageInput)); }}><label htmlFor="page-number">صفحة</label><input ref={pageInputRef} id="page-number" aria-label="رقم الصفحة" type="number" min="1" max={TOTAL_PAGES} value={pageInput} onChange={(event) => setPageInput(event.target.value)} onBlur={() => { if (!pageInput) setPageInput(String(current)); }} /><span className="page-total">/ {TOTAL_PAGES}</span><button type="button" className="icon-button jump-button" aria-label="الانتقال إلى الصفحة" onClick={() => goTo(Number(pageInput))}><ArrowDown size={15} /></button></form></div>
    </div>
    {sidebar && <><button className="sidebar-backdrop" aria-label="إغلاق الفهرس" onClick={() => setSidebar(false)} /><aside className="reader-sidebar" aria-label="فهرس الكتاب">
      <div className="sidebar-heading"><span>محتويات الكتاب</span><button className="icon-button" aria-label="إخفاء الفهرس" onClick={() => setSidebar(false)}><PanelLeftClose size={17} /></button></div>
      <label className="contents-search"><Search size={16} /><input aria-label="البحث في الفهرس" placeholder="البحث في الفهرس…" value={filter} onChange={(event) => setFilter(event.target.value)} />{filter && <button className="icon-button" onClick={() => setFilter('')} aria-label="مسح البحث"><X size={14} /></button>}</label>
      <nav className="contents-list" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}><button className={`contents-cover ${current === 1 ? 'active' : ''}`} onClick={() => goTo(1)}><BookOpen size={16} /><span>{language === 'ar' ? 'الغلاف' : 'Cover'}</span><span className="chapter-page">1</span></button><button className={`contents-cover ${current >= 3 && current <= 7 ? 'active' : ''}`} onClick={() => goTo(3)}><List size={16} /><span>{language === 'ar' ? 'جدول المحتويات' : 'Table of Contents'}</span><span className="chapter-page">3</span></button>
      <div className="contents-divider" />
      {chapters.filter((item) => `${item.title} ${item.children.map((child) => child.title).join(' ')}`.toLowerCase().includes(filter.toLowerCase())).map((item) => <div className="chapter" key={item.number}><div className={`chapter-row ${active?.number === item.number ? 'active' : ''}`}><button className="chapter-link" onClick={() => goTo(item.page)}><span className="chapter-number">{item.number.padStart(2, '0')}</span><span className="chapter-title">{language === 'ar' ? <ArabicText text={item.title} /> : item.title}</span><span className="chapter-page">{item.page}</span></button>{item.children.length > 0 && <button className="chapter-expand" aria-label={`تفاصيل ${item.title}`} aria-expanded={expanded === item.number} onClick={() => setExpanded(expanded === item.number ? null : item.number)}>{expanded === item.number ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>}</div>{(expanded === item.number || filter) && item.children.length > 0 && <div className="chapter-children">{item.children.map((child) => <button key={child.title} onClick={() => goTo(child.page)}><span>{language === 'ar' ? <ArabicText text={child.title} /> : child.title}</span><span className="chapter-page">{child.page}</span></button>)}</div>}</div>)}
      {filter && !chapters.some((item) => `${item.title} ${item.children.map((child) => child.title).join(' ')}`.toLowerCase().includes(filter.toLowerCase())) && <p className="no-results" dir="rtl">لا توجد نتائج</p>}
      </nav><div className="sidebar-footer"><span className="verified-dot"><Check size={11} /></span><span>٢٠٤ صفحات · الإصدار ١.٠</span></div>
    </aside></>}
    <main ref={stage} className="reading-stage"><div className="book-intro"><div className="book-breadcrumb"><span>الدليل</span><ChevronRight size={12} /><span>{current === 1 ? 'الغلاف' : active?.title ?? 'محتويات الكتاب'}</span></div><div className="document-status"><span /> {language === 'ar' ? 'نسخة المستخدم الخارجي' : 'External User Version'}</div></div><div className="book-pages" style={{ '--paper-width': `${794 * scale}px` } as CSSProperties}>{PAGE_NUMBERS.map((number) => <PageSection key={`${language}-${number}`} number={number} scale={scale} language={language} goTo={goTo} />)}</div><div className="end-of-book"><BookOpen size={22} /><span>نهاية الكتاب</span><button onClick={() => goTo(1)}>العودة إلى البداية <ArrowUp size={14} /></button></div></main>
    <TmsAssistant goTo={goTo} />
    <PagePhotoSubmissions open={!!photosOpen} onOpenChange={setPhotosOpen} />
    <footer className="reader-status"><div><span className="status-dot" /><span>{hydrated ? 'وضع القراءة' : 'الكتاب الإلكتروني'}</span><span className="status-divider">·</span><span>TMS2 User Guide</span></div><div><span className="footer-progress">{Math.round(current / TOTAL_PAGES * 100)}%</span><span>صفحة {current} من {TOTAL_PAGES}</span><button aria-label="العودة إلى أعلى الكتاب" onClick={() => goTo(1)}><ArrowUp size={15} /></button></div></footer>
  </div>;
}
