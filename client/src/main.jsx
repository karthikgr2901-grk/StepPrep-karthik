import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/glass.css';
import './styles/utilities.css';
import './styles/motion.css';
import App from './App';
import { initLiquidGlass } from './components/liquidGlass';
import { warmUpApi } from './api/client';

initLiquidGlass();
warmUpApi();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
