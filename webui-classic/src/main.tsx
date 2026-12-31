import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initAppIcon } from './store/appIcon';
import { initBrowserSync } from './store/browserSync';
import { begin } from './store/session';
import { initTheme } from './store/theme';
import './styles.css';

initTheme();
initAppIcon();
initBrowserSync();

void begin();
createRoot(document.getElementById('root')!).render(<App />);
