import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    // Also reset any scrollable main containers
    document.querySelectorAll('[data-scroll-root]').forEach(el => {
      (el as HTMLElement).scrollTop = 0;
    });
  }, [pathname]);
  return null;
};

export default ScrollToTop;
