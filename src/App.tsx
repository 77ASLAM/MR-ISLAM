import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  Brain,
  Ear,
  ListChecks,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Radio,
  Shield,
  Volume2,
  X,
} from 'lucide-react';
import { Avatar3D } from './components/Avatar3D';
import { ChatPanel } from './components/ChatPanel';
import { MemoryPanel } from './components/MemoryPanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PrivacyAndAndroidPanel } from './components/PrivacyAndAndroidPanel';
import { useVoiceAssistant } from './hooks/useVoiceAssistant';
import type {
  ActiveTab,
  AssistantState,
  ChatMessage,
  MemoryCategory,
  MemoryItem,
  PrivacySettings,
  SuggestedMemory,
} from './types/assistant';
import { apiUrl } from './utils/api';
import {
  clearAllUserData,
  clearChatHistoryStorage,
  createId,
  loadChatHistory,
  loadMemoryItems,
  loadPrivacySettings,
  saveChatHistory,
  saveMemoryItems,
  savePrivacySettings,
} from './utils/storage';

const STATE_LABELS: Record<AssistantState, string> = {
  idle: 'مستعد لمساعدتك',
  listening: 'يستمع لصوتك الآن...',
  thinking: 'يفكر في الإجابة...',
  speaking: 'يتحدث إليك...',
  live: 'محادثة صوتية حية نشطة',
};

export default function App() {
  const [privacy, setPrivacy] = useState<PrivacySettings>(() => loadPrivacySettings());
  const [items, setItems] = useState<MemoryItem[]>(() => loadMemoryItems());
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadPrivacySettings().persistChatHistory ? loadChatHistory() : []
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [assistantState, setAssistantState] = useState<AssistantState>('idle');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // PIN Lock state
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => !loadPrivacySettings().pinCode);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState(false);

  // Native Android StatusBar & SplashScreen initialization
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: '#05070E' }).catch(() => {});
    void SplashScreen.hide().catch(() => {});
  }, []);

  // Persist items & settings
  useEffect(() => {
    saveMemoryItems(items);
  }, [items]);

  useEffect(() => {
    savePrivacySettings(privacy);
  }, [privacy]);

  useEffect(() => {
    if (privacy.persistChatHistory && !privacy.incognitoMode) {
      saveChatHistory(messages);
    }
  }, [messages, privacy.persistChatHistory, privacy.incognitoMode]);

  const addMemoryItem = useCallback(
    (category: MemoryCategory, title: string, content: string) => {
      const now = Date.now();
      const newItem: MemoryItem = {
        id: createId('mem'),
        category,
        title,
        content,
        completed: category === 'goal' ? false : undefined,
        createdAt: now,
        updatedAt: now,
      };
      setItems((prev) => [newItem, ...prev]);
    },
    []
  );

  const updateMemoryItem = useCallback(
    (
      id: string,
      updates: Partial<Pick<MemoryItem, 'category' | 'title' | 'content' | 'completed'>>
    ) => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, ...updates, updatedAt: Date.now() } : item
        )
      );
    },
    []
  );

  const deleteMemoryItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const updatePrivacy = useCallback((patch: Partial<PrivacySettings>) => {
    setPrivacy((prev) => {
      const next = { ...prev, ...patch };
      if (patch.persistChatHistory === false) {
        clearChatHistoryStorage();
      }
      return next;
    });
  }, []);

  // Voice & Live Assistant Hook
  const voiceRef = useCallback(
    async (userText: string, fromVoice: boolean) => {
      const trimmed = userText.trim();
      if (!trimmed) return;

      const userMsg: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        text: trimmed,
        timestamp: Date.now(),
        isVoice: fromVoice,
      };

      setMessages((prev) => [...prev, userMsg]);
      setAssistantState('thinking');
      setErrorBanner(null);

      try {
        const memoryContext =
          privacy.useMemoryInChat && !privacy.incognitoMode
            ? items.map((m) => ({
                category: m.category,
                title: m.title,
                content: m.content,
                completed: m.completed,
              }))
            : [];

        const res = await fetch(apiUrl('/api/chat'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: messages.slice(-12).map((m) => ({ role: m.role, text: m.text })),
            memories: memoryContext,
            allowMemorySuggestions: !privacy.incognitoMode,
            incognitoMode: privacy.incognitoMode,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          suggestedMemories?: Array<{
            category: MemoryCategory;
            title: string;
            content: string;
          }>;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'تعذر الاتصال بالمساعد الذكي.');
        }

        const rawSuggestions = Array.isArray(data.suggestedMemories) ? data.suggestedMemories : [];
        const suggestions: SuggestedMemory[] = [];

        if (!privacy.incognitoMode && rawSuggestions.length > 0) {
          for (const s of rawSuggestions) {
            if (!privacy.requireExplicitApproval) {
              addMemoryItem(s.category, s.title, s.content);
              suggestions.push({
                tempId: createId('sug'),
                category: s.category,
                title: s.title,
                content: s.content,
                status: 'saved',
              });
            } else {
              suggestions.push({
                tempId: createId('sug'),
                category: s.category,
                title: s.title,
                content: s.content,
                status: 'pending',
              });
            }
          }
        }

        const replyText = data.reply || 'أنا هنا لمساعدتك.';
        const assistantMsg: ChatMessage = {
          id: createId('msg'),
          role: 'assistant',
          text: replyText,
          timestamp: Date.now(),
          suggestions: suggestions.length > 0 ? suggestions : undefined,
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (privacy.autoSpeakReplies || fromVoice) {
          void voice.speakArabic(replyText);
        } else {
          setAssistantState('idle');
        }
      } catch (err) {
        setAssistantState('idle');
        setErrorBanner(
          err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء المحادثة.'
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, messages, privacy, addMemoryItem]
  );

  const handleLiveTranscript = useCallback(
    (role: 'user' | 'assistant', text: string) => {
      setMessages((prev) => [
        ...prev,
        {
          id: createId('live'),
          role,
          text,
          timestamp: Date.now(),
          isVoice: true,
        },
      ]);
    },
    []
  );

  const handleLiveMemoryProposal = useCallback(
    (proposal: { category: MemoryCategory; title: string; content: string }) => {
      if (privacy.incognitoMode) return;
      const suggestion: SuggestedMemory = {
        tempId: createId('sug'),
        category: proposal.category,
        title: proposal.title,
        content: proposal.content,
        status: privacy.requireExplicitApproval ? 'pending' : 'saved',
      };
      if (!privacy.requireExplicitApproval) {
        addMemoryItem(proposal.category, proposal.title, proposal.content);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: createId('prop'),
          role: 'assistant',
          text: 'اكتشفت معلومة شخصية يمكنك حفظها في ذاكرتك:',
          timestamp: Date.now(),
          suggestions: [suggestion],
        },
      ]);
    },
    [addMemoryItem, privacy.incognitoMode, privacy.requireExplicitApproval]
  );

  const voice = useVoiceAssistant({
    voiceName: privacy.voiceName,
    wakeWordEnabled: privacy.wakeWordEnabled,
    assistantState,
    setAssistantState,
    memories: privacy.useMemoryInChat && !privacy.incognitoMode ? items : [],
    allowMemorySuggestions: !privacy.incognitoMode,
    incognitoMode: privacy.incognitoMode,
    onTranscriptReady: (text, fromVoice) => {
      void voiceRef(text, fromVoice);
    },
    onLiveTranscript: handleLiveTranscript,
    onLiveMemoryProposal: handleLiveMemoryProposal,
    onError: (msg) => setErrorBanner(msg),
  });

  const handleApproveSuggestion = useCallback(
    (
      messageId: string,
      suggestion: SuggestedMemory,
      edited?: { title: string; content: string; category: MemoryCategory }
    ) => {
      const finalCat = edited?.category ?? suggestion.category;
      const finalTitle = edited?.title.trim() || suggestion.title;
      const finalContent = edited?.content.trim() || suggestion.content;

      addMemoryItem(finalCat, finalTitle, finalContent);

      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                suggestions: m.suggestions?.map((s) =>
                  s.tempId === suggestion.tempId
                    ? {
                        ...s,
                        category: finalCat,
                        title: finalTitle,
                        content: finalContent,
                        status: 'saved',
                      }
                    : s
                ),
              }
            : m
        )
      );
    },
    [addMemoryItem]
  );

  const handleDismissSuggestion = useCallback((messageId: string, tempId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              suggestions: m.suggestions?.map((s) =>
                s.tempId === tempId ? { ...s, status: 'dismissed' } : s
              ),
            }
          : m
      )
    );
  }, []);

  const handlePinUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinEntry === privacy.pinCode) {
      setIsUnlocked(true);
      setPinEntry('');
      setPinError(false);
    } else {
      setPinError(true);
    }
  };

  if (!isUnlocked && privacy.pinCode) {
    return (
      <div className="min-h-dvh bg-[#05070E] text-slate-100 flex items-center justify-center p-4">
        <form
          onSubmit={handlePinUnlock}
          className="w-full max-w-sm rounded-3xl bg-[#0B1022] border border-indigo-500/30 p-6 text-center space-y-5 shadow-[0_0_60px_rgba(59,130,246,0.12)]"
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-blue-600/25 to-purple-600/25 border border-blue-500/40 flex items-center justify-center">
            <Lock className="w-6 h-6 text-sky-400" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-white">MR ISLAM · مستر إسلام</h1>
            <p className="text-xs text-slate-400">أدخل رمز الخصوصية المكون من 4 أرقام للمتابعة</p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pinEntry}
            onChange={(e) => {
              setPinEntry(e.target.value.replace(/\D/g, ''));
              setPinError(false);
            }}
            placeholder="••••"
            className="w-full min-h-[50px] rounded-xl bg-[#05070E] border border-slate-700 text-center text-2xl font-mono tracking-[0.5em] text-white focus:outline-none focus:border-sky-500"
          />
          {pinError && <p className="text-xs text-rose-400">رمز المرور غير صحيح</p>}
          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-l from-blue-600 to-purple-600 text-white text-sm font-semibold cursor-pointer hover:brightness-110"
          >
            فتح المساعد
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-dvh h-dvh flex flex-col bg-[#05070E] text-slate-100 overflow-hidden">
      <OfflineIndicator />

      {/* Top Navigation Bar (Compact 56px, 3-Zone Contract) */}
      <header className="h-14 shrink-0 border-b border-slate-800/80 bg-[#05070E] px-4 lg:px-8 flex items-center justify-between gap-8 z-30">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className="text-base sm:text-lg font-extrabold tracking-tight bg-gradient-to-l from-sky-400 via-blue-400 to-purple-400 bg-clip-text text-transparent whitespace-nowrap shrink-0 cursor-pointer"
        >
          MR ISLAM · مستر إسلام
        </button>

        {/* Zone 2: Clean Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
          {(
            [
              { id: 'chat', label: 'المحادثة' },
              { id: 'memory', label: 'الذاكرة' },
              { id: 'notes_goals', label: 'الملاحظات والأهداف' },
              { id: 'privacy', label: 'الخصوصية والأندرويد' },
            ] as const
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === nav.id
                  ? 'border-sky-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <PWAInstallButton compact />
        </div>
      </header>

      {/* Error Banner */}
      {errorBanner && (
        <div
          role="alert"
          className="mx-4 mt-2 px-4 py-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-3 shrink-0"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="إغلاق التنبيه"
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto lg:px-8 lg:py-4 pb-16 lg:pb-4 grid grid-cols-1 lg:grid-cols-12 lg:gap-6 overflow-hidden">
        {/* 3D Avatar Stage (Always visible on Desktop; visible in Chat view on Mobile) */}
        <section
          className={`${
            activeTab === 'chat' ? 'flex' : 'hidden lg:flex'
          } lg:col-span-5 flex-col relative rounded-none lg:rounded-3xl bg-[radial-gradient(ellipse_at_center,_rgba(59,130,246,0.14)_0%,_rgba(139,92,246,0.08)_38%,_rgba(5,7,14,1)_75%)] lg:border lg:border-slate-800/80 overflow-hidden h-[34dvh] min-h-[215px] max-h-[300px] lg:max-h-none lg:h-full shrink-0`}
        >
          {/* Isolated WebGL Canvas Mount */}
          <div className="flex-1 min-h-0 w-full">
            <Avatar3D
              state={assistantState}
              audioLevelRef={voice.audioLevelRef}
              onTapAvatar={() => {
                if (assistantState === 'speaking') voice.stopSpeaking();
                else void voice.startMicCapture();
              }}
            />
          </div>

          {/* Clean State Caption + Voice Dock (No backdrop-filter over WebGL!) */}
          <div className="px-4 py-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2 bg-[#070B16]/95 border-t border-slate-800/80">
            <div className="flex items-center gap-2 text-xs font-medium text-sky-200">
              {assistantState === 'speaking' ? (
                <Volume2 className="w-4 h-4 text-purple-400 shrink-0" />
              ) : assistantState === 'live' ? (
                <Radio className="w-4 h-4 text-sky-400 shrink-0" />
              ) : (
                <Mic className="w-4 h-4 text-sky-400 shrink-0" />
              )}
              <span>{STATE_LABELS[assistantState]}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updatePrivacy({ wakeWordEnabled: !privacy.wakeWordEnabled })
                }
                aria-pressed={privacy.wakeWordEnabled}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  privacy.wakeWordEnabled
                    ? 'bg-sky-500/20 border border-sky-400/50 text-sky-200'
                    : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Ear className="w-3.5 h-3.5" />
                <span>«يا مستر إسلام»</span>
              </button>

              <button
                type="button"
                onClick={() => void voice.startMicCapture()}
                aria-label={voice.isRecordingMic ? 'إيقاف التحدث' : 'تحدث الآن'}
                className={`hidden lg:inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  voice.isRecordingMic
                    ? 'bg-rose-600 text-white'
                    : 'bg-gradient-to-l from-blue-600 to-purple-600 text-white hover:brightness-110'
                }`}
              >
                {voice.isRecordingMic ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    <span>إيقاف</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    <span>تحدث</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Active Workspace Panel */}
        <section className="flex-1 min-h-0 lg:col-span-7 flex flex-col bg-[#070B16] lg:rounded-3xl lg:border lg:border-slate-800/80 overflow-hidden">
          {activeTab === 'chat' && (
            <ChatPanel
              messages={messages}
              assistantState={assistantState}
              interimTranscript={voice.interimTranscript}
              isRecordingMic={voice.isRecordingMic}
              isLiveActive={voice.isLiveActive}
              incognitoMode={privacy.incognitoMode}
              onSendMessage={(text) => void voiceRef(text, false)}
              onToggleMic={() => void voice.startMicCapture()}
              onToggleLive={() => void voice.startLiveSession()}
              onStopSpeaking={() => voice.stopSpeaking()}
              onReplayVoice={(text) => void voice.speakArabic(text)}
              onApproveMemory={handleApproveSuggestion}
              onDismissMemory={handleDismissSuggestion}
            />
          )}

          {activeTab === 'memory' && (
            <MemoryPanel
              mode="memory"
              items={items}
              onAdd={addMemoryItem}
              onUpdate={updateMemoryItem}
              onDelete={deleteMemoryItem}
            />
          )}

          {activeTab === 'notes_goals' && (
            <MemoryPanel
              mode="notes_goals"
              items={items}
              onAdd={addMemoryItem}
              onUpdate={updateMemoryItem}
              onDelete={deleteMemoryItem}
            />
          )}

          {activeTab === 'privacy' && (
            <PrivacyAndAndroidPanel
              settings={privacy}
              items={items}
              wakeStatus={voice.wakeStatus}
              onUpdateSettings={updatePrivacy}
              onImportItems={(imported) => {
                setItems((prev) => {
                  const existingIds = new Set(prev.map((i) => i.id));
                  const merged = [...prev];
                  for (const item of imported) {
                    if (!existingIds.has(item.id)) merged.push(item);
                  }
                  return merged;
                });
              }}
              onClearChat={() => {
                setMessages([]);
                clearChatHistoryStorage();
              }}
              onWipeAllData={() => {
                clearAllUserData();
                setItems([]);
                setMessages([]);
              }}
            />
          )}
        </section>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (64px height, thumb-friendly 44px+ hitboxes) */}
      <nav
        aria-label="التنقل الرئيسي"
        className="lg:hidden fixed bottom-0 left-0 right-0 h-16 bg-[#070B16]/95 border-t border-slate-800/90 grid grid-cols-4 items-center z-40"
      >
        {(
          [
            { id: 'chat', label: 'المحادثة', icon: MessageSquare },
            { id: 'memory', label: 'الذاكرة', icon: Brain },
            { id: 'notes_goals', label: 'الأهداف', icon: ListChecks },
            { id: 'privacy', label: 'الخصوصية', icon: Shield },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                isActive ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
