import { useEffect, useRef, useState } from "react";
import { Bus, RefreshCw, ServerCrash } from "lucide-react";
import { API_URL } from "../services/api";

const SHOW_DELAY_MS = 2500;
const POLL_INTERVAL_MS = 3000;
const MAX_WAIT_SECONDS = 60;

function formatElapsed(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return `${mins}:${secs}s`;
}

export default function ServerWakeUp({ children }) {
  const [phase, setPhase] = useState("checking"); // "checking" | "waking" | "fading" | "ready" | "failed"
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const mountedRef = useRef(true);
  const doneRef = useRef(false);
  const startTimeRef = useRef(Date.now());
  const pollTimerRef = useRef(null);
  const showTimerRef = useRef(null);
  const elapsedTimerRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    doneRef.current = false;
    startTimeRef.current = Date.now();

    const healthUrl = `${API_URL.replace(/\/+$/, "")}/health`;

    const clearAllTimers = () => {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
      if (abortRef.current) abortRef.current.abort();
    };

    const markReady = () => {
      if (!mountedRef.current || doneRef.current) return;
      doneRef.current = true;
      clearAllTimers();

      setPhase((prev) => {
        if (prev === "checking") return "ready";
        fadeTimerRef.current = setTimeout(() => {
          if (mountedRef.current) setPhase("ready");
        }, 320);
        return "fading";
      });
    };

    const markFailed = () => {
      if (!mountedRef.current || doneRef.current) return;
      doneRef.current = true;
      clearAllTimers();
      setPhase("failed");
    };

    const pingHealth = async () => {
      if (!mountedRef.current || doneRef.current) return;

      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      if (elapsed >= MAX_WAIT_SECONDS) {
        markFailed();
        return;
      }

      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const requestTimeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(healthUrl, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        clearTimeout(requestTimeout);
        if (res.ok) {
          markReady();
          return;
        }
      } catch {
        clearTimeout(requestTimeout);
      }

      if (!mountedRef.current || doneRef.current) return;
      const nextElapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      if (nextElapsed >= MAX_WAIT_SECONDS) {
        markFailed();
        return;
      }

      pollTimerRef.current = setTimeout(() => {
        void pingHealth();
      }, POLL_INTERVAL_MS);
    };

    showTimerRef.current = setTimeout(() => {
      if (!mountedRef.current || doneRef.current) return;
      setPhase("waking");
      setElapsedSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
      elapsedTimerRef.current = setInterval(() => {
        if (!mountedRef.current || doneRef.current) return;
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedSeconds(secs);
        if (secs >= MAX_WAIT_SECONDS) {
          markFailed();
        }
      }, 1000);
    }, SHOW_DELAY_MS);

    void pingHealth();

    return () => {
      mountedRef.current = false;
      clearAllTimers();
    };
  }, []);

  const showOverlay = phase === "waking" || phase === "fading" || phase === "failed";

  return (
    <>
      {children}
      {showOverlay ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed inset-0 z-[9999] flex items-center justify-center bg-slate-50/95 px-5 backdrop-blur-md transition-opacity duration-300 dark:bg-slate-950/95 ${
            phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-7 text-center shadow-2xl dark:border-slate-800 dark:bg-slate-900/95">
            {phase === "failed" ? (
              <>
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20">
                  <ServerCrash className="h-8 w-8" />
                </div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Server Is Taking Longer Than Expected
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  We couldn&apos;t reach the CampusBus server after {MAX_WAIT_SECONDS} seconds. Please refresh the page to try connecting again.
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-700 active:scale-[0.99]"
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh Website
                </button>
              </>
            ) : (
              <>
                <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-blue-500/20" />
                  <span className="absolute inset-2 animate-pulse rounded-full bg-emerald-500/15" />
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-500 text-white shadow-lg shadow-blue-600/25">
                    <Bus className="h-7 w-7" />
                  </div>
                </div>

                <span className="inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs font-semibold tracking-wide text-blue-600 dark:text-blue-400">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  CAMPUSBUS SERVER
                </span>

                <h2 className="mt-3 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Waking up the server, please wait...
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Our free-tier backend is starting up from sleep mode. The app will load automatically as soon as it&apos;s ready.
                </p>

                <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-2 font-mono text-sm font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-200">
                  <span className="text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
                    Elapsed
                  </span>
                  <span>{formatElapsed(elapsedSeconds)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
