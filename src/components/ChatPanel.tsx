import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Mic,
  MicOff,
  Radio,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AssistantState,
  ChatMessage,
  MemoryCategory,
  SuggestedMemory,
} from '../types/assistant';
import { CATEGORY_LABELS } from '../utils/storage';

interface ChatPanelProps {
  messages: ChatMessage[];
  assistantState: AssistantState;
  interimTranscript: string;
  isRecordingMic: boolean;
  isLiveActive: boolean;
  incognitoMode: boolean;
  onSendMessage: (text: string) => void;
  onToggleMic: () => void;
  onToggleLive: () => void;
  onStopSpeaking: () => void;
  onReplayVoice: (text: string) => void;
  onApproveMemory: (messageId: string, suggestion: SuggestedMemory, edited?: { title: string; content: string; category: MemoryCategory }) => void;
  onDismissMemory: (messageId: string, tempId: string) => void;
}

const STARTER_PROMPTS = [
  'مرحباً مستر إسلام، كيف يمكنك مساعدتي يومياً؟',
  'سجل هدفي: إتمام تعلم مهارة جديدة خلال هذا الشهر',
  'تذكّر أنني أفضل الردود العربية المختصرة والعملية',
  'اكتب ملاحظة: مراجعة خطة العمل غداً صباحاً',
];

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  assistantState,
  interimTranscript,
  isRecordingMic,
  isLiveActive,
  incognitoMode,
  onSendMessage,
  onToggleMic,
  onToggleLive,
  onStopSpeaking,
  onReplayVoice,
  onApproveMemory,
  onDismissMemory,
}) => {
  const [input, setInput] = useState('');
  const [editingSuggestionId, setEditingSuggestionId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ title: string; content: string; category: MemoryCategory }>({
    title: '',
    content: '',
    category: 'memory',
  });
  const listEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, interimTranscript]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || assistantState === 'thinking') return;
    setInput('');
    onSendMessage(trimmed);
  };

  const beginEditSuggestion = (s: SuggestedMemory) => {
    setEditingSuggestionId(s.tempId);
    setEditDraft({
      title: s.title,
      content: s.content,
      category: s.category,
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {incognitoMode && (
        <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-purple-950/40 border border-purple-500/30 flex items-center gap-2.5 text-xs text-purple-200">
          <ShieldAlert className="w-4 h-4 shrink-0 text-purple-400" />
          <span>وضع الخصوصية المؤقت مفعل: لا يتم قراءة ذاكرتك أو حفظ أي معلومات من هذه الجلسة.</span>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="py-6 flex flex-col items-center text-center space-y-5">
            <div className="max-w-md space-y-2">
              <h2 className="text-xl font-bold text-white">أهلاً بك مع MR ISLAM</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                تحدث معي بالصوت أو النص بالعربية. كل معلومة تشاركها تُحفظ فقط بعد موافقتك المباشرة، ويمكنك تعديلها أو حذفها في أي وقت.
              </p>
            </div>
            <div className="w-full max-w-lg grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="text-right p-3.5 rounded-xl bg-[#0B1124] border border-slate-800 hover:border-blue-500/45 hover:bg-[#0F1733] text-xs sm:text-sm text-slate-200 transition-colors cursor-pointer leading-relaxed"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 ${
                msg.role === 'user' ? 'items-start' : 'items-end'
              }`}
            >
              <div
                className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-l from-blue-600/25 to-indigo-600/20 border border-blue-500/35 text-white rounded-tr-sm'
                    : 'bg-[#0B1124] border border-slate-800/90 text-slate-100 rounded-tl-sm'
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-300">
                    {msg.role === 'user' ? 'أنت' : 'مستر إسلام'}
                    {msg.isVoice ? ' · صوتي' : ''}
                  </span>
                  <span className="font-mono tabular-nums">
                    {new Date(msg.timestamp).toLocaleTimeString('ar-EG', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.role === 'assistant' && (
                  <div className="mt-2.5 pt-2 border-t border-slate-800/70 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onReplayVoice(msg.text)}
                      className="inline-flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200 min-h-[32px] px-2 rounded-lg hover:bg-sky-500/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>استماع</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Consent-Based Memory Suggestions */}
              {msg.suggestions &&
                msg.suggestions.length > 0 &&
                msg.suggestions.map((s) => (
                  <div
                    key={s.tempId}
                    className="max-w-[90%] sm:max-w-[82%] w-full rounded-2xl bg-[#0D132B] border border-purple-500/35 p-3.5 text-right space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-purple-300">
                      <span className="font-semibold">
                        طلب إذن الحفظ · {CATEGORY_LABELS[s.category]}
                      </span>
                      {s.status === 'saved' && (
                        <span className="text-sky-300 font-medium">تم الحفظ بموافقتك</span>
                      )}
                      {s.status === 'dismissed' && (
                        <span className="text-slate-400">تم التجاهل</span>
                      )}
                    </div>

                    {editingSuggestionId === s.tempId && s.status === 'pending' ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {(['memory', 'preference', 'goal', 'note'] as MemoryCategory[]).map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setEditDraft((prev) => ({ ...prev, category: cat }))}
                              className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer transition-colors ${
                                editDraft.category === cat
                                  ? 'bg-purple-600 text-white'
                                  : 'bg-slate-900 text-slate-300 border border-slate-700'
                              }`}
                            >
                              {CATEGORY_LABELS[cat]}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={editDraft.title}
                          onChange={(e) => setEditDraft((p) => ({ ...p, title: e.target.value }))}
                          placeholder="العنوان"
                          className="w-full rounded-xl bg-[#05070E] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                        />
                        <textarea
                          rows={2}
                          value={editDraft.content}
                          onChange={(e) => setEditDraft((p) => ({ ...p, content: e.target.value }))}
                          placeholder="المحتوى"
                          className="w-full rounded-xl bg-[#05070E] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onApproveMemory(msg.id, s, editDraft);
                              setEditingSuggestionId(null);
                            }}
                            className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
                          >
                            حفظ التعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSuggestionId(null)}
                            className="min-h-[40px] px-3 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="text-sm font-semibold text-white">{s.title}</div>
                        <p className="text-xs text-slate-300 leading-relaxed">{s.content}</p>
                        {s.status === 'pending' && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => onApproveMemory(msg.id, s)}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-gradient-to-l from-blue-600 to-purple-600 text-white text-xs font-medium cursor-pointer hover:brightness-110 whitespace-nowrap shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>نعم، احفظ في الذاكرة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => beginEditSuggestion(s)}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDismissMemory(msg.id, s.tempId)}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-white/5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>لا تحفظ</span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
            </div>
          ))
        )}

        {interimTranscript && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-sky-950/50 border border-sky-500/40 px-4 py-2.5 text-sm text-sky-200">
              {interimTranscript}...
            </div>
          </div>
        )}

        {assistantState === 'thinking' && (
          <div className="flex justify-end">
            <div className="rounded-2xl bg-[#0B1124] border border-slate-800 px-4 py-3 text-xs text-slate-300">
              مستر إسلام يفكر في الرد...
            </div>
          </div>
        )}

        <div ref={listEndRef} />
      </div>

      {/* Composer Bar */}
      <div className="p-3 sm:p-4 border-t border-slate-800/80 bg-[#070B16]">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={isRecordingMic ? 'إيقاف الميكروفون' : 'تفعيل الميكروفون'}
            className={`min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl transition-all cursor-pointer shrink-0 ${
              isRecordingMic
                ? 'bg-rose-600 text-white shadow-[0_0_20px_rgba(225,29,72,0.5)]'
                : 'bg-blue-600/20 border border-blue-500/40 text-sky-300 hover:bg-blue-600/30'
            }`}
          >
            {isRecordingMic ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onToggleLive}
            title="محادثة صوتية حية مباشرة"
            aria-label={isLiveActive ? 'إنهاء المكالمة الحية' : 'بدء محادثة صوتية حية'}
            className={`min-h-[46px] px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              isLiveActive
                ? 'bg-purple-600 text-white shadow-[0_0_20px_rgba(168,85,247,0.5)]'
                : 'bg-purple-600/15 border border-purple-500/35 text-purple-300 hover:bg-purple-600/25'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{isLiveActive ? 'إنهاء البث الحي' : 'صوت مباشر'}</span>
          </button>

          {assistantState === 'speaking' && (
            <button
              type="button"
              onClick={onStopSpeaking}
              aria-label="إيقاف الصوت"
              className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 cursor-pointer shrink-0"
            >
              <Square className="w-4 h-4" />
            </button>
          )}

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اكتب رسالتك لمستر إسلام..."
            disabled={isLiveActive}
            className="flex-1 min-h-[46px] rounded-xl bg-[#0D1326] border border-slate-800 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />

          <button
            type="submit"
            disabled={!input.trim() || assistantState === 'thinking' || isLiveActive}
            aria-label="إرسال"
            className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl bg-gradient-to-l from-blue-600 to-purple-600 text-white disabled:opacity-40 hover:brightness-110 transition-all cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4 rotate-180" />
          </button>
        </form>
      </div>
    </div>
  );
};
