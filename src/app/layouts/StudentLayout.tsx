import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Award, CalendarCheck, Home, Megaphone, Wallet } from 'lucide-react';
import { BrandMark } from '../../components/ui/Card';
import { UserMenu } from '../../components/ui/UserMenu';
import { useAuth, useAuthUser } from '../../features/auth/useAuth';
import { getDownloadUrl } from '../../features/people/peopleApi';
import { useSchoolSettings } from '../../features/setup/useSetupQueries';

const studentNav = [
  { label: 'Home', to: '/student', icon: Home, end: true },
  { label: 'Attendance', to: '/student/attendance', icon: CalendarCheck },
  { label: 'Fees', to: '/student/fees', icon: Wallet },
  { label: 'Results', to: '/student/results', icon: Award },
  { label: 'Notices', to: '/student/notices', icon: Megaphone },
];

export function StudentLayout() {
  const { signOut } = useAuth();
  const user = useAuthUser();
  const navigate = useNavigate();

  const schoolQuery = useSchoolSettings();
  const schoolName = schoolQuery.data?.name || 'Cambridge School';
  const logoKey = schoolQuery.data?.logoKey;
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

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

  const displayName = user.displayName || 'Student';

  return (
    <div className="flex min-h-screen flex-col bg-surface-page">
      {/* Header */}
      <header className="sticky top-0 z-30 h-14 bg-brand-gradient text-white shadow-lift md:h-16 print:hidden">
        <div className="mx-auto flex h-full max-w-4xl items-center justify-between gap-3 px-4 md:px-6">
          <div className="flex items-center gap-3">
            <BrandMark logoUrl={logoUrl} name={schoolName} />
            <div className="min-w-0">
              <p className="truncate text-body font-bold text-white">{schoolName}</p>
              <p className="hidden text-caption text-primary-200 md:block">Student portal</p>
            </div>
          </div>

          <nav
            className="hidden items-center gap-1 md:flex"
            aria-label="Student desktop navigation"
          >
            {studentNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    [
                      'relative flex items-center gap-1.5 rounded-md px-3 py-2 text-small font-semibold transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400',
                      isActive
                        ? 'bg-white/15 text-white after:absolute after:inset-x-3 after:-bottom-[9px] after:h-0.5 after:rounded-full after:bg-accent-400'
                        : 'text-primary-100 hover:bg-white/10 hover:text-white',
                    ].join(' ')
                  }
                >
                  <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          <UserMenu
            name={displayName}
            roleLabel="Student / Parent"
            onSignOut={handleSignOut}
            onNavy
          />
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 pb-28 md:px-6 md:py-8 md:pb-10">
        <Outlet />
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Student navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
      >
        {studentNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
                  isActive ? 'text-primary' : 'text-ink-muted'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 h-0.5 w-7 rounded-b-full bg-accent-500"
                    />
                  )}
                  <span
                    className={`rounded-full px-3 py-1 ${
                      isActive ? 'bg-primary-50 text-primary' : ''
                    }`}
                  >
                    <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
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
