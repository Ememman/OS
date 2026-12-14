import {
  GIconChevronLeft,
  GIconTerminal,
  GIconResume,
  GIconLibrary,
  GIconUpdates,
  GIconMail,
} from "./icons/GravityIcons";

const QUICK_DESTINATIONS = [
  { app: "resume", label: "Resume", icon: GIconResume },
  { app: "library", label: "Library", icon: GIconLibrary },
  { app: "updates", label: "Updates", icon: GIconUpdates },
  { app: "contact", label: "Contact", icon: GIconMail },
];

export default function NotFoundPage({
  pathname,
  onGoHome,
}: {
  pathname: string;
  onGoHome: () => void;
}) {
  const navigateToApp = (appId: string) => {
    window.location.href = `/?app=${encodeURIComponent(appId)}`;
  };

  return (
    <div className="min-h-screen w-full bg-[#060911] text-white flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background:
            "radial-gradient(ellipse at 50% 20%, rgba(var(--accent, 59 130 246), 0.24), transparent 58%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-white/15 bg-[#0c111e]/95 backdrop-blur-2xl shadow-[0_28px_80px_rgba(0,0,0,0.75)] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-white/[0.03]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/85" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/85" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/85" />
          </div>
          <span className="text-[11px] font-mono text-white/50">
            Portfolio OS — Route Resolver
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-400/25">
            404
          </span>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[11px] font-mono text-white/65">
              <GIconTerminal size={12} className="text-accent" />
              <span>ERR_ROUTE_NOT_FOUND</span>
            </div>

            <h1 className="font-display text-6xl sm:text-7xl font-black tracking-tight text-white">
              404
            </h1>
            <h2 className="text-lg sm:text-xl font-semibold text-white/95">
              This route does not exist
            </h2>
            <p className="text-xs sm:text-sm text-white/55 max-w-md mx-auto leading-relaxed">
              Portfolio OS could not resolve the URL path you requested. Check the address or launch an app directly below.
            </p>
          </div>

          <div className="rounded-xl bg-black/45 border border-white/10 p-3.5 font-mono text-[11px] sm:text-xs text-left space-y-1.5 overflow-x-auto">
            <div className="flex items-center gap-2 text-white/45">
              <span className="text-accent">$</span>
              <span>resolve-route</span>
              <span className="text-rose-300 break-all">{pathname}</span>
            </div>
            <div className="text-rose-300/90">
              HTTP 404 Not Found — no desktop view is mounted at &quot;{pathname}&quot;.
            </div>
            <div className="text-white/45">
              Tip: Apps open from root via query links (e.g.{" "}
              <span className="text-white/75">/?app=library</span>).
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-white/40 text-center">
              Quick Launch
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUICK_DESTINATIONS.map(({ app, label, icon: Icon }) => (
                <button
                  key={app}
                  type="button"
                  onClick={() => navigateToApp(app)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 hover:border-accent/40 text-xs text-white/85 hover:text-white transition cursor-pointer"
                >
                  <Icon size={14} className="text-accent shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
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
    </div>
  );
}
