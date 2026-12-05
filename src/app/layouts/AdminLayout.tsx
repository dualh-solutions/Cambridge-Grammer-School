import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck,
  CalendarRange,
  DatabaseBackup,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  NotebookPen,
  School,
  ScrollText,
  Settings,
  TrendingUp,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import { Avatar, BrandMark } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { UserMenu } from '../../components/ui/UserMenu';
import { useAuth, useAuthUser } from '../../features/auth/useAuth';
import { getDownloadUrl } from '../../features/people/peopleApi';
import { useSchoolSettings } from '../../features/setup/useSetupQueries';

interface NavItem {
  label: string;
  to: string;
  icon: ReactNode;
  end?: boolean;
}

const navGroups: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Overview',
    items: [
      {
        label: 'Dashboard',
        to: '/admin',
        icon: <LayoutDashboard size={18} strokeWidth={1.75} />,
        end: true,
      },
    ],
  },
  {
    title: 'People',
    items: [
      {
        label: 'Students',
        to: '/admin/students',
        icon: <GraduationCap size={18} strokeWidth={1.75} />,
      },
      {
        label: 'Teachers',
        to: '/admin/teachers',
        icon: <UsersRound size={18} strokeWidth={1.75} />,
      },
    ],
  },
  {
    title: 'Academics',
    items: [
      {
        label: 'Classes & sessions',
        to: '/admin/classes',
        icon: <School size={18} strokeWidth={1.75} />,
      },
      {
        label: 'Attendance',
        to: '/admin/attendance',
        icon: <CalendarCheck size={18} strokeWidth={1.75} />,
      },
      { label: 'Exams', to: '/admin/exams', icon: <NotebookPen size={18} strokeWidth={1.75} /> },
      {
        label: 'Promotion',
        to: '/admin/promotion',
        icon: <TrendingUp size={18} strokeWidth={1.75} />,
      },
    ],
  },
  {
    title: 'Finance',
    items: [{ label: 'Fees', to: '/admin/fees', icon: <Wallet size={18} strokeWidth={1.75} /> }],
  },
  {
    title: 'Communication',
    items: [
      { label: 'Notices', to: '/admin/notices', icon: <Megaphone size={18} strokeWidth={1.75} /> },
    ],
  },
  {
    title: 'Insights & system',
    items: [
      { label: 'Reports', to: '/admin/reports', icon: <BarChart3 size={18} strokeWidth={1.75} /> },
      { label: 'Audit log', to: '/admin/audit', icon: <ScrollText size={18} strokeWidth={1.75} /> },
      {
        label: 'Backup',
        to: '/admin/backup',
        icon: <DatabaseBackup size={18} strokeWidth={1.75} />,
      },
      { label: 'Settings', to: '/admin/settings', icon: <Settings size={18} strokeWidth={1.75} /> },
    ],
  },
];

function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        [
          'group relative flex items-center gap-3 rounded-md px-3 py-2 text-body font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400',
          isActive
            ? 'bg-white/10 text-white before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-accent-400'
            : 'text-primary-100 hover:bg-white/10 hover:text-white',
        ].join(' ')
      }
    >
      {({ isActive }) => (
        <>
          <span
            aria-hidden="true"
            className={isActive ? 'text-accent-300' : 'text-primary-300 group-hover:text-white'}
          >
            {item.icon}
          </span>
          <span className="truncate">{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

export function AdminLayout() {
  const { signOut } = useAuth();
  const user = useAuthUser();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const schoolQuery = useSchoolSettings();
  const schoolName = schoolQuery.data?.name || 'Cambridge School';
  const sessionId = schoolQuery.data?.currentSessionId;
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

  const displayName = user.displayName || user.email || 'Administrator';
  const roleLabel = user.role === 'superadmin' ? 'Super Admin' : 'Administrator';

  const sidebarInner = (onNav?: () => void) => (
    <div className="flex h-full flex-col bg-sidebar-gradient text-primary-100">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-5">
        <BrandMark logoUrl={logoUrl} name={schoolName} />
        <div className="min-w-0">
          <p className="truncate text-body font-bold text-white">{schoolName}</p>
          <p className="text-caption text-primary-300">Admin portal</p>
        </div>
      </div>

      <nav
        aria-label="Admin navigation"
        className="scroll-thin flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {navGroups.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-3 text-caption font-semibold text-primary-300/80">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <SidebarLink key={item.to} item={item} onNavigate={onNav} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="mb-2 flex items-center gap-2.5 px-2 py-1">
          <Avatar name={displayName} size={32} ringOnNavy />
          <div className="min-w-0">
            <p className="truncate text-small font-semibold text-white">{displayName}</p>
            <p className="text-caption text-primary-300">{roleLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-small font-medium text-primary-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
        >
          <LogOut size={16} aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-page">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col lg:flex print:hidden">
        {sidebarInner()}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-primary-950/50 backdrop-blur-[2px] animate-fade-in lg:hidden print:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-72 transform shadow-pop transition-transform duration-200 lg:hidden print:hidden ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="absolute right-3 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-md text-primary-200 hover:bg-white/10 hover:text-white"
        >
          <X size={18} aria-hidden="true" />
        </button>
        {sidebarInner(() => setDrawerOpen(false))}
      </div>

      {/* Main area */}
      <div className="flex min-h-screen flex-col lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-white/85 px-4 backdrop-blur sm:px-6 lg:px-8 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken hover:text-ink lg:hidden"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <BrandMark logoUrl={logoUrl} name={schoolName} />
              <span className="text-body font-bold text-ink">{schoolName}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {sessionId && (
              <Badge variant="brand">
                <CalendarRange size={13} aria-hidden="true" />
                Session {sessionId}
              </Badge>
            )}
            <UserMenu name={displayName} roleLabel={roleLabel} onSignOut={handleSignOut} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
