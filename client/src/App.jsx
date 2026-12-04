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
import { Spinner } from './components/ui.jsx';

function Gate() {
  const { user, bootError } = useAuth();
  if (user === undefined) return <div className="flex h-dvh items-center justify-center"><Spinner /></div>;
  if (!user) {
    return (
      <>
        {bootError && <p className="fixed inset-x-0 top-0 bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">{bootError}</p>}
        <AuthPage />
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
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ChatsProvider>
    </SettingsProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
