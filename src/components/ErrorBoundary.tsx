import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  override componentDidCatch(error: Error): void {
    // Keep failure diagnostics quiet unless inspected in devtools
    if (typeof console !== 'undefined' && console.error) {
      console.error('MedPlus Sachu ErrorBoundary caught:', error);
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[320px] flex items-center justify-center p-6 bg-slate-50 text-slate-900">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-3 shadow-sm">
            <p className="text-xs font-mono text-rose-700">Workspace Recovery</p>
            <h2 className="text-lg font-bold text-slate-900">
              {this.props.fallbackTitle ?? 'Something interrupted this view'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{this.state.errorMessage}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                onClick={this.handleReset}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
              >
                Retry View
              </button>
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg"
              >
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
