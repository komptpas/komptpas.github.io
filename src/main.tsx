import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/playfair-display/wght.css';
import './interface/styles/jetons.css';
import './interface/styles/base.css';
import './interface/styles/ecrans.css';
import './interface/styles/cours.css';
import './interface/styles/bureau.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './interface/App';

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
