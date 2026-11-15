import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import BookDetailPage from './pages/BookDetailPage.jsx';
import MyShelfPage from './pages/MyShelfPage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';
import ManageBooksPage from './pages/ManageBooksPage.jsx';
import LoansDeskPage from './pages/LoansDeskPage.jsx';
import MembersPage from './pages/MembersPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import RoomsPage from './pages/RoomsPage.jsx';
import BranchesPage from './pages/BranchesPage.jsx';
import PrintPage from './pages/PrintPage.jsx';
import { Spinner } from './components/ui.jsx';

// Heavy reader pages (pdf.js ≈ 1.3MB, epub.js) are code-split so the first
// load of the catalog/shelf stays fast on phones.
const ReaderPage = lazy(() => import('./pages/ReaderPage.jsx'));
const EpubReaderPage = lazy(() => import('./pages/EpubReaderPage.jsx'));
const AudioPlayerPage = lazy(() => import('./pages/AudioPlayerPage.jsx'));

function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return children;
}

function RequireStaff({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'librarian' && user.role !== 'admin') {
    return (
      <div className="py-20 text-center">
        <div className="text-4xl">🔒</div>
        <p className="mt-3 font-semibold text-slate-600">เฉพาะเจ้าหน้าที่ห้องสมุดเท่านั้น</p>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<CatalogPage />} />
        <Route path="/books/:id" element={<BookDetailPage />} />
        <Route path="/shelf" element={<MyShelfPage />} />
        <Route path="/read/pdf/:fileId" element={<ReaderPage />} />
        <Route path="/read/epub/:fileId" element={<EpubReaderPage />} />
        <Route path="/listen/:fileId" element={<AudioPlayerPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/rooms" element={<RoomsPage />} />

        <Route element={<RequireStaff><Outlet /></RequireStaff>}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/manage" element={<ManageBooksPage />} />
          <Route path="/desk" element={<LoansDeskPage />} />
          <Route path="/members" element={<MembersPage />} />
          <Route path="/branches" element={<BranchesPage />} />
          <Route path="/print/:what" element={<PrintPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
