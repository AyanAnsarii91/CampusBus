import { useState } from "react";
import { Download, Smartphone, X } from "lucide-react";

const DISMISS_KEY = "campusbus_android_banner_dismissed";

// Plug your Android APK / Play Store download link here or set VITE_ANDROID_APP_URL
const ANDROID_APP_DOWNLOAD_URL = import.meta.env.VITE_ANDROID_APP_URL || "";

export default function AndroidAppBanner() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [showHint, setShowHint] = useState(false);

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div
      role="region"
      aria-label="CampusBus Android App"
      className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Smartphone size={14} className="shrink-0 text-blue-600 dark:text-blue-400" />
          <p className="truncate text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              For a better experience, install the CampusBus app
            </span>
            {showHint && !ANDROID_APP_DOWNLOAD_URL && (
              <span className="ml-2 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                (Download link coming soon — configure ANDROID_APP_DOWNLOAD_URL or VITE_ANDROID_APP_URL)
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {ANDROID_APP_DOWNLOAD_URL ? (
            <a
              href={ANDROID_APP_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-blue-700 active:scale-95"
            >
              <Download size={12} />
              <span>Install App</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 transition hover:bg-blue-100 dark:hover:bg-blue-900/50 active:scale-95"
            >
              <Download size={12} />
              <span>Install App</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install app banner"
            title="Dismiss"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
