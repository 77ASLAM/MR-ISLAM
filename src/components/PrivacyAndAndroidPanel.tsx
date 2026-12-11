import React, { useRef, useState } from 'react';
import {
  Download,
  Lock,
  Shield,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MemoryItem, PrivacySettings, VoiceOption } from '../types/assistant';
import { exportUserBackup } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface PrivacyAndAndroidPanelProps {
  settings: PrivacySettings;
  items: MemoryItem[];
  wakeStatus: 'off' | 'standby' | 'unsupported';
  onUpdateSettings: (patch: Partial<PrivacySettings>) => void;
  onImportItems: (items: MemoryItem[]) => void;
  onClearChat: () => void;
  onWipeAllData: () => void;
}

const VOICES: Array<{ id: VoiceOption; label: string; desc: string }> = [
  { id: 'Charon', label: 'صوت عميق متزن', desc: 'واضح وهادئ' },
  { id: 'Fenrir', label: 'صوت واثق حازم', desc: 'مناسب للمهام' },
  { id: 'Puck', label: 'صوت حيوي دافئ', desc: 'ودود وسريع' },
  { id: 'Zephyr', label: 'صوت ناعم سلس', desc: 'مريح للاستماع' },
  { id: 'Kore', label: 'صوت رقيق متناغم', desc: 'نبرة لطيفة' },
];

export const PrivacyAndAndroidPanel: React.FC<PrivacyAndAndroidPanelProps> = ({
  settings,
  items,
  wakeStatus,
  onUpdateSettings,
  onImportItems,
  onClearChat,
  onWipeAllData,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pinDraft, setPinDraft] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const handleExport = () => {
    const json = exportUserBackup(items, settings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mr-islam-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice('تم تنزيل نسخة احتياطية من ذاكرتك وبياناتك بنجاح.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { items?: MemoryItem[] };
      if (!Array.isArray(parsed.items)) {
        throw new Error('ملف غير صالح');
      }
      onImportItems(parsed.items);
      setStatusNotice(`تم استيراد ${parsed.items.length} عنصراً إلى ذاكرتك المحلية.`);
    } catch {
      setStatusNotice('تعذر قراءة ملف النسخة الاحتياطية. تأكد من صحة ملف JSON.');
    }
    e.target.value = '';
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinDraft)) {
      setStatusNotice('يرجى إدخال رمز مكون من 4 أرقام بالضبط.');
      return;
    }
    onUpdateSettings({ pinCode: pinDraft });
    setPinDraft('');
    setStatusNotice('تم تفعيل قفل الخصوصية برمز PIN بنجاح.');
  };

  return (
    <div className="flex flex-col h-full min-h-0 p-4 space-y-5 overflow-y-auto pb-8">
      <div>
        <h2 className="text-lg font-bold text-white">الخصوصية والتحكم بالبيانات والأندرويد</h2>
        <p className="text-xs text-slate-400">
          جميع ذاكرتك وملاحظاتك تُخزن محلياً على جهازك فقط، ولك كامل التحكم في قراءتها أو مسحها.
        </p>
      </div>

      {statusNotice && (
        <div className="rounded-xl bg-blue-950/60 border border-blue-500/40 px-4 py-2.5 text-xs text-sky-200 flex items-center justify-between gap-3">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-sky-300 hover:text-white cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Voice & Wake Word Controls */}
      <section className="rounded-2xl bg-[#0B1124] border border-slate-800/90 p-4 space-y-4">
        <h3 className="text-sm font-bold text-sky-300">إعدادات الصوت والتنبيه «يا مستر إسلام»</h3>

        <ToggleRow
          label="الرد الصوتي التلقائي"
          description="يقوم مستر إسلام بنطق ردوده العربية بصوت طبيعي تلقائياً"
          checked={settings.autoSpeakReplies}
          onChange={(v) => onUpdateSettings({ autoSpeakReplies: v })}
        />

        <ToggleRow
          label="التنبيه الصوتي «يا مستر إسلام»"
          description={
            wakeStatus === 'unsupported'
              ? 'متصفحك الحالي لا يدعم التعرف المستمر في الخلفية؛ استخدم زر الميكروفون.'
              : 'يستمع لكلمة «يا مستر إسلام» لتفعيل الميكروفون تلقائياً طالما التطبيق مفتوح.'
          }
          checked={settings.wakeWordEnabled}
          onChange={(v) => onUpdateSettings({ wakeWordEnabled: v })}
        />

        <div className="space-y-2 pt-1">
          <label className="block text-xs font-medium text-slate-300">نبرة صوت المساعد</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {VOICES.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onUpdateSettings({ voiceName: v.id })}
                className={`text-right p-2.5 rounded-xl border transition-colors cursor-pointer ${
                  settings.voiceName === v.id
                    ? 'bg-blue-600/20 border-blue-500/60 text-white'
                    : 'bg-[#070B16] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-semibold">{v.label}</div>
                <div className="text-[11px] text-slate-400">{v.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy & Memory Permissions */}
      <section className="rounded-2xl bg-[#0B1124] border border-slate-800/90 p-4 space-y-4">
        <div className="flex items-center gap-2 text-purple-300">
          <Shield className="w-4 h-4" />
          <h3 className="text-sm font-bold">ضوابط الذاكرة والخصوصية</h3>
        </div>

        <ToggleRow
          label="السماح بقراءة الذاكرة في المحادثة"
          description="عند الإيقاف، لن يقرأ المساعد معلوماتك أو أهدافك المحفوظة أثناء الرد"
          checked={settings.useMemoryInChat}
          onChange={(v) => onUpdateSettings({ useMemoryInChat: v })}
        />

        <ToggleRow
          label="طلب إذني الصريح قبل حفظ أي معلومة"
          description="يعرض بطاقة موافقة لتأكيد الحفظ أو تعديله قبل تخزينه في الذاكرة"
          checked={settings.requireExplicitApproval}
          onChange={(v) => onUpdateSettings({ requireExplicitApproval: v })}
        />

        <ToggleRow
          label="حفظ سجل المحادثات على الجهاز"
          description="إلغاء التفعيل يبقي المحادثة مؤقتة وتُمحى عند إغلاق التطبيق"
          checked={settings.persistChatHistory}
          onChange={(v) => onUpdateSettings({ persistChatHistory: v })}
        />

        <ToggleRow
          label="وضع الخصوصية المؤقت (Incognito)"
          description="يعطل قراءة الذاكرة واقتراح الحفظ مؤقتاً لهذه المحادثة فقط"
          checked={settings.incognitoMode}
          onChange={(v) => onUpdateSettings({ incognitoMode: v })}
        />
      </section>

      {/* PIN Lock */}
      <section className="rounded-2xl bg-[#0B1124] border border-slate-800/90 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sky-300">
          <Lock className="w-4 h-4" />
          <h3 className="text-sm font-bold">قفل التطبيق برمز مرور (PIN)</h3>
        </div>
        {settings.pinCode ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300">القفل مفعل لحماية ذاكرتك الخاصة عند فتح التطبيق.</span>
            <button
              type="button"
              onClick={() => {
                onUpdateSettings({ pinCode: null });
                setStatusNotice('تم إلغاء قفل الرمز.');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer shrink-0"
            >
              إلغاء القفل
            </button>
          </div>
        ) : (
          <form onSubmit={handleSavePin} className="flex items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
              placeholder="أدخل 4 أرقام"
              className="flex-1 min-h-[42px] rounded-xl bg-[#05070E] border border-slate-800 px-3 text-sm text-white font-mono tracking-widest focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              تفعيل القفل
            </button>
          </form>
        )}
      </section>

      {/* Data Backup & Wipe */}
      <section className="rounded-2xl bg-[#0B1124] border border-slate-800/90 p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-200">إدارة بياناتك المخزنة ({items.length} عنصر)</h3>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer"
          >
            <Download className="w-4 h-4 text-sky-400" />
            <span>تصدير نسخة احتياطية</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer"
          >
            <Upload className="w-4 h-4 text-purple-400" />
            <span>استيراد نسخة</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImport(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              onClearChat();
              setStatusNotice('تم مسح سجل المحادثة مع الإبقاء على الذاكرة الشخصية.');
            }}
            className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-xl bg-slate-800/70 hover:bg-slate-800 text-xs text-slate-200 cursor-pointer"
          >
            <span>مسح سجل المحادثة فقط</span>
          </button>
        </div>

        <div className="pt-2 border-t border-slate-800/80">
          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-xl bg-rose-950/50 border border-rose-500/35 hover:bg-rose-950 text-xs text-rose-300 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>مسح جميع البيانات والذاكرة نهائياً</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-rose-950/40 border border-rose-500/40">
              <span className="text-xs text-rose-200">هل أنت متأكد من حذف كل الذاكرة والملاحظات والمحادثات؟</span>
              <button
                type="button"
                onClick={() => {
                  onWipeAllData();
                  setConfirmWipe(false);
                  setStatusNotice('تم حذف جميع البيانات المحلية بنجاح.');
                }}
                className="min-h-[38px] px-3.5 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
              >
                نعم، احذف الكل
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="min-h-[38px] px-3.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Android Installation & APK Guide */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1228] to-[#120D29] border border-indigo-500/30 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sky-300">
            <Smartphone className="w-4 h-4" />
            <h3 className="text-sm font-bold">تطبيق Android وملف APK</h3>
          </div>
          <PWAInstallButton />
        </div>

        <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
          <li>المشروع مجهز الآن بمجلد <strong>android</strong> وإعدادات <strong>Capacitor</strong> كاملة مع أذونات الميكروفون والإنترنت ودعم RTL.</li>
          <li>لاستخراج ملف APK مباشرة: شغّل الأمر <span className="font-mono text-sky-300">npm run android:sync</span> ثم افتح مجلد <span className="font-mono text-sky-300">android</span> في <strong>Android Studio</strong> واختر Build APK.</li>
          <li>أو للتشغيل الفوري دون كمبيوتر: افتح رابط التطبيق من متصفح <strong>Google Chrome</strong> واضغط <strong>«تثبيت التطبيق»</strong> لإضافته كتطبيق مستقل على شاشتك.</li>
        </ol>
      </section>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4">
    <div className="min-w-0">
      <div className="text-sm font-medium text-white">{label}</div>
      <div className="text-xs text-slate-400 leading-relaxed">{description}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
        checked ? 'bg-gradient-to-l from-blue-600 to-purple-600' : 'bg-slate-800 border border-slate-700'
      }`}
    >
      <span
        className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-transform ${
          checked ? 'left-1' : 'left-6'
        }`}
      />
    </button>
  </div>
);
