import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ChatMessage, PracticeSession } from "./types";

const KEY = "@kairosclone:state:v1";

export type LocalProfile = {
  name: string;
  level: "débutant" | "intermédiaire" | "avancé";
  topics: string[];
  goals: string[];
  streak: number;
  lastPracticeDate?: string;
  createdAt: string;
  audioRetention: boolean;
};

export type LocalConversation = {
  id: string;
  sceneId: string;
  personaId: string;
  topicId?: string;
  messages: ChatMessage[];
  status: "active" | "finished";
  startedAt: string;
  endedAt?: string;
  debrief?: string[];
};

export type AppState = {
  profile: LocalProfile;
  sessions: PracticeSession[];
  conversations: LocalConversation[];
  serverUrl: string;
  ai: { apiKey: string; baseUrl: string; model: string };
};

export function defaultState(): AppState {
  return {
    profile: {
      name: "Orateur",
      level: "débutant",
      topics: [],
      goals: [],
      streak: 0,
      createdAt: new Date().toISOString(),
      audioRetention: false,
    },
    sessions: [],
    conversations: [],
    serverUrl: "",
    ai: { apiKey: "", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  };
}

export async function loadState(): Promise<AppState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const base = defaultState();
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      ai: { ...base.ai, ...(parsed.ai || {}) },
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
    };
  } catch {
    return defaultState();
  }
}

export async function saveState(state: AppState): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // stockage indisponible : l'application continue en mémoire
  }
}
