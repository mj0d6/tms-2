import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

const PhotoSession = createContext<{ user: User | null; loading: boolean }>({ user: null, loading: true });
export function PhotoSessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    let active = true;
    let changed = false;
    void supabase.auth.getSession().then(({ data }) => { if (active && !changed) { setUser(data.session?.user ?? null); setLoading(false); } }).catch(() => { if (active && !changed) setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'USER_UPDATED') return;
      changed = true;
      setUser(session?.user ?? null); setLoading(false);
      if (event === 'SIGNED_OUT') queryClient.removeQueries({ queryKey: ['page-photos'] });
      else void queryClient.invalidateQueries({ queryKey: ['page-photos'] });
      void router.invalidate();
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [queryClient, router]);
  return <PhotoSession.Provider value={{ user, loading }}>{children}</PhotoSession.Provider>;
}
export function usePhotoSession() { return useContext(PhotoSession); }