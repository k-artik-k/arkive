import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import ReminderBanner from './ReminderBanner';
import ToastBanner from './ToastBanner';
import VanishReviewDialog from './VanishReviewDialog';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import {
  getSavedScrollPosition,
  makeRouteKey,
  saveScrollPosition,
} from '../utils/scrollAndCache';
import './Layout.css';

export default function Layout({ children, onSearch, initialSearch = '' }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const mainRef = useRef(null);
  const routeKey = makeRouteKey(location.pathname, location.search);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 768 : false));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  useKeyboardShortcuts();

  useEffect(() => {
    function handleOnline() {
      setIsOffline(false);
    }
    function handleOffline() {
      setIsOffline(true);
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    function handleResize() {
      const nextIsMobile = window.innerWidth <= 768;
      setIsMobile(nextIsMobile);
      if (!nextIsMobile) {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return undefined;

    if (navigationType !== 'POP') {
      el.scrollTop = 0;
      return undefined;
    }

    const targetTop = getSavedScrollPosition(routeKey);
    if (targetTop <= 0) return undefined;

    let cancelled = false;
    let attempts = 0;

    function restoreScroll() {
      if (cancelled || !mainRef.current) return;
      mainRef.current.scrollTop = targetTop;
      attempts += 1;
      if (attempts < 6 && Math.abs(mainRef.current.scrollTop - targetTop) > 4) {
        window.setTimeout(() => {
          if (!cancelled) {
            window.requestAnimationFrame(restoreScroll);
          }
        }, 60);
      }
    }

    function stopOnUserScroll() {
      cancelled = true;
    }

    el.addEventListener('wheel', stopOnUserScroll, { passive: true, once: true });
    el.addEventListener('touchstart', stopOnUserScroll, { passive: true, once: true });
    const rafId = window.requestAnimationFrame(restoreScroll);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('wheel', stopOnUserScroll);
      el.removeEventListener('touchstart', stopOnUserScroll);
    };
  }, [routeKey, navigationType]);

  return (
    <div className="layout">
      <Header
        onSearch={onSearch}
        initialSearch={initialSearch}
        showMobileMenuToggle={isMobile}
        mobileMenuOpen={mobileMenuOpen}
        onMenuToggle={() => setMobileMenuOpen((prev) => !prev)}
      />
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((prev) => !prev)}
        isMobile={isMobile}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
      />
      <main
        ref={mainRef}
        className={`layout-main ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}
        onScroll={(e) => saveScrollPosition(routeKey, e.currentTarget.scrollTop)}
      >
        {isOffline && (
          <div className="layout-offline-banner" role="status" aria-live="polite">
            <span>You are currently offline. New entries or edits will need a connection to sync.</span>
          </div>
        )}
        <ReminderBanner />
        {children}
      </main>
      <VanishReviewDialog />
      <ToastBanner />
    </div>
  );
}
