import React, { Component, ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught app error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px', fontFamily: 'sans-serif', background: '#0f172a', color: '#f8fafc', minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ maxWidth: '600px', background: '#1e293b', padding: '24px', borderRadius: '16px', border: '1px solid #334155', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.5)' }}>
            <h2 style={{ fontSize: '20px', fontWeight: 'bold', color: '#38bdf8', marginBottom: '12px' }}>
              System Startup Error / පද්ධති දෝෂයක් හමු විය
            </h2>
            <p style={{ fontSize: '14px', color: '#cbd5e1', marginBottom: '16px' }}>
              MATARA DS e-GOV MANAGER පද්ධතිය ආරම්භ කිරීමේදී දෝෂයක් ඇති විය. කරුණාකර පහත දෝෂ පණිවිඩය පරීක්ෂා කරන්න:
            </p>
            <pre style={{ background: '#090d16', padding: '12px', borderRadius: '8px', fontSize: '12px', color: '#fca5a5', overflowX: 'auto', marginBottom: '20px' }}>
              {this.state.error?.message || String(this.state.error)}
            </pre>
            <button
              onClick={() => window.location.reload()}
              style={{ background: '#0284c7', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', fontSize: '14px', fontWeight: '600', cursor: 'pointer' }}
            >
              Reload Page / නැවත උත්සාහ කරන්න
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Clear stale vite-plugin-pwa dev service workers that can hijack navigation in preview iframes.
if (import.meta.env.DEV && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        registrations.forEach((registration) => {
          const urls = [
            registration.active?.scriptURL,
            registration.waiting?.scriptURL,
            registration.installing?.scriptURL,
          ];
          if (urls.some((url) => url && url.includes('dev-sw.js'))) {
            registration.unregister().catch(() => {});
          }
        });
      })
      .catch(() => {});

    if ('caches' in window) {
      window.caches
        .keys()
        .then((keys) => {
          keys
            .filter((key) => key.startsWith('workbox-precache'))
            .forEach((key) => {
              window.caches.delete(key).catch(() => {});
            });
        })
        .catch(() => {});
    }
  } catch {
    // Ignore browser restrictions in sandboxed iframes.
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
