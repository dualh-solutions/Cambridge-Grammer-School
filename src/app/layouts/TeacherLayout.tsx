import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  Home,
  KeyRound,
  LogOut,
  Megaphone,
  Menu,
  NotebookPen,
  X,
} from 'lucide-react';
import { Avatar, BrandMark } from '../../components/ui/Card';
import { UserMenu } from '../../components/ui/UserMenu';
import { useAuth, useAuthUser } from '../../features/auth/useAuth';
import { getDownloadUrl } from '../../features/people/peopleApi';
import { useSchoolSettings } from '../../features/setup/useSetupQueries';

const teacherNav = [
  { label: 'Dashboard', to: '/teacher', icon: Home, end: true },
  { label: 'Attendance', to: '/teacher/attendance', icon: CalendarCheck },
  { label: 'Marks', to: '/teacher/marks', icon: NotebookPen },
  { label: 'Notices', to: '/teacher/notices', icon: Megaphone },
];

export function TeacherLayout() {
  const { signOut } = useAuth();
  const user = useAuthUser();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const schoolQuery = useSchoolSettings();
  const schoolName = schoolQuery.data?.name || 'Cambridge School';
  const logoKey = schoolQuery.data?.logoKey;
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!logoKey) {
      setLogoUrl(null);
      return;
    }
    let active = true;
    getDownloadUrl(logoKey)
      .then((url) => {
        if (active) setLogoUrl(url);
      })
      .catch(() => {
        if (active) setLogoUrl(null);
      });
    return () => {
      active = false;
    };
  }, [logoKey]);

  async function handleSignOut() {
    await signOut();
    navigate('/login', { replace: true });
  }

  const displayName = user.displayName || 'Teacher';

  return (
    <div className="flex min-h-screen flex-col bg-surface-page">
      {/* Top bar */}
      <header className="sticky top-0 z-30 h-14 bg-primary-900 text-white shadow-lift md:h-16 print:hidden">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md text-primary-100 hover:bg-white/10 md:hidden"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <BrandMark logoUrl={logoUrl} name={schoolName} />
            <div className="min-w-0">
              <p className="truncate text-body font-bold text-white">{schoolName}</p>
              <p className="hidden text-caption text-primary-300 md:block">Teacher portal</p>
            </div>
          </div>

          {/* Desktop nav pills */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Teacher navigation">
            {teacherNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    [
                      'relative flex items-center gap-2 rounded-md px-3.5 py-2 text-body font-semibold transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400',
                      isActive
                        ? 'bg-white/15 text-white after:absolute after:inset-x-3 after:-bottom-[9px] after:h-0.5 after:rounded-full after:bg-accent-400'
                        : 'text-primary-100 hover:bg-white/10 hover:text-white',
                    ].join(' ')
                  }
                >
                  <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          {/* Right user menu / mobile avatar */}
          <div className="hidden md:block">
            <UserMenu name={displayName} roleLabel="Teacher" onSignOut={handleSignOut} onNavy />
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Account menu"
            className="md:hidden"
          >
            <Avatar name={displayName} size={32} ringOnNavy />
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-primary-950/50 backdrop-blur-[2px] animate-fade-in md:hidden print:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      <div
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-sidebar-gradient text-primary-100 shadow-pop transition-transform duration-200 md:hidden print:hidden ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <div className="flex items-center gap-2.5">
            <Avatar name={displayName} size={32} ringOnNavy />
            <span className="truncate text-small font-semibold text-white">{displayName}</span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
            className="rounded-md p-1.5 text-primary-200 hover:bg-white/10 hover:text-white"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {teacherNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setDrawerOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-md px-3 py-2.5 text-body font-medium ${
                    isActive ? 'bg-white/10 text-white' : 'text-primary-100 hover:bg-white/10'
                  }`
                }
              >
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              navigate('/change-password');
            }}
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-small text-primary-100 hover:bg-white/10"
          >
            <KeyRound size={16} aria-hidden="true" />
            Change password
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-small text-primary-200 hover:bg-white/10"
          >
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      {/* Main content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-28 md:px-6 md:py-8 md:pb-10">
        <Outlet />
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Teacher mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
      >
        {teacherNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 py-2 text-caption font-semibold ${
                  isActive ? 'text-primary' : 'text-ink-muted'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 h-0.5 w-8 rounded-b-full bg-accent-500"
                    />
                  )}
                  <span
                    className={`rounded-full px-4 py-1 ${
                      isActive ? 'bg-primary-50 text-primary' : ''
                    }`}
                  >
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
