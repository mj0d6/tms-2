import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArabicDiagram } from '@/components/arabic-diagrams';
import { arabicPageHeight, arabicRuns, PAPER_HEIGHT, PAPER_WIDTH, type ArabicBlock, type ArabicPage } from '@/lib/book-ar';
import logo from '@/assets/book/sama-logo.png.asset.json';
import ribbon from '@/assets/book/cover-ribbon.png.asset.json';
import footerOrnament from '@/assets/book/footer-full.png.asset.json';

export function ArabicText({ text, icon }: { text: string; icon?: string | undefined }) {
  return <>{arabicRuns(text).map((run, i) => {
    if (run.icon) return icon ? <img key={i} className="arabic-icon" src={icon} alt="" /> : null;
    const style: CSSProperties = { ...(run.bold ? { fontWeight: 700 } : {}), ...(run.italic ? { fontStyle: 'italic' } : {}), ...(run.underline ? { textDecoration: 'underline' } : {}) };
    return run.ltr ? <bdi key={i} dir="ltr" lang="en" style={style}>{run.text}</bdi> : run.bold || run.italic || run.underline ? <span key={i} style={style}>{run.text}</span> : <Fragment key={i}>{run.text}</Fragment>;
  })}</>;
}

const plain = (text: string) => text.replace(/<[^>]+>|\[\[|\]\]/g, '');

function Cell({ paragraphs }: { paragraphs: string[] }) {
  return <>{paragraphs.map((text, i) => text === '✓' ? <span key={i} className="book-matrix-check">✓</span> : text.startsWith('- ') ? <p key={i} className="arabic-cell-item"><ArabicText text={text.slice(2)} /></p> : <p key={i}><ArabicText text={text} /></p>)}</>;
}

function Grid({ block }: { block: Extract<ArabicBlock, { t: 'info' | 'grid' }> }) {
  const matrix = block.widths.length === 8;
  return <table className={`arabic-table arabic-${block.t} ${matrix ? 'arabic-matrix' : ''}`}><colgroup>{block.widths.map((width, i) => <col key={i} style={{ width: `${width}%` }} />)}</colgroup><tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => {
    const span = block.spans?.[r]?.[c] ?? 1;
    if (span === 0) return null;
    if (block.t === 'info' ? c === 0 : r === 0) return <th key={c} scope={block.t === 'info' ? 'row' : 'col'}><Cell paragraphs={cell} /></th>;
    return <td key={c} rowSpan={span} className={block.spans && c === 0 ? 'arabic-category' : undefined}><Cell paragraphs={cell} /></td>;
  })}</tr>)}</tbody></table>;
}

function Block({ block, goTo }: { block: ArabicBlock; goTo: (page: number) => void }) {
  switch (block.t) {
    case 'cover':
      return null;
    case 'heading': {
      const Tag = block.level === 1 ? 'h2' : block.level === 2 ? 'h3' : 'h4';
      return <Tag className={`arabic-heading arabic-heading-${block.level}`}>{block.number && <bdi className="arabic-number">{block.number}</bdi>}<span><ArabicText text={block.text} /></span></Tag>;
    }
    case 'part':
      return <p className="arabic-part"><ArabicText text={block.text} /></p>;
    case 'text':
      return <p className={`arabic-line arabic-depth-${block.depth ?? 0} ${block.marker ? 'arabic-item' : ''}`}>{block.marker && <span className="arabic-marker">{block.marker}</span>}<span><ArabicText text={block.text} icon={block.icon} /></span></p>;
    case 'note':
      return <aside className="arabic-note"><strong>ملاحظات</strong><div>{block.items.map((item, i) => <p key={i}><ArabicText text={item} /></p>)}{block.image && <img src={block.image.url} alt="رسالة النظام المرتبطة بالملاحظة" width={Math.round(block.image.w)} height={Math.round(block.image.h)} loading="lazy" decoding="async" />}</div></aside>;
    case 'figure': {
      const caption = plain(block.caption);
      return <figure className="arabic-figure">{block.diagram ? <ArabicDiagram name={block.diagram} title={caption} /> : block.images?.map((image, i) => <img key={i} src={image.url} alt={caption || 'صورة شاشة من النظام'} width={Math.round(image.w)} height={Math.round(image.h)} loading="lazy" decoding="async" />)}{block.number > 0 && <figcaption>الشكل {block.number}. <ArabicText text={block.caption} /></figcaption>}</figure>;
    }
    case 'result':
      return <section className="arabic-result">{block.title && <strong>{block.title}</strong>}<div>{block.items.map((item, i) => <p key={i}><ArabicText text={item} /></p>)}</div></section>;
    case 'contents':
      return <ol className="arabic-contents">{block.lines.map((line, i) => <li key={i} className={`arabic-contents-${line.level}`}><button onClick={() => goTo(line.page)}><bdi className="arabic-number">{line.number}</bdi><span><ArabicText text={line.title} /></span><i /><span>{line.page}</span></button></li>)}</ol>;
    default:
      return <Grid block={block} />;
  }
}

export function ArabicPaper({ data, scale, goTo }: { data: ArabicPage; scale: number; goTo: (page: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(() => arabicPageHeight(data.number));
  const normalized = 794 / PAPER_WIDTH;
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setHeight(Math.max(PAPER_HEIGHT, element.offsetHeight)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const cover = data.number === 1;
  return <article aria-label={`محتوى الصفحة ${data.number}`} className="paper-wrap" style={{ width: 794 * scale, height: height * normalized * scale }}>
    <div ref={ref} className={`paper arabic-paper ${cover ? 'arabic-cover' : ''}`} lang="ar" dir="rtl" style={{ width: PAPER_WIDTH, minHeight: PAPER_HEIGHT, transform: `scale(${normalized * scale})` }}>
      {cover ? <>
        <img className="cover-ribbon" src={ribbon.url} alt="" width={142} height={1852} />
        <img className="cover-logo" src={logo.url} alt="Saudi Central Bank — البنك المركزي السعودي" fetchPriority="high" width={492} height={211} />
        <div className="cover-title"><h1>دليل مستخدم <bdi dir="ltr">TMS2</bdi></h1><p>نسخة المستخدم الخارجي</p><span dir="ltr">V1.0</span></div>
        <span className="cover-public"><bdi dir="ltr">Public</bdi> - عام</span>
      </> : <>
        {data.blocks.map((block, i) => <Block key={i} block={block} goTo={goTo} />)}
        <footer className="arabic-footer"><span>{data.number}</span><img src={footerOrnament.url} alt="" loading="lazy" decoding="async" width={1489} height={80} /></footer>
      </>}
    </div>
  </article>;
}
