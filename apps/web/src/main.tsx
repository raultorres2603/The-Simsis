import '@fontsource-variable/fredoka';
import '@fontsource-variable/nunito';
import './styles/base.css';
import './styles/hud.css';
import './styles/panels.css';
import './styles/entry.css';
import './styles/editor.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
