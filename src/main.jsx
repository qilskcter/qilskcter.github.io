import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { preloadGlassEngine } from '@moerat/liquid-glass/react';
import App from './App.jsx';
import './styles.css';

preloadGlassEngine();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
