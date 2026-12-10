import React, { Suspense, createContext, useContext } from 'react';
import { Button } from './Button';

const LazyRetryContext = createContext(0);

/**
 * Wraps React.lazy with context-driven retry recovery: while a chunk rejection bubbles to
 * LazyErrorBoundary, cached Target stays stable so React does not loop. When the user clicks
 * "Try Again", retryNonce increments and creates a fresh lazy import attempt.
 */
export function lazyComponent(loader, exportName) {
  let cachedNonce = -1;
  let CachedTarget = null;

  const getTarget = (nonce) => {
    if (!CachedTarget || cachedNonce !== nonce) {
      cachedNonce = nonce;
      CachedTarget = React.lazy(() =>
        loader().then((mod) => ({
          default: exportName ? mod[exportName] : mod.default
        }))
      );
    }
    return CachedTarget;
  };

  return function LazyLoadedComponent(props) {
    const retryNonce = useContext(LazyRetryContext);
    const Target = getTarget(retryNonce);
    return React.createElement(Target, props);
  };
}

/**
 * Calm, warm Luma loading card shown while a lazy-loaded view or activity chunk downloads.
 */
export function LoadingFallback({
  title = 'Preparing your space...',
  message = 'This takes just a moment.',
  compact = false
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        compact ? 'min-h-[240px] py-8' : 'min-h-[360px] py-12'
      } max-w-2xl mx-auto px-4 flex items-center justify-center`}
    >
      <div className="w-full bg-white rounded-3xl border border-luma-border shadow-luma-card p-7 text-center space-y-3">
        <div
          aria-hidden="true"
          className="w-9 h-9 border-4 border-luma-green border-t-transparent rounded-full animate-spin motion-reduce:animate-none mx-auto"
        />
        <p className="font-display text-lg font-bold text-luma-navy">{title}</p>
        <p className="text-xs sm:text-sm text-luma-navy-muted">{message}</p>
      </div>
    </div>
  );
}

/**
 * Error boundary guarding React.lazy dynamic imports so network/chunk failures
 * render a friendly retry card instead of a blank screen.
 */
export class LazyErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, retryNonce: 0 };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Handled gracefully in render with friendly retry UI
  }

  handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      retryNonce: prev.retryNonce + 1
    }));
    if (typeof this.props.onRetry === 'function') {
      this.props.onRetry();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="max-w-lg mx-auto my-10 px-4"
        >
          <div className="bg-luma-peach-soft border border-luma-peach rounded-3xl p-6 sm:p-7 text-center space-y-4 shadow-luma-sm">
            <h2 className="font-display text-lg font-bold text-luma-navy">
              {this.props.errorTitle || 'Could not load this activity right now'}
            </h2>
            <p className="text-xs sm:text-sm text-luma-navy-muted">
              {this.props.errorMessage ||
                'Your saved progress is safe. Check your connection and try loading it again.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button variant="primary" size="sm" onClick={this.handleRetry}>
                Try Again
              </Button>
              {typeof this.props.onBack === 'function' && (
                <Button variant="secondary" size="sm" onClick={this.props.onBack}>
                  {this.props.backLabel || 'Back to Home'}
                </Button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <LazyRetryContext.Provider value={this.state.retryNonce}>
        {this.props.children}
      </LazyRetryContext.Provider>
    );
  }
}

/**
 * Combines LazyErrorBoundary + React.Suspense with sensible Luma defaults.
 */
export function LazyBoundary({
  children,
  fallback,
  loadingTitle,
  loadingMessage,
  compact = false,
  errorTitle,
  errorMessage,
  onRetry,
  onBack,
  backLabel,
  boundaryKey
}) {
  return (
    <LazyErrorBoundary
      key={boundaryKey}
      errorTitle={errorTitle}
      errorMessage={errorMessage}
      onRetry={onRetry}
      onBack={onBack}
      backLabel={backLabel}
    >
      <Suspense
        fallback={
          fallback || (
            <LoadingFallback
              title={loadingTitle}
              message={loadingMessage}
              compact={compact}
            />
          )
        }
      >
        {children}
      </Suspense>
    </LazyErrorBoundary>
  );
}
