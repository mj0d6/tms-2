import { createFileRoute, useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, ChevronRight, ChevronsUpDown, List, Minus, PanelLeftClose, Plus, Search, X } from 'lucide-react';
import { contents, COVER_PAGE, PAGE_NUMBERS, TOTAL_PAGES, type BookPage, type BookText } from '@/lib/book';
import { useBookPage } from '@/hooks/use-book-page';
import logo from '@/assets/book/sama-logo.png.asset.json';
import ribbon from '@/assets/book/cover-ribbon.png.asset.json';
import footerOrnament from '@/assets/book/footer-ornament.png.asset.json';

export const Route = createFileRoute('/')({
  validateSearch: (search): { q?: string } => ({ q: typeof search['q'] === 'string' ? search['q'] : undefined }),
  head: () => ({ meta: [
    { title: 'TMS2 User Guide | الكتاب الإلكتروني' },
    { name: 'description', content: 'دليل TMS2 للمستخدمين الخارجيين، في كتاب إلكتروني من ٢٠٤ صفحات مع الفهرس والقراءة المتتابعة.' },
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
    const fit = () => { const width = element.scrollWidth; if (width > 0) element.style.transform = `scaleX(${text.w / width})`; };
    void document.fonts.ready.then(fit);
  }, [text]);
  return <span ref={ref} className="book-text" style={{ left: text.x, top: text.y, fontSize: text.size, color: text.color, fontWeight: text.bold ? 700 : 400, fontStyle: text.italic ? 'italic' : 'normal' }}>{text.text}</span>;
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
        <img className="book-footer-ornament" src={footerOrnament.url} alt="" loading="lazy" decoding="async" width={280} height={105} />
        {data.rules.map((rule, i) => <div key={`r${i}`} className="book-rule" style={{ left: rule.x, top: rule.y, width: rule.w, height: rule.h, background: rule.color }} />)}
        {data.images.map((image, i) => <img key={`i${i}`} src={image.url} alt={image.alt} loading="lazy" decoding="async" width={Math.round(image.w)} height={Math.round(image.h)} className="book-image" style={{ left: image.x, top: image.y, width: image.w, height: image.h }} />)}
        {data.texts.map((text, i) => <PositionedText key={`t${i}`} text={text} />)}
        {data.tables.map((table, i) => <table key={`table${i}`} className="book-table" style={{ left: table.x, top: table.y, width: table.w, height: table.h, fontSize: table.fontSize ?? 25 }}><colgroup>{table.columnWidths.map((w, k) => <col key={k} style={{ width: `${w}%` }} />)}</colgroup><tbody>{table.rows.map((row, j) => <tr key={j} style={{ height: `${table.rowHeights?.[j] ?? 100 / table.rows.length}%` }}>{row.map((cell, k) => {
          const cellStyle = table.styles?.[j]?.[k];
          const style = { background: cellStyle?.background, color: cellStyle?.color, fontWeight: cellStyle?.bold ? 700 : 400, textAlign: cellStyle?.align ?? 'left' };
          return j === 0 ? <th key={k} style={style}>{cell}</th> : <td key={k} style={style}>{cell}</td>;
        })}</tr>)}</tbody></table>)}
      </>}
    </div>
  </article>;
}

function PageSection({ number, scale }: { number: number; scale: number }) {
  const { ref, page, status, retry } = useBookPage(number);
  const height = COVER_PAGE.height * (794 / COVER_PAGE.width) * scale;
  return <section ref={ref} id={`page-${number}`} data-page={number} aria-label={`صفحة ${number}`} className="page-section">
    <div className="page-caption"><span>{number === 1 ? 'الغلاف' : `صفحة ${number}`}</span><span>{String(number).padStart(3, '0')} / {TOTAL_PAGES}</span></div>
    {page ? <Paper data={page} scale={scale} /> : <div className="paper-wrap paper-loading" style={{ width: 794 * scale, height }} aria-busy={status === 'loading'}>
      {status === 'error' ? <><span>تعذّر تحميل الصفحة {number}</span><button onClick={retry}>إعادة المحاولة</button></> : <span>جارٍ تحميل الصفحة {number}…</span>}
    </div>}
  </section>;
}

function BookReader() {
  const [sidebar, setSidebar] = useState(false);
  const [expanded, setExpanded] = useState<string | null>('1');
  const { q } = useSearch({ from: '/' });
  const navigate = useNavigate({ from: '/' });
  const filter = q ?? '';
  const setFilter = (value: string) => { void navigate({ to: '.', search: { q: value || undefined }, replace: true }); };
  const [current, setCurrent] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(100);
  const [availableWidth, setAvailableWidth] = useState(850);
  const [hydrated, setHydrated] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const scale = Math.min(1, Math.max(0.2, (availableWidth - 48) / 794)) * zoom / 100;
  const active = [...contents].reverse().find((item) => current >= item.page);

  useEffect(() => { setHydrated(true); if (window.innerWidth >= 1024) setSidebar(true); }, []);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => { if (entry) setAvailableWidth(entry.contentRect.width); });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) {
        const n = Number((entry.target as HTMLElement).dataset['page']);
        if (n) setCurrent(n);
      }
    }, { rootMargin: '-130px 0px -55% 0px', threshold: 0 });
    document.querySelectorAll('[data-page]').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [scale]);

  const goTo = (number: number) => {
    const n = Math.max(1, Math.min(TOTAL_PAGES, Math.round(number)));
    if (!Number.isFinite(n)) return;
    document.getElementById(`page-${n}`)?.scrollIntoView({ behavior: 'instant', block: 'start' });
    setCurrent(n); setPageInput(String(n));
    if (window.innerWidth < 1024) setSidebar(false);
  };

  return <div className={`reader ${sidebar ? 'with-sidebar' : ''}`}>
    <header className="reader-header">
      <div className="reader-brand"><div className="brand-symbol"><BookOpen size={23} strokeWidth={1.5} /></div><div><strong>TMS2 User Guide</strong><span>EXTERNAL USER VERSION · V1.0</span></div></div>
      <div className="header-right"><span className="edition"><span />الكتاب الإلكتروني</span><div className="header-divider" /><img src={logo.url} alt="البنك المركزي السعودي" /></div>
    </header>
    <div className="reader-toolbar">
      <div className="toolbar-start"><button className={`tool-button contents-toggle ${sidebar ? 'selected' : ''}`} onClick={() => setSidebar(!sidebar)} aria-label="عرض الفهرس" aria-expanded={sidebar}><List size={18} /><span>الفهرس</span></button><span className="toolbar-line" /><span className="reading-mode"><ChevronsUpDown size={15} /> قراءة متتابعة</span></div>
      <div className="toolbar-end"><div className="zoom-controls"><button className="icon-button" aria-label="تصغير الصفحة" disabled={zoom <= 75} onClick={() => setZoom(Math.max(75, zoom - 25))}><Minus size={16} /></button><button className="zoom-reset" aria-label="إعادة ضبط التكبير" onClick={() => setZoom(100)}>{zoom}%</button><button className="icon-button" aria-label="تكبير الصفحة" disabled={zoom >= 200} onClick={() => setZoom(Math.min(200, zoom + 25))}><Plus size={16} /></button></div><span className="toolbar-line" /><form className="page-navigation" onSubmit={(event) => { event.preventDefault(); goTo(Number(pageInput)); }}><label htmlFor="page-number">صفحة</label><input id="page-number" aria-label="رقم الصفحة" type="number" min="1" max={TOTAL_PAGES} value={pageInput} onChange={(event) => setPageInput(event.target.value)} onBlur={() => { if (!pageInput) setPageInput(String(current)); }} /><span className="page-total">/ {TOTAL_PAGES}</span><button type="button" className="icon-button jump-button" aria-label="الانتقال إلى الصفحة" onClick={() => goTo(Number(pageInput))}><ArrowDown size={15} /></button></form></div>
    </div>
    {sidebar && <><button className="sidebar-backdrop" aria-label="إغلاق الفهرس" onClick={() => setSidebar(false)} /><aside className="reader-sidebar" aria-label="فهرس الكتاب">
      <div className="sidebar-heading"><span>محتويات الكتاب</span><button className="icon-button" aria-label="إخفاء الفهرس" onClick={() => setSidebar(false)}><PanelLeftClose size={17} /></button></div>
      <label className="contents-search"><Search size={16} /><input aria-label="البحث في الفهرس" placeholder="البحث في الفهرس…" value={filter} onChange={(event) => setFilter(event.target.value)} />{filter && <button className="icon-button" onClick={() => setFilter('')} aria-label="مسح البحث"><X size={14} /></button>}</label>
      <nav className="contents-list" lang="en" dir="ltr"><button className={`contents-cover ${current === 1 ? 'active' : ''}`} onClick={() => goTo(1)}><BookOpen size={16} /><span>Cover</span><span className="chapter-page">1</span></button><button className={`contents-cover ${current >= 3 && current <= 7 ? 'active' : ''}`} onClick={() => goTo(3)}><List size={16} /><span>Table of Contents</span><span className="chapter-page">3</span></button>
      <div className="contents-divider" />
      {contents.filter((item) => `${item.title} ${item.children.map((child) => child.title).join(' ')}`.toLowerCase().includes(filter.toLowerCase())).map((item) => <div className="chapter" key={item.number}><div className={`chapter-row ${active?.number === item.number ? 'active' : ''}`}><button className="chapter-link" onClick={() => goTo(item.page)}><span className="chapter-number">{item.number.padStart(2, '0')}</span><span className="chapter-title">{item.title}</span><span className="chapter-page">{item.page}</span></button>{item.children.length > 0 && <button className="chapter-expand" aria-label={`تفاصيل ${item.title}`} aria-expanded={expanded === item.number} onClick={() => setExpanded(expanded === item.number ? null : item.number)}>{expanded === item.number ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>}</div>{(expanded === item.number || filter) && item.children.length > 0 && <div className="chapter-children">{item.children.map((child) => <button key={child.title} onClick={() => goTo(child.page)}><span>{child.title}</span><span className="chapter-page">{child.page}</span></button>)}</div>}</div>)}
      {filter && !contents.some((item) => `${item.title} ${item.children.map((child) => child.title).join(' ')}`.toLowerCase().includes(filter.toLowerCase())) && <p className="no-results" dir="rtl">لا توجد نتائج</p>}
      </nav><div className="sidebar-footer"><span className="verified-dot"><Check size={11} /></span><span>٢٠٤ صفحات · الإصدار ١.٠</span></div>
    </aside></>}
    <main ref={stage} className="reading-stage"><div className="book-intro"><div className="book-breadcrumb"><span>الدليل</span><ChevronRight size={12} /><span>{current === 1 ? 'الغلاف' : active?.title ?? 'محتويات الكتاب'}</span></div><div className="document-status"><span /> External User Version</div></div><div className="book-pages" style={{ '--paper-width': `${794 * scale}px` } as CSSProperties}>{PAGE_NUMBERS.map((number) => <PageSection key={number} number={number} scale={scale} />)}</div><div className="end-of-book"><BookOpen size={22} /><span>نهاية الكتاب</span><button onClick={() => goTo(1)}>العودة إلى البداية <ArrowUp size={14} /></button></div></main>
    <footer className="reader-status"><div><span className="status-dot" /><span>{hydrated ? 'وضع القراءة' : 'الكتاب الإلكتروني'}</span><span className="status-divider">·</span><span>TMS2 User Guide</span></div><div><span className="footer-progress">{Math.round(current / TOTAL_PAGES * 100)}%</span><span>صفحة {current} من {TOTAL_PAGES}</span><button aria-label="العودة إلى أعلى الكتاب" onClick={() => goTo(1)}><ArrowUp size={15} /></button></div></footer>
  </div>;
}
