import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Moon, Sun } from '@phosphor-icons/react';
import { Button, GlassSurface, OfflineBanner } from '../components';
import { useTheme } from '../hooks/useTheme';
import './PublicLayout.css';

export function PublicLayout() {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="sp-public-shell">
      <a href="#main-content" className="sr-only">
        Skip to main content
      </a>
      <OfflineBanner />
      <div className="sp-public-header-wrap">
        <GlassSurface as="header" level="clear" refract className="sp-public-header">
          <div className="sp-public-header__inner">
            <Link to="/" className="sp-brand">
              StepPrep
            </Link>
            <nav className="sp-public-nav" aria-label="Primary navigation">
              <NavLink to="/overview">Project Overview</NavLink>
              <NavLink to="/help">Help</NavLink>
              <NavLink to="/login">Log in</NavLink>
              <Link to="/register" className="sp-btn sp-btn--primary sp-btn--sm">
                Create account
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleTheme}
                aria-label="Toggle colour theme"
              >
                {theme === 'dark' ? (
                  <Sun size={16} weight="regular" aria-hidden="true" />
                ) : (
                  <Moon size={16} weight="regular" aria-hidden="true" />
                )}
              </Button>
            </nav>
          </div>
        </GlassSurface>
      </div>

      <main id="main-content" className="sp-public-main">
        <motion.div
          key={location.pathname}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <Outlet />
        </motion.div>
      </main>

      <div className="sp-public-footer-wrap">
        <GlassSurface as="footer" level="base" className="sp-public-footer">
          <div className="sp-public-footer__inner">
            <span>StepPrep. Prerequisite-based exam planning and study tracking.</span>
            <div className="sp-public-footer__links">
              <Link to="/overview">Project Overview</Link>
              <Link to="/help">Help</Link>
              <Link to="/terms">Terms of Service</Link>
              <Link to="/privacy">Privacy Policy</Link>
            </div>
          </div>
        </GlassSurface>
      </div>
    </div>
  );
}
