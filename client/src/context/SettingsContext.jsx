import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';

const SettingsContext = createContext(null);
const DEFAULTS = { memoryEnabled: true, emotionIndicators: true, voiceAnalysis: false, speakResponses: false, theme: localStorage.getItem('eva-theme') || 'system' };

function applyTheme(theme) {
  localStorage.setItem('eva-theme', theme);
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULTS);

  useEffect(() => {
    api('/settings').then((d) => { setSettings(d.settings); applyTheme(d.settings.theme); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (settings.theme !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const fn = () => applyTheme('system');
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [settings.theme]);

  const update = useCallback(async (patch) => {
    setSettings((s) => ({ ...s, ...patch })); // optimistic
    if (patch.theme) applyTheme(patch.theme);
    try {
      const d = await api('/settings', { method: 'PATCH', body: patch });
      setSettings(d.settings);
    } catch (e) {
      api('/settings').then((d) => setSettings(d.settings)).catch(() => {});
      throw e;
    }
  }, []);

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
