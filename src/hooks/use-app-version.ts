import { useEffect, useRef, useState } from 'react';

declare const __APP_VERSION__: string;
export const appVersion = __APP_VERSION__;

const HOUR = 3600000;
const KEY = 'northbound-reloaded-for';

// Phones keep a tab's page for days without reloading it, so an open page can run old code
// (for example a satellite rule that has since been removed). This checks the published
// version.json on opening, hourly and when the page comes back into view. When the code has
// changed, it reloads by itself only after the page was out of view for an hour or more, so
// nobody loses their place in the middle of a pass; otherwise it offers a Reload button.
export function useAppVersion() {
  const [updateReady, setUpdateReady] = useState(false);
  const latest = useRef('');
  const lastCheck = useRef(0);
  const hiddenSince = useRef(0);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    // Reload once per new version: if the reloaded page still runs old code (an HTTP cache
    // serving the previous page), stop and show the button rather than reload again.
    const reload = () => {
      try {
        if (sessionStorage.getItem(KEY) === latest.current) return setUpdateReady(true);
        sessionStorage.setItem(KEY, latest.current);
      } catch {
        return setUpdateReady(true);
      }
      location.reload();
    };
    async function check(awayLong: boolean) {
      lastCheck.current = Date.now();
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) return;
        const { version } = await response.json();
        if (typeof version !== 'string' || !version || version === appVersion) return;
        latest.current = version;
        if (awayLong && document.visibilityState === 'visible') reload();
        else setUpdateReady(true);
      } catch {
        /* Offline or blocked: try again at the next check. */
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenSince.current = Date.now();
        return;
      }
      const awayLong = hiddenSince.current > 0 && Date.now() - hiddenSince.current >= HOUR;
      hiddenSince.current = 0;
      if (awayLong || Date.now() - lastCheck.current >= 10 * 60000) void check(awayLong);
    };
    // A page restored from the browser's back/forward cache runs its old code without loading.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void check(Date.now() - lastCheck.current >= HOUR);
    };
    void check(false);
    const timer = setInterval(() => void check(false), HOUR);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);
  return { updateReady, reload: () => location.reload() };
}
