import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  CalendarBlank,
  Cards,
  ChartBar,
  CheckSquare,
  ClockCounterClockwise,
  Exam,
  Flag,
  Gear,
  House,
  List,
  MagnifyingGlass,
  Moon,
  Notebook,
  SidebarSimple,
  Sun,
  UserCircle,
} from '@phosphor-icons/react';
import {
  Badge,
  Button,
  DropdownContent,
  DropdownItem,
  DropdownRoot,
  DropdownSeparator,
  DropdownTrigger,
  GlassSurface,
  Modal,
  OfflineBanner,
  PopoverContent,
  PopoverRoot,
  PopoverTrigger,
  Tooltip,
} from '../components';
import { CommandPalette } from '../components/ui/CommandPalette';
import { useTheme } from '../hooks/useTheme';
import { notificationsApi } from '../api/notificationsApi';
import './AppLayout.css';

const NAV_GROUPS = [
  {
    label: 'Plan',
    items: [
      { to: '/app', label: 'Dashboard', end: true, icon: House },
      { to: '/app/today', label: 'Today', icon: CheckSquare },
      { to: '/app/plan', label: 'Study Plan', icon: CalendarBlank },
      { to: '/app/exams', label: 'Exams', icon: Flag },
    ],
  },
  {
    label: 'Learn',
    items: [
      { to: '/app/notes', label: 'Notes', icon: Notebook },
      { to: '/app/revision', label: 'Revision', icon: ClockCounterClockwise },
      { to: '/app/flashcards', label: 'Flashcards', icon: Cards },
    ],
  },
  {
    label: 'Track',
    items: [
      { to: '/app/tests', label: 'Tests', icon: Exam },
      { to: '/app/analytics', label: 'Analytics', icon: ChartBar },
    ],
  },
  {
    label: 'Account',
    items: [{ to: '/app/settings', label: 'Settings', icon: Gear }],
  },
];

function resolvePageTitle(pathname) {
  if (pathname === '/app') return 'Dashboard';
  if (pathname.startsWith('/app/today')) return 'Today';
  if (pathname.startsWith('/app/plan')) return 'Study Plan';
  if (pathname.startsWith('/app/exams')) return 'Exams & Timetable';
  if (pathname.startsWith('/app/subjects')) return 'Syllabus & Prerequisites';
  if (pathname.startsWith('/app/notes')) return 'Study Notes';
  if (pathname.startsWith('/app/revision')) return 'Revision & Final Ascent';
  if (pathname.startsWith('/app/flashcards')) return 'Flashcards';
  if (pathname.startsWith('/app/tests')) return 'Tests & Past Questions';
  if (pathname.startsWith('/app/analytics')) return 'Analytics';
  if (pathname.startsWith('/app/settings')) return 'Settings';
  return 'Workspace';
}

export function AppLayout({ user, onLogout }) {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const { theme, toggleTheme } = useTheme();

  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    notificationsApi
      .list({ limit: 8 })
      .then((res) => {
        setNotifications(res.notifications || []);
        setUnreadCount(res.unreadCount || 0);
      })
      .catch(() => {});
  }, [location.pathname]);

  const handleMarkRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Non-blocking
    }
  };

  const pageTitle = resolvePageTitle(location.pathname);

  return (
    <div className="sp-app-shell">
      <a href="#main-content" className="sr-only">
        Skip to main content
      </a>
      <OfflineBanner />

      <div className="sp-app-frame">
        <GlassSurface
          as="aside"
          level="base"
          aria-label="Workspace navigation"
          className={`sp-sidebar-floating ${collapsed ? 'sp-sidebar-floating--collapsed' : ''}`}
        >
          <div className="stack-4">
            <div className="row-between" style={{ padding: '0 6px' }}>
              {!collapsed && (
                <Link to="/app" className="font-serif text-lg font-semibold text-ink-strong no-underline">
                  StepPrep
                </Link>
              )}
              <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setCollapsed((c) => !c)}
                  aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                >
                  <SidebarSimple size={18} weight="light" aria-hidden="true" />
                </Button>
              </Tooltip>
            </div>

            <nav className="stack-3">
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="stack-1">
                  {!collapsed && <div className="sp-sidebar-group-label">{group.label}</div>}
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          `sp-sidebar-link ${isActive ? 'sp-sidebar-link--active' : ''}`
                        }
                      >
                        {({ isActive }) =>
                          collapsed ? (
                            <Tooltip content={item.label}>
                              <span className="flex items-center justify-center w-full">
                                <Icon
                                  size={18}
                                  weight={isActive ? 'duotone' : 'light'}
                                  aria-hidden="true"
                                />
                              </span>
                            </Tooltip>
                          ) : (
                            <>
                              <Icon
                                size={18}
                                weight={isActive ? 'duotone' : 'light'}
                                aria-hidden="true"
                              />
                              <span>{item.label}</span>
                            </>
                          )
                        }
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>

          {!collapsed && (
            <div
              className="stack-2 text-xs text-muted"
              style={{ padding: '12px 8px 0 8px', borderTop: '1px solid var(--border)' }}
            >
              <div className="font-medium text-ink">{user?.name || 'Student'}</div>
              <div>{user?.gradeOrCourse || 'Study workspace'}</div>
              <div className="row-wrap">
                <Link to="/overview">Overview</Link>
                <Link to="/terms">Terms</Link>
                <Link to="/privacy">Privacy</Link>
              </div>
            </div>
          )}
        </GlassSurface>

        <div className="sp-app-content-col">
          <GlassSurface as="header" level="clear" refract className="sp-floating-topbar">
            <div className="row">
              <Link
                to="/app"
                className="md:hidden font-serif text-lg font-semibold text-ink-strong no-underline"
              >
                StepPrep
              </Link>
              <span className="font-serif text-lg font-semibold text-ink-strong">{pageTitle}</span>
            </div>

            <div className="row-wrap">
              <Button
                size="sm"
                onClick={() => setSearchOpen(true)}
                aria-label="Search topics, notes, and exams (Ctrl+K)"
              >
                <MagnifyingGlass size={16} weight="regular" aria-hidden="true" />
                <span>Search</span>
                <span className="mono text-xs text-muted hidden sm:inline">Ctrl+K</span>
              </Button>

              <Tooltip content={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} side="bottom">
                <Button size="sm" variant="ghost" onClick={toggleTheme} aria-label="Toggle colour theme">
                  {theme === 'dark' ? (
                    <Sun size={18} weight="regular" aria-hidden="true" />
                  ) : (
                    <Moon size={18} weight="regular" aria-hidden="true" />
                  )}
                </Button>
              </Tooltip>

              <PopoverRoot>
                <PopoverTrigger asChild>
                  <Button size="sm" variant="ghost" aria-label="Notifications">
                    <Bell size={18} weight="regular" aria-hidden="true" />
                    {unreadCount > 0 && <Badge tone="warning">{unreadCount}</Badge>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent>
                  <div className="stack-3">
                    <div className="row-between">
                      <strong className="text-sm">Notifications</strong>
                      <Link to="/app/settings" className="text-xs">
                        Preferences
                      </Link>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
                        No reminders right now.
                      </p>
                    ) : (
                      <ul className="divider-list text-xs">
                        {notifications.slice(0, 5).map((n) => (
                          <li key={n._id} className="row-between">
                            <span>{n.message}</span>
                            {!n.readAt && (
                              <Button size="sm" variant="ghost" onClick={() => handleMarkRead(n._id)}>
                                Read
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </PopoverContent>
              </PopoverRoot>

              <DropdownRoot>
                <DropdownTrigger asChild>
                  <Button size="sm" variant="ghost" aria-label="User menu">
                    <UserCircle size={18} weight="regular" aria-hidden="true" />
                    <span className="hidden sm:inline">{user?.name || 'Menu'}</span>
                  </Button>
                </DropdownTrigger>
                <DropdownContent>
                  <DropdownItem asChild>
                    <Link to="/overview" className="no-underline text-ink-strong block w-full">
                      Project Overview
                    </Link>
                  </DropdownItem>
                  <DropdownItem asChild>
                    <Link to="/help" className="no-underline text-ink-strong block w-full">
                      Help
                    </Link>
                  </DropdownItem>
                  <DropdownItem asChild>
                    <Link to="/terms" className="no-underline text-ink-strong block w-full">
                      Terms of Service
                    </Link>
                  </DropdownItem>
                  <DropdownItem asChild>
                    <Link to="/privacy" className="no-underline text-ink-strong block w-full">
                      Privacy Policy
                    </Link>
                  </DropdownItem>
                  {onLogout && (
                    <>
                      <DropdownSeparator />
                      <DropdownItem onSelect={onLogout}>Log out</DropdownItem>
                    </>
                  )}
                </DropdownContent>
              </DropdownRoot>
            </div>
          </GlassSurface>

          <main id="main-content" className="sp-app-main">
            <div className="sp-workspace-container">
              <motion.div
                key={location.pathname}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
              >
                <Outlet />
              </motion.div>
            </div>
          </main>
        </div>
      </div>

      {/* Mobile floating glass bottom tab bar */}
      <GlassSurface as="nav" level="clear" aria-label="Mobile navigation" className="sp-bottom-nav">
        <NavLink
          to="/app"
          end
          className={({ isActive }) => `sp-bottom-nav__item ${isActive ? 'sp-bottom-nav__item--active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <House size={18} weight={isActive ? 'duotone' : 'light'} aria-hidden="true" />
              <span>Dashboard</span>
            </>
          )}
        </NavLink>
        <NavLink
          to="/app/today"
          className={({ isActive }) => `sp-bottom-nav__item ${isActive ? 'sp-bottom-nav__item--active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <CheckSquare size={18} weight={isActive ? 'duotone' : 'light'} aria-hidden="true" />
              <span>Today</span>
            </>
          )}
        </NavLink>
        <NavLink
          to="/app/plan"
          className={({ isActive }) => `sp-bottom-nav__item ${isActive ? 'sp-bottom-nav__item--active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <CalendarBlank size={18} weight={isActive ? 'duotone' : 'light'} aria-hidden="true" />
              <span>Plan</span>
            </>
          )}
        </NavLink>
        <NavLink
          to="/app/notes"
          className={({ isActive }) => `sp-bottom-nav__item ${isActive ? 'sp-bottom-nav__item--active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <Notebook size={18} weight={isActive ? 'duotone' : 'light'} aria-hidden="true" />
              <span>Notes</span>
            </>
          )}
        </NavLink>
        <button
          type="button"
          className="sp-bottom-nav__item"
          onClick={() => setMoreOpen(true)}
          aria-label="Open more navigation items"
        >
          <List size={18} weight="light" aria-hidden="true" />
          <span>More</span>
        </button>
      </GlassSurface>

      {/* Mobile "More" Radix Dialog Sheet */}
      <Modal isOpen={moreOpen} onClose={() => setMoreOpen(false)} title="All workspace views" refract={false}>
        <div className="stack-3">
          <div className="grid-2">
            <Link to="/app/exams" onClick={() => setMoreOpen(false)} className="sp-btn">
              Exams
            </Link>
            <Link to="/app/revision" onClick={() => setMoreOpen(false)} className="sp-btn">
              Revision
            </Link>
            <Link to="/app/flashcards" onClick={() => setMoreOpen(false)} className="sp-btn">
              Flashcards
            </Link>
            <Link to="/app/tests" onClick={() => setMoreOpen(false)} className="sp-btn">
              Tests
            </Link>
            <Link to="/app/analytics" onClick={() => setMoreOpen(false)} className="sp-btn">
              Analytics
            </Link>
            <Link to="/app/settings" onClick={() => setMoreOpen(false)} className="sp-btn">
              Settings
            </Link>
          </div>
          <hr style={{ margin: '8px 0' }} />
          <div className="row-wrap">
            <Link to="/overview" onClick={() => setMoreOpen(false)}>Project Overview</Link>
            <Link to="/help" onClick={() => setMoreOpen(false)}>Help</Link>
            <Link to="/terms" onClick={() => setMoreOpen(false)}>Terms</Link>
            <Link to="/privacy" onClick={() => setMoreOpen(false)}>Privacy</Link>
          </div>
          {onLogout && (
            <Button variant="danger" onClick={() => { setMoreOpen(false); onLogout(); }}>
              Log out
            </Button>
          )}
        </div>
      </Modal>

      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
