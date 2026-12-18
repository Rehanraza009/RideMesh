import React from 'react';
import ReactDOM from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import './i18n';
import App from './App';
import './index.css';

// Prevent cold-start white flash by applying persisted theme before initial render
try {
  const savedTheme = localStorage.getItem('ridemesh_theme') || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);
} catch {
  // ignore storage unavailability
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
