export type AssistantState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'live';

export type MemoryCategory = 'memory' | 'note' | 'goal' | 'preference';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  completed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SuggestedMemory {
  tempId: string;
  category: MemoryCategory;
  title: string;
  content: string;
  status: 'pending' | 'saved' | 'dismissed';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  suggestions?: SuggestedMemory[];
  isVoice?: boolean;
}

export type VoiceOption = 'Charon' | 'Fenrir' | 'Puck' | 'Kore' | 'Zephyr';

export interface PrivacySettings {
  useMemoryInChat: boolean;
  requireExplicitApproval: boolean;
  persistChatHistory: boolean;
  incognitoMode: boolean;
  autoSpeakReplies: boolean;
  voiceName: VoiceOption;
  wakeWordEnabled: boolean;
  pinCode: string | null;
}

export type ActiveTab = 'chat' | 'memory' | 'notes_goals' | 'privacy';

export interface BackupPayload {
  version: number;
  exportedAt: number;
  items: MemoryItem[];
  privacy: Omit<PrivacySettings, 'pinCode'>;
}
