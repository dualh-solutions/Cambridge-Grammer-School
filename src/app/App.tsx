import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthProvider';
import { useAuth } from '../features/auth/useAuth';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RoleGuard } from '../features/auth/RoleGuard';
import { ToastContainer } from '../components/ui/Toast';
import { AdminLayout } from './layouts/AdminLayout';
import { TeacherLayout } from './layouts/TeacherLayout';
import { StudentLayout } from './layouts/StudentLayout';
import { ClassesSessionsPage } from '../features/setup/ClassesSessionsPage';
import { SettingsPage } from '../features/setup/SettingsPage';
import { TeachersPage } from '../features/people/TeachersPage';
import { StudentsPage } from '../features/people/StudentsPage';
import { StudentDetailPage } from '../features/people/StudentDetailPage';
import { AdminAttendancePage } from '../features/attendance/AdminAttendancePage';
import { TeacherAttendancePage } from '../features/attendance/TeacherAttendancePage';
import { StudentAttendancePage } from '../features/attendance/StudentAttendancePage';
import { AdminFeesPage } from '../features/fees/AdminFeesPage';
import { StudentFeesPage } from '../features/fees/StudentFeesPage';
import { AdminExamsPage } from '../features/exams/AdminExamsPage';
import { TeacherMarksPage } from '../features/exams/TeacherMarksPage';
import { StudentResultsPage } from '../features/exams/StudentResultsPage';
import { AdminNoticesPage } from '../features/notices/AdminNoticesPage';
import { StudentNoticesPage, TeacherNoticesPage } from '../features/notices/NoticeBoardPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { AuditLogPage } from '../features/reports/AuditLogPage';
import { BackupPage } from '../features/admin/BackupPage';
import { PromotionPage } from '../features/admin/PromotionPage';
import { AdminDashboard } from '../features/dashboards/AdminDashboard';
import { TeacherDashboard } from '../features/dashboards/TeacherDashboard';
import { StudentDashboard } from '../features/dashboards/StudentDashboard';
import { DeactivatedPage, ForbiddenPage, NotFoundPage } from './pages/index';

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
    <Routes>
      <Route path="/login" element={<AuthRedirect />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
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
