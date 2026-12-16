import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen marble-canvas text-[#1C1917] flex items-center justify-center p-6">
          <div className="max-w-md w-full marble-card border border-amber-200 rounded-2xl p-6 space-y-4 shadow-sm">
            <h1 className="font-display text-2xl font-semibold text-stone-900">
              Something went wrong
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              BHAVYA encountered a temporary issue while syncing data. Please reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors"
            >
              Reload BHAVYA
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
