import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout.jsx';
import Landing from './pages/Landing.jsx';
import { LoadingBlock } from './components/ui.jsx';

const Login = lazy(() => import('./pages/Auth.jsx').then(({ Login }) => ({ default: Login })));
const SetPassword = lazy(() => import('./pages/Auth.jsx').then(({ SetPassword }) => ({ default: SetPassword })));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const Overview = lazy(() => import('./pages/Overview.jsx'));
const Members = lazy(() => import('./pages/Members.jsx'));
const MemberProfile = lazy(() => import('./pages/MemberProfile.jsx'));
const Payments = lazy(() => import('./pages/Payments.jsx'));
const Receipt = lazy(() => import('./pages/Receipt.jsx'));
const Attendance = lazy(() => import('./pages/Attendance.jsx'));
const Leads = lazy(() => import('./pages/Leads.jsx'));
const Staff = lazy(() => import('./pages/Staff.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const PublicPay = lazy(() => import('./pages/PublicPay.jsx'));
const PublicCheckin = lazy(() => import('./pages/PublicCheckin.jsx'));

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-sm font-bold text-brand-600">404</p>
      <h1 className="text-2xl font-extrabold">This page does not exist</h1>
      <Link to="/" className="font-semibold text-brand-700 hover:underline">
        Go to the home page
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Navigate to="/login" replace />} />
        <Route path="/set-password" element={<SetPassword />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/pay/:slug" element={<PublicPay />} />
        <Route path="/checkin/:slug" element={<PublicCheckin />} />
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Overview />} />
          <Route path="members" element={<Members />} />
          <Route path="members/:id" element={<MemberProfile />} />
          <Route path="payments" element={<Payments />} />
          <Route path="payments/:id/receipt" element={<Receipt />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="leads" element={<Leads />} />
          <Route path="staff" element={<Staff />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
