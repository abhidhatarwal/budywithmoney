import { useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { usePageAccess } from '@/contexts/PageAccessContext';

const NAV_PAGES = [
  { key: 'budget', path: '/budget' },
  { key: 'transactions', path: '/transactions' },
  { key: 'savings', path: '/savings' },
  { key: 'incoming', path: '/incoming' },
  { key: 'outgoing', path: '/outgoing' },
] as const;

export function useSwipeNavigation() {
  const navigate = useNavigate();
  const location = useLocation();
  const { settings, showDashboardTab } = usePageAccess();
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const EDGE_THRESHOLD = 40; // px from edge
  const SWIPE_MIN = 80;

  useEffect(() => {
    const availablePages = [
      ...(showDashboardTab ? [{ key: 'dashboard' as const, path: '/' }] : []),
      ...NAV_PAGES.filter(({ key }) => settings[key]),
    ];
    const currentIdx = availablePages.findIndex(({ path }) => path === location.pathname);
    if (currentIdx === -1) return;

    const handleTouchStart = (e: TouchEvent) => {
      const x = e.touches[0].clientX;
      const y = e.touches[0].clientY;
      const w = window.innerWidth;
      if (x < EDGE_THRESHOLD || x > w - EDGE_THRESHOLD) {
        touchStart.current = { x, y };
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!touchStart.current) return;
      const dx = e.changedTouches[0].clientX - touchStart.current.x;
      const dy = Math.abs(e.changedTouches[0].clientY - touchStart.current.y);
      touchStart.current = null;

      if (Math.abs(dx) < SWIPE_MIN || dy > Math.abs(dx)) return;

      if (dx > 0 && currentIdx > 0) {
        navigate(availablePages[currentIdx - 1].path);
      } else if (dx < 0 && currentIdx < availablePages.length - 1) {
        navigate(availablePages[currentIdx + 1].path);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [location.pathname, navigate, showDashboardTab, settings.budget, settings.transactions, settings.savings, settings.incoming, settings.outgoing]);
}
