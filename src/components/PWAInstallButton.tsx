import { useState } from 'react';
import { Check, Copy, Download, MonitorDown, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const directUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://ais-pre-dkks76iask576bu7ikartu-800063211550.asia-northeast1.run.app';

  const handleDownloadShortcut = () => {
    const content = `[InternetShortcut]\r\nURL=${directUrl}\r\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SiteLedger.url';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(directUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handlePrimaryClick()}
        className={
          variant === 'sidebar'
            ? 'w-full flex items-center justify-center gap-2 h-9 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 text-xs font-medium text-amber-200 hover:text-white px-2.5 py-1.5 rounded-md bg-amber-700/90 hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <MonitorDown className="w-3.5 h-3.5 shrink-0" />
        <span>{isInstallable ? 'Install App' : 'Desktop Shortcut'}</span>
      </button>

      {open && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 text-slate-900">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Open SiteLedger from Desktop</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Save a one-click shortcut on your PC or phone home screen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 mb-5">
              <button
                type="button"
                onClick={handleDownloadShortcut}
                className="w-full flex items-center justify-center gap-2 h-11 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Desktop Shortcut (.url)
              </button>

              <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-xs font-mono text-slate-700 truncate flex-1">{directUrl}</span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-900 shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3 text-xs text-slate-600 leading-relaxed">
              <div>
                <div className="font-semibold text-slate-800 flex items-center gap-1.5 mb-1">
                  <MonitorDown className="w-3.5 h-3.5 text-amber-700" />
                  Windows PC (Chrome / Edge)
                </div>
                <p>
                  Move the downloaded <strong>SiteLedger.url</strong> file to your Desktop and double-click it anytime. In Chrome/Edge, you can also click the <strong>Install</strong> icon in the address bar (or Menu &rarr; Cast, save, and share &rarr; Create shortcut).
                </p>
              </div>

              <div>
                <div className="font-semibold text-slate-800 flex items-center gap-1.5 mb-1">
                  <Smartphone className="w-3.5 h-3.5 text-amber-700" />
                  {isIOS ? 'iPhone / iPad (Safari)' : 'Mobile Phone'}
                </div>
                <p>
                  {isIOS
                    ? 'Tap Share in Safari, then choose Add to Home Screen.'
                    : 'Open the copied link in Chrome (Android) or Safari (iPhone) and tap Add to Home Screen / Install app.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-5 w-full h-9 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
