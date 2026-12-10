import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err) {
    console.warn('Luma recovered UI boundary:', err?.message);
  }

  handleRecover = () => {
    this.setState({ hasError: false });
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-luma-cream text-luma-navy flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl border border-luma-border p-8 text-center space-y-4 shadow-luma-card">
            <h1 className="font-display text-2xl font-bold text-luma-navy">
              Something paused unexpectedly
            </h1>
            <p className="text-sm text-luma-navy-muted leading-relaxed">
              Your saved practice sessions are safe. Reload the studio to continue.
            </p>
            <button
              type="button"
              onClick={this.handleRecover}
              className="inline-flex items-center justify-center px-6 py-3 rounded-2xl bg-luma-green hover:bg-luma-green-hover text-white font-bold text-sm transition-colors"
            >
              Reload Luma
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
