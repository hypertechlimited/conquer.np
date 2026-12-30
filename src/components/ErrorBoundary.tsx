import React from 'react';
import { Mountain, RotateCcw, Trash2 } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected display error.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Ballot of the Peaks UI error:', error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleClearAndReload = () => {
    try {
      localStorage.removeItem('ballot_peaks_completed_missions');
      localStorage.removeItem('ballot_peaks_trophies_v1');
      localStorage.removeItem('ballot_peaks_flag_design');
      localStorage.removeItem('ballot_peaks_mp_server_url');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#111820] p-6 text-[#f5f2eb]">
        <div className="w-full max-w-md rounded-xl border border-[#f5f2eb]/16 bg-[#18222e] p-6 shadow-2xl">
          <div className="flex items-center gap-3 text-[#f4c84d]">
            <Mountain className="h-6 w-6 shrink-0" />
            <h1 className="font-display text-xl font-bold text-[#f5f2eb]">
              Display Interrupted
            </h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#f5f2eb]/78">
            The 3D diorama encountered an unexpected error in this browser session. Reloading usually restores the match cleanly.
          </p>
          {this.state.errorMessage && (
            <p className="mt-3 rounded-md bg-[#111820] px-3 py-2 font-mono text-xs text-[#f5f2eb]/65 break-words">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              onClick={this.handleReload}
              className="flex items-center gap-2 rounded-md bg-[#d14b34] px-4 py-2.5 text-sm font-semibold text-[#f5f2eb] hover:bg-[#b83f2a] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reload Game</span>
            </button>
            <button
              onClick={this.handleClearAndReload}
              className="flex items-center gap-2 rounded-md border border-[#f5f2eb]/18 bg-[#f5f2eb]/6 px-4 py-2.5 text-sm font-medium text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/12 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear Saved Data</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

interface WebGlFallbackProps {
  reason?: string;
  onRetry: () => void;
}

export const WebGlFallback: React.FC<WebGlFallbackProps> = ({ reason, onRetry }) => {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#111820] p-6 text-[#f5f2eb]">
      <div className="w-full max-w-lg rounded-xl border border-[#f5f2eb]/16 bg-[#18222e] p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <Mountain className="h-7 w-7 text-[#f4c84d] shrink-0" />
          <div>
            <h2 className="font-display text-2xl font-bold text-[#f5f2eb]">
              3D Graphics Unavailable
            </h2>
            <p className="text-xs text-[#f5f2eb]/60">
              Ballot of the Peaks requires WebGL rendering
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[#f5f2eb]/80">
          {reason ||
            'Your browser or device blocked WebGL graphics acceleration. Enable hardware acceleration in browser settings or try opening this page in a modern desktop or mobile browser.'}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            onClick={onRetry}
            className="flex items-center gap-2 rounded-md bg-[#d14b34] px-4 py-2.5 text-sm font-semibold text-[#f5f2eb] hover:bg-[#b83f2a] whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Retry 3D View</span>
          </button>
        </div>
      </div>
    </div>
  );
};
