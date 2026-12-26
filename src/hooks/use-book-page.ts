import { useCallback, useEffect, useRef, useState } from 'react';
import { COVER_PAGE, type BookPage } from '@/lib/book';
import { ARABIC_COVER, type ArabicPage, type BookLanguage } from '@/lib/book-ar';

type PageStatus = 'idle' | 'loading' | 'ready' | 'error';
export type LoadedPage = { language: 'en'; data: BookPage } | { language: 'ar'; data: ArabicPage };

const cover = (language: BookLanguage): LoadedPage => language === 'ar' ? { language, data: ARABIC_COVER } : { language, data: COVER_PAGE };

export function useBookPage(number: number, language: BookLanguage) {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(number === 1);
  const [page, setPage] = useState<LoadedPage | null>(number === 1 ? cover(language) : null);
  const [status, setStatus] = useState<PageStatus>(number === 1 ? 'ready' : 'idle');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: '1400px 0px', threshold: 0 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near || number === 1) return;
    const controller = new AbortController();
    setStatus('loading');
    fetch(`/book/${language === 'ar' ? 'ar/' : ''}pages/page-${String(number).padStart(3, '0')}.json`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Page ${number} could not be loaded`);
        return response.json() as Promise<BookPage & ArabicPage>;
      })
      .then((data) => {
        if (data.number !== number) throw new Error(`Incorrect content for page ${number}`);
        setPage(language === 'ar' ? { language, data } : { language, data });
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setStatus('error');
      });
    return () => controller.abort();
  }, [attempt, language, near, number]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ref, page, status, retry };
}
