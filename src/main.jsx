import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { preparePagesIsolation } from './pages-isolation.js';

function render() {
  createRoot(document.getElementById('root')).render(<App />);
}
preparePagesIsolation().then(reloading => { if (!reloading) render(); }, render);
