import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthProvider';
import { useAuth } from '../features/auth/useAuth';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RoleGuard } from '../features/auth/RoleGuard';
import { ToastContainer } from '../components/ui/Toast';
import { SkeletonRows } from '../components/ui/Skeleton';
import { AdminLayout } from './layouts/AdminLayout';
import { TeacherLayout } from './layouts/TeacherLayout';
import { StudentLayout } from './layouts/StudentLayout';
import { DeactivatedPage, ForbiddenPage, NotFoundPage } from './pages/index';

const AdminDashboard = lazy(() =>
  import('../features/dashboards/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const ClassesSessionsPage = lazy(() =>
  import('../features/setup/ClassesSessionsPage').then((m) => ({
    default: m.ClassesSessionsPage,
  })),
);
const SettingsPage = lazy(() =>
  import('../features/setup/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const TeachersPage = lazy(() =>
  import('../features/people/TeachersPage').then((m) => ({ default: m.TeachersPage })),
);
const StudentsPage = lazy(() =>
  import('../features/people/StudentsPage').then((m) => ({ default: m.StudentsPage })),
);
const StudentDetailPage = lazy(() =>
  import('../features/people/StudentDetailPage').then((m) => ({ default: m.StudentDetailPage })),
);
const AdminAttendancePage = lazy(() =>
  import('../features/attendance/AdminAttendancePage').then((m) => ({
    default: m.AdminAttendancePage,
  })),
);
const AdminFeesPage = lazy(() =>
  import('../features/fees/AdminFeesPage').then((m) => ({ default: m.AdminFeesPage })),
);
const AdminExamsPage = lazy(() =>
  import('../features/exams/AdminExamsPage').then((m) => ({ default: m.AdminExamsPage })),
);
const AdminNoticesPage = lazy(() =>
  import('../features/notices/AdminNoticesPage').then((m) => ({ default: m.AdminNoticesPage })),
);
const ReportsPage = lazy(() =>
  import('../features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const AuditLogPage = lazy(() =>
  import('../features/reports/AuditLogPage').then((m) => ({ default: m.AuditLogPage })),
);
const BackupPage = lazy(() =>
  import('../features/admin/BackupPage').then((m) => ({ default: m.BackupPage })),
);
const PromotionPage = lazy(() =>
  import('../features/admin/PromotionPage').then((m) => ({ default: m.PromotionPage })),
);

const TeacherDashboard = lazy(() =>
  import('../features/dashboards/TeacherDashboard').then((m) => ({
    default: m.TeacherDashboard,
  })),
);
const TeacherAttendancePage = lazy(() =>
  import('../features/attendance/TeacherAttendancePage').then((m) => ({
    default: m.TeacherAttendancePage,
  })),
);
const TeacherMarksPage = lazy(() =>
  import('../features/exams/TeacherMarksPage').then((m) => ({ default: m.TeacherMarksPage })),
);
const TeacherNoticesPage = lazy(() =>
  import('../features/notices/NoticeBoardPage').then((m) => ({
    default: m.TeacherNoticesPage,
  })),
);

const StudentDashboard = lazy(() =>
  import('../features/dashboards/StudentDashboard').then((m) => ({
    default: m.StudentDashboard,
  })),
);
const StudentAttendancePage = lazy(() =>
  import('../features/attendance/StudentAttendancePage').then((m) => ({
    default: m.StudentAttendancePage,
  })),
);
const StudentFeesPage = lazy(() =>
  import('../features/fees/StudentFeesPage').then((m) => ({ default: m.StudentFeesPage })),
);
const StudentResultsPage = lazy(() =>
  import('../features/exams/StudentResultsPage').then((m) => ({
    default: m.StudentResultsPage,
  })),
);
const StudentNoticesPage = lazy(() =>
  import('../features/notices/NoticeBoardPage').then((m) => ({
    default: m.StudentNoticesPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <div className="mx-auto max-w-5xl p-6">
      <SkeletonRows rows={6} />
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, retry: 1 },
  },
});

/** Redirects authenticated users away from /login; loading shows nothing */
function AuthRedirect() {
  const { state } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (state.status === 'authenticated') {
      if (state.user.mustChange) {
        navigate('/change-password', { replace: true });
        return;
      }
      const dest =
        state.user.role === 'admin' || state.user.role === 'superadmin'
          ? '/admin'
          : state.user.role === 'teacher'
            ? '/teacher'
            : '/student';
      navigate(dest, { replace: true });
    }
  }, [state, navigate]);

  if (state.status === 'loading') return null;
  return <LoginPage />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/login" element={<AuthRedirect />} />
        <Route
          path="/change-password"
          element={
            <RoleGuard
              allowedRoles={['superadmin', 'admin', 'teacher', 'student']}
              allowMustChange
            >
              <ChangePasswordPage />
            </RoleGuard>
          }
        />
        <Route path="/403" element={<ForbiddenPage />} />
        <Route path="/deactivated" element={<DeactivatedPage />} />

        {/* Admin routes */}
        <Route
          path="/admin"
          element={
            <RoleGuard allowedRoles={['admin', 'superadmin']}>
              <AdminLayout />
            </RoleGuard>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="classes" element={<ClassesSessionsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="teachers" element={<TeachersPage />} />
          <Route path="students" element={<StudentsPage />} />
          <Route path="students/:id" element={<StudentDetailPage />} />
          <Route path="attendance" element={<AdminAttendancePage />} />
          <Route path="fees" element={<AdminFeesPage />} />
          <Route path="exams" element={<AdminExamsPage />} />
          <Route path="notices" element={<AdminNoticesPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="audit" element={<AuditLogPage />} />
          <Route path="backup" element={<BackupPage />} />
          <Route path="promotion" element={<PromotionPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Teacher routes */}
        <Route
          path="/teacher"
          element={
            <RoleGuard allowedRoles={['teacher']}>
              <TeacherLayout />
            </RoleGuard>
          }
        >
          <Route index element={<TeacherDashboard />} />
          <Route path="attendance" element={<TeacherAttendancePage />} />
          <Route path="marks" element={<TeacherMarksPage />} />
          <Route path="notices" element={<TeacherNoticesPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Student/Parent routes */}
        <Route
          path="/student"
          element={
            <RoleGuard allowedRoles={['student']}>
              <StudentLayout />
            </RoleGuard>
          }
        >
          <Route index element={<StudentDashboard />} />
          <Route path="attendance" element={<StudentAttendancePage />} />
          <Route path="fees" element={<StudentFeesPage />} />
          <Route path="results" element={<StudentResultsPage />} />
          <Route path="notices" element={<StudentNoticesPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Root redirect */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
          <ToastContainer />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
