import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Recover cleanly if a deployed build or server restart invalidates an older lazy chunk URL
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const key = 'simandja_chunk_reload_ts';
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(key) || '0');
    if (!last || now - last > 15_000) {
      window.sessionStorage.setItem(key, String(now));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(<App />);
