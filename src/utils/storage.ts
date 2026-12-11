import type {
  BackupPayload,
  ChatMessage,
  MemoryCategory,
  MemoryItem,
  PrivacySettings,
} from '../types/assistant';

const ITEMS_KEY = 'mr_islam_memory_items_v1';
const CHAT_KEY = 'mr_islam_chat_history_v1';
const PRIVACY_KEY = 'mr_islam_privacy_settings_v1';

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  useMemoryInChat: true,
  requireExplicitApproval: true,
  persistChatHistory: true,
  incognitoMode: false,
  autoSpeakReplies: true,
  voiceName: 'Charon',
  wakeWordEnabled: false,
  pinCode: null,
};

export function loadPrivacySettings(): PrivacySettings {
  try {
    const raw = localStorage.getItem(PRIVACY_KEY);
    if (!raw) return DEFAULT_PRIVACY_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PrivacySettings>;
    return { ...DEFAULT_PRIVACY_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_PRIVACY_SETTINGS;
  }
}

export function savePrivacySettings(settings: PrivacySettings): void {
  try {
    localStorage.setItem(PRIVACY_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadMemoryItems(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MemoryItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMemoryItems(items: MemoryItem[]): void {
  try {
    localStorage.setItem(ITEMS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadChatHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: ChatMessage[]): void {
  try {
    localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-80)));
  } catch {
    // ignore
  }
}

export function clearChatHistoryStorage(): void {
  try {
    localStorage.removeItem(CHAT_KEY);
  } catch {
    // ignore
  }
}

export function clearAllUserData(): void {
  try {
    localStorage.removeItem(ITEMS_KEY);
    localStorage.removeItem(CHAT_KEY);
    localStorage.removeItem(PRIVACY_KEY);
  } catch {
    // ignore
  }
}

export function exportUserBackup(
  items: MemoryItem[],
  privacy: PrivacySettings
): string {
  const { pinCode: _pin, ...safePrivacy } = privacy;
  const payload: BackupPayload = {
    version: 1,
    exportedAt: Date.now(),
    items,
    privacy: safePrivacy,
  };
  return JSON.stringify(payload, null, 2);
}

export function normalizeArabic(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractWakeWordCommand(transcript: string): {
  triggered: boolean;
  command: string;
} {
  const norm = normalizeArabic(transcript);
  const patterns = [
    /(?:يا\s+)?مستر\s+اسلام(?:\s+(.*))?/,
    /(?:يا\s+)?استاذ\s+اسلام(?:\s+(.*))?/,
    /(?:hey\s+)?(?:mr|mister)\s+islam(?:\s+(.*))?/,
  ];

  for (const regex of patterns) {
    const match = norm.match(regex);
    if (match) {
      return {
        triggered: true,
        command: (match[1] || '').trim(),
      };
    }
  }
  return { triggered: false, command: '' };
}

export const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  memory: 'ذاكرة شخصية',
  preference: 'تفضيل',
  note: 'ملاحظة',
  goal: 'هدف',
};

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
