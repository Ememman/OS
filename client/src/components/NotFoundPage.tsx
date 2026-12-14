import { GIconChevronLeft, GIconTerminal } from "./icons/GravityIcons";

export default function NotFoundPage({
  pathname,
  onGoHome,
}: {
  pathname: string;
  onGoHome: () => void;
}) {
  return (
    <div className="min-h-screen w-full bg-[#06080f] text-white flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(ellipse at 50% 25%, rgba(var(--accent, 59 130 246), 0.22), transparent 60%)",
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/15 bg-[#0c111e]/95 backdrop-blur-xl shadow-2xl p-6 sm:p-8 text-center space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-400/25 text-rose-300 text-[11px] font-mono">
          <GIconTerminal size={12} />
          <span>HTTP 404 · ROUTE NOT FOUND</span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight text-white">
            404
          </h1>
          <h2 className="text-base sm:text-lg font-semibold text-white/90">
            Page Not Found
          </h2>
          <p className="text-xs sm:text-sm text-white/55 leading-relaxed">
            The route{" "}
            <code className="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-white/85 break-all">
              {pathname}
            </code>{" "}
            does not exist in Portfolio OS.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onGoHome}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-accent hover:brightness-110 text-white text-xs sm:text-sm font-semibold transition cursor-pointer shadow-lg shadow-accent/25"
          >
            Return to Portfolio OS
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                window.history.back();
              } else {
                onGoHome();
              }
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-white/80 hover:text-white text-xs sm:text-sm font-medium transition cursor-pointer"
          >
            <GIconChevronLeft size={14} />
            <span>Go Back</span>
          </button>
        </div>
      </div>
    </div>
  );
}
