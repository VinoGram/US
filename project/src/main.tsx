import { StrictMode, Component, type ReactNode, type ErrorInfo } from 'react';
import { createRoot } from 'react-dom/client';
import { ChakraProvider, extendTheme } from '@chakra-ui/react';
import { inject } from '@vercel/analytics';
import App from './App.tsx';
import './index.css';

inject();

const theme = extendTheme({
  config: { initialColorMode: 'dark', useSystemColorMode: false },
  styles: { global: { body: { margin: 0 } } },
});

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }
  render() {
    const { error } = this.state;
    if (error) {
      return (
        <div style={{
          minHeight: '100dvh', background: '#2d0008', display: 'flex',
          flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          padding: 24, fontFamily: 'sans-serif', color: '#f8d7da',
        }}>
          <div style={{
            background: 'rgba(155,17,30,0.25)', border: '1px solid rgba(155,17,30,0.5)',
            borderRadius: 16, padding: '32px 28px', maxWidth: 480, width: '100%', textAlign: 'center',
          }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
            <p style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600 }}>Something went wrong</p>
            <p style={{ margin: '0 0 20px', fontSize: 13, opacity: 0.7, wordBreak: 'break-word' }}>
              {(error as Error).message}
            </p>
            <button
              onClick={() => { this.setState({ error: null }); window.location.reload(); }}
              style={{
                padding: '12px 28px', background: '#9B111E', color: '#fffff0',
                border: 'none', borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer',
              }}
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ChakraProvider theme={theme} resetCSS={false}>
        <App />
      </ChakraProvider>
    </ErrorBoundary>
  </StrictMode>
);
