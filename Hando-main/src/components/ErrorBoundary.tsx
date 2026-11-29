import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; onReset?: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let msg = 'Could not sync your counter right now. Please try again.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error && !/permission|token|auth/i.test(parsed.error)) {
        msg = 'Temporary sync issue occurred. Please retry.';
      } else if (parsed.error) {
        msg = 'Please sign in again with Google to continue syncing your counter.';
      }
    } catch {
      if (error.message && error.message.length < 120 && !/[/{}]/.test(error.message)) {
        msg = error.message;
      }
    }
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Hando ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 py-8 text-center">
          <div className="w-16 h-16 rounded-full bg-[#d71921]/15 text-[#ff5a52] flex items-center justify-center">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="font-doto font-black text-2xl">SYNC ISSUE</div>
          <p className="text-sm opacity-80 leading-relaxed max-w-[300px] break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => {
              this.props.onReset?.();
              this.setState({ hasError: false, message: '' });
            }}
            className="h-12 px-6 rounded-full bg-[#d71921] text-white font-bold text-sm flex items-center gap-2 cursor-pointer border-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
