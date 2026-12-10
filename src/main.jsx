import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { AudioProvider } from './context/AudioContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <AccessibilityProvider>
          <AudioProvider>
            <App />
          </AudioProvider>
        </AccessibilityProvider>
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
