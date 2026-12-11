import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-blue-600 to-purple-600 text-white font-medium transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
          compact ? 'min-h-[40px] px-3.5 text-xs' : 'min-h-[44px] px-5 py-2.5 text-sm w-full sm:w-auto'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'تثبيت التطبيق' : 'تثبيت MR ISLAM على أندرويد'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-500/35 bg-indigo-950/40 text-sky-200 font-medium transition-colors hover:bg-indigo-900/50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
          compact ? 'min-h-[40px] px-3 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <Smartphone className="w-4 h-4 shrink-0 text-sky-400" />
        <span>{compact ? 'تشغيل أندرويد' : 'تثبيت على الهاتف'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0B1022] border border-indigo-500/30 p-5 text-right shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 id="install-guide-title" className="text-lg font-bold text-white">
                تثبيت MR ISLAM كتطبيق على هاتفك
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="إغلاق"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-300 leading-relaxed list-decimal list-inside">
                <li>افتح هذا الرابط في متصفح Safari على الآيفون.</li>
                <li>اضغط على زر المشاركة (Share) في شريط المتصفح بالأسفل.</li>
                <li>اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) ثم «إضافة».</li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-300 leading-relaxed list-decimal list-inside">
                <li>افتح رابط التطبيق في متصفح Google Chrome على هاتف Android.</li>
                <li>اضغط على قائمة النقاط الثلاث (⋮) أعلى يسار المتصفح.</li>
                <li>اختر «تثبيت التطبيق» (Install app) أو «الإضافة إلى الشاشة الرئيسية».</li>
                <li>سيظهر تطبيق «مستر إسلام» بأيقونته على شاشتك ويعمل بملء الشاشة مع الميكروفون.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer transition-colors"
            >
              فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-16 left-4 right-4 sm:left-auto sm:right-6 z-40 flex items-center justify-center gap-2 rounded-xl bg-amber-950/90 border border-amber-500/40 px-4 py-2 text-xs font-medium text-amber-200 shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
      <span>أنت غير متصل بالإنترنت — يمكنك تصفح ذاكرتك المحفوظة محلياً</span>
    </div>
  );
};
