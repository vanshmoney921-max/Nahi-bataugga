import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<'android' | 'ios'>(isIOS ? 'ios' : 'android');
  const [installedToast, setInstalledToast] = useState(false);

  // Already running as an installed home-screen app
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstalledToast(true);
        setTimeout(() => setInstalledToast(false), 3000);
        return;
      }
    }
    setActiveTab(isIOS ? 'ios' : 'android');
    setShowGuide(true);
  };

  const buttonCls =
    variant === 'sidebar'
      ? 'w-full px-3 py-2 rounded-xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/75 dark:bg-purple-950/45 text-xs font-semibold text-purple-800 dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-900/60 flex items-center gap-2 whitespace-nowrap transition-colors'
      : 'px-2.5 sm:px-3 py-2 text-xs font-semibold text-purple-800 dark:text-purple-200 bg-purple-50/90 dark:bg-purple-950/55 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200/80 dark:border-purple-800/60 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={buttonCls}
        title="Install Bookit on your phone, tablet, or desktop"
      >
        <Download className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
        <span className={variant === 'header' ? 'hidden md:inline' : ''}>
          {isInstallable ? 'Install App' : 'Install'}
        </span>
      </button>

      {installedToast && (
        <div className="fixed bottom-20 right-4 z-[120] px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          Bookit installed! Find it on your home screen.
        </div>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[110] bg-[#140F22]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#191229] border border-purple-200/80 dark:border-purple-800/70 shadow-2xl overflow-hidden animate-fade-up"
            role="dialog"
            aria-label="Install Bookit on Phone or Tablet"
          >
            {/* Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#F4EEFF] via-white to-[#EFE7FC] dark:from-[#23193B] dark:via-[#191229] dark:to-[#241A3B] border-b border-purple-100 dark:border-purple-900/50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Bookit icon"
                  className="w-11 h-11 rounded-2xl shadow-md shadow-purple-500/20 shrink-0"
                />
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[#1E1633] dark:text-white">
                    Install Bookit
                  </h3>
                  <p className="text-[11px] text-purple-900/65 dark:text-purple-200/70">
                    Use full-screen like a native app on phone &amp; tablet
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-200"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Direct One-Tap Prompt if browser supports it */}
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setShowGuide(false);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-bold shadow-md shadow-purple-500/25 flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Install Bookit Now (One Tap)
                </button>
              )}

              {/* Platform Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-purple-50 dark:bg-[#23193B] border border-purple-100 dark:border-purple-900/50">
                <button
                  type="button"
                  onClick={() => setActiveTab('android')}
                  className={`py-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    activeTab === 'android'
                      ? 'bg-white dark:bg-[#312352] text-purple-800 dark:text-white shadow-sm'
                      : 'text-purple-900/60 dark:text-purple-200/65'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Android Phone / Tab
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ios')}
                  className={`py-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    activeTab === 'ios'
                      ? 'bg-white dark:bg-[#312352] text-purple-800 dark:text-white shadow-sm'
                      : 'text-purple-900/60 dark:text-purple-200/65'
                  }`}
                >
                  <Tablet className="w-3.5 h-3.5" />
                  iPhone / iPad
                </button>
              </div>

              {activeTab === 'android' ? (
                <ol className="space-y-2.5 text-[#3D315B] dark:text-[#DDD3F3]">
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-purple-50/70 dark:bg-[#201734]">
                    <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      Open this app in <strong>Chrome</strong>, <strong>Edge</strong>, or <strong>Samsung Internet</strong> on your phone or tablet.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-purple-50/70 dark:bg-[#201734]">
                    <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span className="flex items-center gap-1 flex-wrap">
                      Tap the browser menu <MoreVertical className="w-3.5 h-3.5 inline text-violet-600" /> in the top corner.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-purple-50/70 dark:bg-[#201734]">
                    <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>, then confirm <strong>Install</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 text-[#3D315B] dark:text-[#DDD3F3]">
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-purple-50/70 dark:bg-[#201734]">
                    <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      Open this app in <strong>Safari</strong> on your iPhone or iPad.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-purple-50/70 dark:bg-[#201734]">
                    <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span className="flex items-center gap-1 flex-wrap">
                      Tap the <strong>Share</strong> icon <Share className="w-3.5 h-3.5 inline text-violet-600" /> in Safari&rsquo;s toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-purple-50/70 dark:bg-[#201734]">
                    <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span className="flex items-center gap-1 flex-wrap">
                      Scroll down and tap <strong>Add to Home Screen</strong> <PlusSquare className="w-3.5 h-3.5 inline text-violet-600" />, then tap <strong>Add</strong>.
                    </span>
                  </li>
                </ol>
              )}

              {isInIframe && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-100">
                  Tip: If you don&rsquo;t see the install option inside this preview window, open the shared Bookit link directly in your phone or tablet browser first.
                </div>
              )}

              {!isAndroid && !isIOS && !isInstallable && (
                <p className="text-[11px] text-purple-900/60 dark:text-purple-200/60 text-center">
                  On desktop Chrome or Edge, you can also click the install icon in the address bar.
                </p>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 rounded-xl bg-purple-100 dark:bg-purple-900/50 hover:bg-purple-200 dark:hover:bg-purple-900/70 text-purple-900 dark:text-purple-100 font-semibold transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
