import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { SettingsProvider } from './context/SettingsContext.jsx';
import { ChatsProvider } from './context/ChatsContext.jsx';
import { ToastProvider } from './components/Toast.jsx';
import Layout from './components/Layout.jsx';
import AuthPage from './pages/AuthPage.jsx';
import ChatPage from './pages/ChatPage.jsx';
import MemoryPage from './pages/MemoryPage.jsx';
import GrowthPage from './pages/GrowthPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import CalmPage from './pages/CalmPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import { lazy, Suspense } from 'react';

const DemoChatPage = lazy(() => import('./pages/DemoChatPage.jsx'));
import { Spinner } from './components/ui.jsx';
import { STATIC_SITE } from './lib/site.js';

function Gate() {
  const { user, bootError } = useAuth();
  if (user === undefined) return <div className="flex h-dvh items-center justify-center"><Spinner /></div>;
  if (STATIC_SITE) {
    return (
      <Routes>
        <Route index element={<LandingPage />} />
        <Route path="chat" element={<Suspense fallback={<div className="flex h-dvh items-center justify-center"><Spinner /></div>}><DemoChatPage /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }
  if (!user) {
    return (
      <>
        {bootError && <p className="fixed inset-x-0 top-0 z-[60] bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">{bootError}</p>}
        <Routes>
          <Route index element={<LandingPage />} />
          <Route path="login" element={<AuthPage mode="login" />} />
          <Route path="signup" element={<AuthPage mode="register" key="signup" />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </>
    );
  }
  return (
    // Keyed by user so all per-user state resets on account switch.
    <SettingsProvider key={user.id}>
      <ChatsProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<ChatPage />} />
            <Route path="c/:chatId" element={<ChatPage />} />
            <Route path="memory" element={<MemoryPage />} />
            <Route path="growth" element={<GrowthPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="calm" element={<CalmPage />} />
            <Route path="login" element={<Navigate to="/" replace />} />
            <Route path="signup" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ChatsProvider>
    </SettingsProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
