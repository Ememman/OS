import { Component, Fragment, type ErrorInfo, type ReactNode } from "react";
import { GIconRotateRight, GIconClose } from "../icons/GravityIcons";
import { isChunkLoadError, reloadWebsite } from "../../lib/chunkRecovery";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  appId?: string;
  onClose?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  resetKey: number;
  isReloading: boolean;
  copied: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  private copyTimer: number | null = null;

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      resetKey: 0,
      isReloading: false,
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error, isReloading: false };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an application error:", error, errorInfo);
  }

  componentWillUnmount() {
    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
    }
  }

  handleRetryWindow = () => {
    if (isChunkLoadError(this.state.error)) {
      this.handleRefreshWebsite();
      return;
    }
    this.setState((prev) => ({
      hasError: false,
      error: null,
      resetKey: prev.resetKey + 1,
      isReloading: false,
      copied: false,
    }));
  };

  handleRefreshWebsite = () => {
    if (this.state.isReloading) return;
    this.setState({ isReloading: true });
    void reloadWebsite(this.props.appId);
  };

  handleCopyError = () => {
    const message = this.state.error?.message;
    if (!message || !navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(message)
      .then(() => {
        this.setState({ copied: true });
        if (this.copyTimer !== null) window.clearTimeout(this.copyTimer);
        this.copyTimer = window.setTimeout(() => {
          this.setState({ copied: false });
        }, 2000);
      })
      .catch(() => {});
  };

  render() {
    if (this.state.hasError) {
      const chunkError = isChunkLoadError(this.state.error);
      const appName = this.props.fallbackTitle || "This application";

      return (
        <div className="flex-1 h-full w-full flex flex-col items-center justify-center p-6 text-center bg-[#0d0e15]/95 text-white select-none">
          <div className="max-w-md w-full p-6 rounded-2xl bg-white/[0.04] border border-white/10 backdrop-blur-xl shadow-2xl flex flex-col items-center gap-4">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                chunkError
                  ? "bg-amber-500/15 border-amber-400/30 text-amber-300"
                  : "bg-rose-500/20 border-rose-500/30 text-rose-400"
              }`}
            >
              {chunkError ? (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                  <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                  <path d="M16 16h5v5" />
                </svg>
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              )}
            </div>

            <div className="space-y-1.5 text-center">
              {chunkError && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-400/25">
                  New Update Available
                </span>
              )}
              <h3 className="text-sm font-semibold text-white">
                {chunkError
                  ? `${appName} Needs a Page Refresh`
                  : this.props.fallbackTitle
                  ? `${this.props.fallbackTitle} Encountered an Error`
                  : "Application Crash Prevented"}
              </h3>
              <p className="text-xs text-white/60 font-sans leading-relaxed">
                {chunkError
                  ? `A newer version of Portfolio OS was deployed or this module failed to load. Refresh the site to fetch the latest bundle and reopen ${appName}.`
                  : "A runtime exception occurred in this window. You can retry this window or refresh the website."}
              </p>
            </div>

            {this.state.error?.message && (
              <div className="w-full rounded-lg bg-black/40 border border-white/5 overflow-hidden">
                <div className="flex items-center justify-between px-2.5 py-1 border-b border-white/5 bg-white/[0.02]">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-white/40">
                    Error Details
                  </span>
                  <button
                    type="button"
                    onClick={this.handleCopyError}
                    className="text-[10px] font-medium text-white/55 hover:text-white transition cursor-pointer"
                  >
                    {this.state.copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="p-2.5 font-mono text-[11px] text-rose-300 text-left overflow-x-auto thin-scroll break-all max-h-24 select-text">
                  {this.state.error.message}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {chunkError ? (
                <button
                  type="button"
                  disabled={this.state.isReloading}
                  onClick={this.handleRefreshWebsite}
                  className="px-3.5 py-1.5 rounded-xl bg-accent hover:brightness-110 active:scale-95 disabled:opacity-70 text-xs font-medium text-white transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-accent/25"
                >
                  <span className={this.state.isReloading ? "animate-spin inline-flex" : "inline-flex"}>
                    <GIconRotateRight size={13} />
                  </span>
                  <span>{this.state.isReloading ? "Refreshing..." : "Reload & Refresh"}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={this.state.isReloading}
                    onClick={this.handleRefreshWebsite}
                    className="px-3.5 py-1.5 rounded-xl bg-accent hover:brightness-110 active:scale-95 disabled:opacity-70 text-xs font-medium text-white transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-accent/25"
                  >
                    <span className={this.state.isReloading ? "animate-spin inline-flex" : "inline-flex"}>
                      <GIconRotateRight size={13} />
                    </span>
                    <span>{this.state.isReloading ? "Refreshing..." : "Reload & Refresh"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={this.state.isReloading}
                    onClick={this.handleRetryWindow}
                    className="px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 disabled:opacity-50 text-xs font-medium text-white/80 hover:text-white transition flex items-center gap-1.5 cursor-pointer border border-white/10"
                  >
                    <span>Retry Window</span>
                  </button>
                </>
              )}
              {this.props.onClose && (
                <button
                  type="button"
                  disabled={this.state.isReloading}
                  onClick={this.props.onClose}
                  className="px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 disabled:opacity-50 text-xs font-medium text-white/70 hover:text-white transition flex items-center gap-1.5 cursor-pointer border border-white/10"
                >
                  <GIconClose size={13} />
                  <span>Close Window</span>
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return <Fragment key={this.state.resetKey}>{this.props.children}</Fragment>;
  }
}
