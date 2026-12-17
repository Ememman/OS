import { useEffect, useRef, useState } from "react";
import { API_URL } from "../../lib/config";
import { sessionFetch } from "../../lib/session";
import { useOS } from "../../store/useOS";
import {
  GIconMail,
  GIconPaperPlane,
  GIconCheck,
  GIconCopy,
  GIconResume,
  GIconLibrary,
  GIconGithub,
  GIconClock,
  GIconMapPin,
  GIconBriefcase,
  GIconExternalLink,
} from "../icons/GravityIcons";
import {
  ConfettiBurst,
  CraftCheckbox,
  ErrorShake,
  IconSwap,
  ShimmerText,
  SuccessCheck,
  TextReveal,
  TextStateSwap,
} from "../ui/CraftMotion";

const COLLABORATION_AREAS = [
  "Web Apps & Dashboards",
  "REST & Realtime APIs",
  "UI / Frontend Engineering",
  "Audits & Bug Fixes",
];

interface AvailabilityInfo {
  available: boolean;
  status: string;
  label: string;
  responseTime: string;
  location: string;
  turnstileSiteKey?: string;
}

const SUBJECT_PRESETS = [
  "Freelance / Part-Time Project",
  "Contract / Consulting",
  "Technical Collaboration",
  "General Hello",
];

export default function Contact() {
  const { openApp, notify } = useOS();

  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(720);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w) setContainerWidth(w);
    });
    ro.observe(el);
    setContainerWidth(el.clientWidth || 720);
    return () => ro.disconnect();
  }, []);

  const isCompact = containerWidth < 460;
  const isNarrow = containerWidth < 640;
  const isWide = containerWidth >= 880;

  const [availability, setAvailability] = useState<AvailabilityInfo>({
    available: true,
    status: "open",
    label: "Open for Freelance & Part-Time Work",
    responseTime: "Usually replies within 24h",
    location: "Manila, PH (Remote Friendly)",
  });

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState(SUBJECT_PRESETS[0]);
  const [message, setMessage] = useState("");
  const [urgentInquiry, setUrgentInquiry] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [sentConfirmation, setSentConfirmation] = useState("");
  const [confettiKey, setConfettiKey] = useState(0);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const turnstileRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetId = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/availability`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === "object") {
          setAvailability((prev) => ({ ...prev, ...data }));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const siteKey = availability.turnstileSiteKey?.trim();
    if (!siteKey || !turnstileRef.current) return;

    const renderWidget = () => {
      const ts = (window as any).turnstile;
      if (!ts || !turnstileRef.current) return;
      if (turnstileWidgetId.current) {
        try {
          ts.remove(turnstileWidgetId.current);
        } catch {}
      }
      turnstileWidgetId.current = ts.render(turnstileRef.current, {
        sitekey: siteKey,
        theme: "dark",
        callback: (token: string) => setTurnstileToken(token),
        "expired-callback": () => setTurnstileToken(""),
      });
    };

    if ((window as any).turnstile) {
      renderWidget();
      return;
    }

    const existingScript = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = renderWidget;
      document.head.appendChild(script);
    } else {
      existingScript.addEventListener("load", renderWidget, { once: true });
    }
  }, [availability.turnstileSiteKey]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText("mendozajamesemmanuel@gmail.com");
      setCopiedEmail(true);
      notify("Email Copied", "mendozajamesemmanuel@gmail.com copied to clipboard.", "success", 2200);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {}
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const triggerError = (msg: string) => {
      setErrorMsg(msg);
      setErrorShakeKey((k) => k + 1);
    };

    if (name.trim().length < 2) {
      triggerError("Please enter your name (at least 2 characters).");
      return;
    }
    if (!email.includes("@")) {
      triggerError("Please enter a valid email address.");
      return;
    }
    if (message.trim().length < 5) {
      triggerError("Please write a short message (at least 5 characters).");
      return;
    }
    if (availability.turnstileSiteKey && !turnstileToken) {
      triggerError("Please complete the human verification challenge first.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await sessionFetch(`${API_URL}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: `${urgentInquiry ? "[Priority] " : ""}${subject.trim() || "General Inquiry"}`.slice(0, 120),
          message: message.trim(),
          website: honeypot,
          turnstileToken: turnstileToken || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          Array.isArray(data?.details) && data.details.length > 0
            ? data.details.join(" ")
            : data?.error || "Could not send message right now.";
        triggerError(msg);
        return;
      }
      setSentConfirmation(data?.message || "Your message has been sent!");
      setConfettiKey((k) => k + 1);
      setName("");
      setEmail("");
      setMessage("");
      setTurnstileToken("");
      notify("Inquiry Sent", "Thanks for reaching out — James will respond soon.", "success", 3200);
    } catch {
      triggerError("Network error while sending inquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderInquiryPanel = () =>
    sentConfirmation ? (
      <div className="relative overflow-hidden p-6 sm:p-8 rounded-2xl border border-accent/35 bg-accent/10 text-center space-y-3.5 h-full flex flex-col items-center justify-center">
        <ConfettiBurst triggerKey={confettiKey} count={22} spread={95} />
        <div className="w-12 h-12 rounded-full bg-accent/20 border border-accent/40 flex items-center justify-center mx-auto text-accent">
          <SuccessCheck size={24} />
        </div>
        <h2 className="text-base sm:text-lg font-semibold text-white">
          <TextReveal>Message Received!</TextReveal>
        </h2>
        <p className="text-xs sm:text-sm text-white/75 max-w-md mx-auto break-words">{sentConfirmation}</p>
        <button
          type="button"
          onClick={() => setSentConfirmation("")}
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition cursor-pointer"
        >
          Send Another Message
        </button>
      </div>
    ) : (
      <form
        onSubmit={handleSubmit}
        className={`space-y-4 rounded-2xl bg-white/[0.03] border border-white/10 ${
          isCompact ? "p-3.5" : isWide ? "p-6" : "p-4 sm:p-5"
        }`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs sm:text-sm font-semibold text-white/90 flex items-center gap-1.5">
            <GIconMail size={14} className="text-accent shrink-0" />
            <span>Send a Direct Inquiry</span>
          </span>
          <span className="text-[11px] text-white/45">{availability.responseTime}</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SUBJECT_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setSubject(preset)}
              className={`px-2.5 py-1 rounded-full text-[11px] border transition cursor-pointer ${
                subject === preset
                  ? "bg-accent/20 border-accent/45 text-white"
                  : "bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        <div className={`grid gap-3 ${isNarrow ? "grid-cols-1" : "grid-cols-2"}`}>
          <div className="space-y-1 min-w-0">
            <label className="text-[11px] text-white/60 font-medium">Your Name</label>
            <input
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-black/30 border border-white/10 text-xs sm:text-sm text-white placeholder-white/30 outline-none focus:border-accent"
            />
          </div>

          <div className="space-y-1 min-w-0">
            <label className="text-[11px] text-white/60 font-medium">Your Email</label>
            <input
              type="email"
              required
              maxLength={100}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@company.com"
              className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-black/30 border border-white/10 text-xs sm:text-sm text-white placeholder-white/30 outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="space-y-1 min-w-0">
          <label className="text-[11px] text-white/60 font-medium">Subject</label>
          <input
            type="text"
            maxLength={120}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Project scope, timeline, or question"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-black/30 border border-white/10 text-xs sm:text-sm text-white placeholder-white/30 outline-none focus:border-accent"
          />
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex items-center justify-between">
            <label className="text-[11px] text-white/60 font-medium">Message</label>
            <span className="text-[10px] text-white/35 font-mono">{message.length} / 1500</span>
          </div>
          <textarea
            required
            rows={isCompact ? 3 : isWide ? 6 : 4}
            maxLength={1500}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share details about your freelance or part-time project, timeline, or collaboration idea..."
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-black/30 border border-white/10 text-xs sm:text-sm text-white placeholder-white/30 outline-none focus:border-accent resize-none"
          />
        </div>

        <div className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden" aria-hidden="true">
          <label htmlFor="contact-website-hp">Website</label>
          <input
            id="contact-website-hp"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        {availability.turnstileSiteKey && <div ref={turnstileRef} className="pt-1 overflow-x-auto" />}

        {errorMsg && (
          <ErrorShake shakeKey={errorShakeKey}>
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 break-words">
              {errorMsg}
            </div>
          </ErrorShake>
        )}

        <div className={`flex pt-1 gap-3 ${isCompact ? "flex-col items-stretch" : "items-center justify-between"}`}>
          <CraftCheckbox
            checked={urgentInquiry}
            onChange={setUrgentInquiry}
            label="Time-sensitive / priority inquiry"
            labelClassName="text-xs text-white/70 group-hover:text-white transition-colors"
          />
          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-accent hover:brightness-110 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm transition cursor-pointer shadow-lg shadow-accent/25 ${
              isCompact ? "w-full" : ""
            }`}
          >
            <GIconPaperPlane size={14} />
            <TextStateSwap text={submitting ? "Sending..." : "Send Inquiry"} />
          </button>
        </div>
      </form>
    );

  return (
    <div
      ref={containerRef}
      className={`h-full w-full overflow-y-auto overflow-x-hidden thin-scroll bg-[#0a0d14] text-white ${
        isCompact ? "p-3" : isWide ? "p-6 lg:p-8" : "p-4 sm:p-6"
      }`}
    >
      <div className={`${isWide ? "max-w-6xl space-y-6" : "max-w-2xl space-y-4"} mx-auto min-w-0`}>
        <div
          className={`flex gap-3 pb-4 border-b border-white/10 ${
            isNarrow ? "flex-col items-start" : "flex-row items-center justify-between"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
              <GIconMail size={20} />
            </div>
            <div className="min-w-0">
              <h1 className={`font-display font-bold tracking-tight truncate ${isCompact ? "text-base" : isWide ? "text-2xl" : "text-lg sm:text-xl"}`}>
                <TextReveal>
                  <ShimmerText>Contact &amp; Hire Me</ShimmerText>
                </TextReveal>
              </h1>
              <p className="text-[11px] sm:text-xs text-white/55 break-words">
                Direct inbox to James Emmanuel Mendoza · {availability.location}
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-medium border max-w-full ${
              availability.available
                ? "bg-accent/15 text-accent border-accent/35"
                : "bg-amber-500/10 text-amber-300 border-amber-400/30"
            }`}
          >
            <span className="truncate">{availability.label}</span>
          </div>
        </div>

        {isWide ? (
          <div className="grid grid-cols-[minmax(300px,380px)_minmax(0,1fr)] gap-6 items-start">
            <div className="space-y-4 min-w-0">
              <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
                <div className="space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-accent font-semibold">
                    Availability &amp; Engagement
                  </div>
                  <h2 className="text-base font-semibold text-white">Freelance &amp; Part-Time Collaboration</h2>
                  <p className="text-xs text-white/55 leading-relaxed">
                    Currently working full-time while taking on selective freelance builds, part-time engineering support, and technical consulting.
                  </p>
                </div>

                <div className="space-y-2 pt-1 border-t border-white/10 text-xs">
                  <div className="flex items-center gap-2.5 text-white/75">
                    <GIconMapPin size={14} className="text-accent shrink-0" />
                    <span className="truncate">{availability.location}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-white/75">
                    <GIconClock size={14} className="text-accent shrink-0" />
                    <span className="truncate">{availability.responseTime}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-white/75">
                    <GIconBriefcase size={14} className="text-accent shrink-0" />
                    <span className="truncate">Evenings &amp; Weekends · Async-First</span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-white/40">Focus Areas</div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLLABORATION_AREAS.map((area) => (
                      <span
                        key={area}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-[11px] text-white/75"
                      >
                        {area}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-white/40 px-1">
                  Direct Channels &amp; Quick Links
                </div>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="w-full flex items-center justify-between gap-2.5 p-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition cursor-pointer text-left min-w-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <GIconMail size={16} className="text-accent shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">
                        <TextStateSwap text={copiedEmail ? "Copied to Clipboard" : "Email"} />
                      </div>
                      <div className="text-xs text-white/90 truncate">mendozajamesemmanuel@gmail.com</div>
                    </div>
                  </div>
                  <IconSwap iconKey={copiedEmail} className="shrink-0">
                    {copiedEmail ? (
                      <GIconCheck size={14} className="text-emerald-400" />
                    ) : (
                      <GIconCopy size={14} className="text-white/50" />
                    )}
                  </IconSwap>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => openApp("resume")}
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition cursor-pointer text-left min-w-0"
                  >
                    <GIconResume size={16} className="text-sky-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Credentials</div>
                      <div className="text-xs text-white/90 truncate">Full Resume</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openApp("library")}
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition cursor-pointer text-left min-w-0"
                  >
                    <GIconLibrary size={16} className="text-teal-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Portfolio</div>
                      <div className="text-xs text-white/90 truncate">Projects</div>
                    </div>
                  </button>
                </div>

                <a
                  href="https://github.com/Ememman"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-between gap-2.5 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition text-left min-w-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <GIconGithub size={16} className="text-white/80 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">GitHub</div>
                      <div className="text-xs text-white/90 truncate">github.com/Ememman</div>
                    </div>
                  </div>
                  <GIconExternalLink size={13} className="text-white/45 shrink-0" />
                </a>
              </div>
            </div>

            <div className="min-w-0">{renderInquiryPanel()}</div>
          </div>
        ) : (
          <>
            <div
              className={`grid gap-2.5 ${
                isCompact ? "grid-cols-1" : isNarrow ? "grid-cols-2" : "grid-cols-3"
              }`}
            >
              <button
                type="button"
                onClick={handleCopyEmail}
                className={`flex items-center justify-between gap-2 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition cursor-pointer text-left min-w-0 ${
                  !isCompact && isNarrow ? "col-span-2" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Email</div>
                  <div className="text-xs text-white/90 truncate">mendozajamesemmanuel@gmail.com</div>
                </div>
                {copiedEmail ? (
                  <GIconCheck size={14} className="text-emerald-400 shrink-0" />
                ) : (
                  <GIconCopy size={14} className="text-white/50 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => openApp("resume")}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition cursor-pointer text-left min-w-0"
              >
                <GIconResume size={16} className="text-sky-400 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Credentials</div>
                  <div className="text-xs text-white/90 truncate">Open Full Resume</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openApp("library")}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition cursor-pointer text-left min-w-0"
              >
                <GIconLibrary size={16} className="text-teal-400 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Portfolio</div>
                  <div className="text-xs text-white/90 truncate">Browse Projects</div>
                </div>
              </button>
            </div>

            {renderInquiryPanel()}
          </>
        )}
      </div>
    </div>
  );
}
