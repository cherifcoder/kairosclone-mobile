/**
 * Kairos Clone Mobile — entraînement à l'oral avec agents IA gratuits.
 * Application React Native autonome : données locales (AsyncStorage),
 * agent IA local, possibilité de brancher un serveur / un LLM externe.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

let Voice: any = null;
let Tts: any = null;
try {
  Voice = require("@react-native-voice/voice").default;
} catch {
  Voice = null;
}
try {
  Tts = require("react-native-tts").default;
} catch {
  Tts = null;
}
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { catalog } from "./src/seed";
import { generateReply, makeDebrief, setAiConfig } from "./src/agent";
import { analyzePractice } from "./src/feedback";
import { loadState, saveState, type AppState, type LocalConversation } from "./src/storage";
import type { ChatMessage, PracticeSession } from "./src/types";

type Tab = "home" | "train" | "chat" | "programs" | "progress" | "profile";

const C = {
  bg: "#0b0d17",
  card: "#161a2e",
  card2: "#1c2138",
  border: "#2a3050",
  text: "#f3f5ff",
  muted: "#a2a9c8",
  accent: "#8b7dff",
  green: "#22d3a6",
  danger: "#ff5f7e",
  warning: "#ffc857",
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function pad2(value: number) {
  return value < 10 ? `0${value}` : String(value);
}

function formatDate(iso: string) {
  const date = new Date(iso);
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function Card({ children, style }: { children: React.ReactNode; style?: any }) {
  return <View style={[s.card, style]}>{children}</View>;
}

function Btn({
  title,
  onPress,
  variant = "primary",
  disabled,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  small?: boolean;
}) {
  const bg = variant === "primary" ? C.accent : variant === "danger" ? C.danger : C.card2;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[s.btn, { backgroundColor: bg }, small && s.btnSmall, disabled && s.btnDisabled]}
    >
      <Text style={[s.btnText, variant === "danger" && { color: "#fff" }]}>{title}</Text>
    </TouchableOpacity>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.mutedSmall}>{label}</Text>
    </View>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <View style={s.progressTrack}>
      <View style={[s.progressFill, { width: `${Math.max(0, Math.min(100, value))}%` }]} />
    </View>
  );
}

/* ---------------- Écran Accueil ---------------- */

function HomeScreen({ state, go }: { state: AppState; go: (tab: Tab) => void }) {
  const sessions = state.sessions;
  const average = sessions.length ? Math.round(sessions.reduce((a, x) => a + x.score, 0) / sessions.length) : 0;
  const minutes = Math.round(sessions.reduce((a, x) => a + x.metrics.durationMs, 0) / 60000);
  const suggestion = catalog.exercises[new Date().getDate() % catalog.exercises.length];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>Bonjour {state.profile.name} 👋</Text>
      <Text style={s.subtitle}>Entraînez votre voix, quelques minutes par jour.</Text>

      <Card style={s.streakCard}>
        <Text style={s.streak}>🔥 {state.profile.streak} jour{state.profile.streak > 1 ? "s" : ""} de suite</Text>
        <Text style={s.mutedSmall}>Une séance par jour suffit pour garder le rythme.</Text>
      </Card>

      <View style={s.statsRow}>
        <Stat value={sessions.length} label="Séances" />
        <Stat value={`${minutes} min`} label="Parole" />
        <Stat value={average || "—"} label="Score moyen" />
      </View>

      <Text style={s.h2}>Séance du jour</Text>
      <Card>
        <Text style={s.itemIcon}>{suggestion.icon}</Text>
        <Text style={s.h3}>{suggestion.title}</Text>
        <Text style={s.muted}>{suggestion.prompt}</Text>
        <View style={{ height: 12 }} />
        <Btn title="Lancer l'exercice" onPress={() => go("train")} />
      </Card>

      <Text style={s.h2}>Accès rapide</Text>
      <View style={s.quickGrid}>
        <TouchableOpacity style={s.quick} onPress={() => go("train")}>
          <Text style={s.itemIcon}>🎙️</Text><Text style={s.quickText}>Entraînement</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.quick} onPress={() => go("chat")}>
          <Text style={s.itemIcon}>💬</Text><Text style={s.quickText}>Conversation IA</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.quick} onPress={() => go("programs")}>
          <Text style={s.itemIcon}>🗓️</Text><Text style={s.quickText}>Programmes</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.quick} onPress={() => go("progress")}>
          <Text style={s.itemIcon}>📈</Text><Text style={s.quickText}>Progrès</Text>
        </TouchableOpacity>
      </View>

      {sessions.length > 0 && (
        <>
          <Text style={s.h2}>Dernières séances</Text>
          {sessions.slice(0, 3).map((session) => (
            <Card key={session.id} style={s.listItem}>
              <Text style={s.h3}>{session.title}</Text>
              <Text style={s.mutedSmall}>
                {session.metrics.wordCount} mots · {session.metrics.wordsPerMinute} mots/min · score {session.score}
              </Text>
            </Card>
          ))}
        </>
      )}
      <Text style={s.footnote}>Les analyses sont indicatives et ne posent aucun diagnostic.</Text>
    </ScrollView>
  );
}

/* ---------------- Écran Entraînement ---------------- */

function TrainScreen({ state, setState }: { state: AppState; setState: React.Dispatch<React.SetStateAction<AppState>> }) {
  const [exerciseId, setExerciseId] = useState(catalog.exercises[0].id);
  const [themeId, setThemeId] = useState("");
  const [goal, setGoal] = useState("");
  const [transcript, setTranscript] = useState("");
  const [duration, setDuration] = useState("60");
  const [analysis, setAnalysis] = useState<ReturnType<typeof analyzePractice> | null>(null);
  const [busy, setBusy] = useState(false);

  const exercise = catalog.exercises.find((e) => e.id === exerciseId);
  const theme = catalog.themes.find((t) => t.id === themeId);
  const prompt = theme ? theme.prompts[0] : exercise?.prompt || "Parlez librement sur le sujet de votre choix.";

  function analyze() {
    setBusy(true);
    const result = analyzePractice({
      transcript,
      durationMs: Math.max(5, Number(duration) || 60) * 1000,
      goal,
      segments: [],
    });
    const session: PracticeSession = {
      id: uid(),
      userId: "local",
      title: theme ? `Thème : ${theme.title}` : exercise?.title || "Séance libre",
      mode: exercise?.kind || "libre",
      topicId: theme?.id,
      transcript,
      metrics: result.metrics,
      score: result.score,
      feedback: result.feedback,
      createdAt: new Date().toISOString(),
    };
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    setState((current) => {
      const streak = current.profile.lastPracticeDate === today
        ? current.profile.streak
        : current.profile.lastPracticeDate === yesterday ? current.profile.streak + 1 : 1;
      return {
        ...current,
        sessions: [session, ...current.sessions].slice(0, 200),
        profile: { ...current.profile, streak, lastPracticeDate: today },
      };
    });
    setAnalysis(result);
    setBusy(false);
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>Entraînement vocal</Text>
      <Text style={s.subtitle}>Écrivez ce que vous avez dit à voix haute pour recevoir un retour immédiat.</Text>

      <Text style={s.h2}>1. Exercice</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {catalog.exercises.map((item) => (
          <Chip key={item.id} label={`${item.icon} ${item.title}`} active={exerciseId === item.id} onPress={() => setExerciseId(item.id)} />
        ))}
      </ScrollView>

      <Text style={s.h2}>2. Thème (optionnel)</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Chip label="Aucun" active={!themeId} onPress={() => setThemeId("")} />
        {catalog.themes.map((item) => (
          <Chip key={item.id} label={item.title} active={themeId === item.id} onPress={() => setThemeId(item.id)} />
        ))}
      </ScrollView>

      <Text style={s.h2}>3. Objectif</Text>
      <View style={s.chipWrap}>
        {["", "zero-euh", "débit", "clarté"].map((item) => (
          <Chip
            key={item || "libre"}
            label={item === "" ? "Libre" : item === "zero-euh" ? "🚫 Zéro euh" : item}
            active={goal === item}
            onPress={() => setGoal(item)}
          />
        ))}
      </View>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.h3}>Consigne</Text>
        <Text style={s.muted}>{prompt}</Text>
      </Card>

      <Text style={s.h2}>4. Votre texte</Text>
      <TextInput
        style={s.textArea}
        multiline
        value={transcript}
        onChangeText={setTranscript}
        placeholder="Saisissez ici votre phrase ou votre réponse…"
        placeholderTextColor={C.muted}
      />
      <Text style={s.h2}>Durée (secondes)</Text>
      <TextInput style={s.input} keyboardType="numeric" value={duration} onChangeText={setDuration} />
      <View style={{ height: 14 }} />
      <Btn title={busy ? "Analyse…" : "Analyser ma séance"} onPress={analyze} disabled={busy || !transcript.trim()} />

      {analysis && (
        <Card style={{ marginTop: 18 }}>
          <Text style={s.h3}>Votre score : {analysis.score}/100</Text>
          <ProgressBar value={analysis.score} />
          <View style={s.metricsGrid}>
            <Stat value={analysis.metrics.wordsPerMinute} label="mots/min" />
            <Stat value={analysis.metrics.wordCount} label="mots" />
            <Stat value={analysis.metrics.fillers.length} label="hésitations" />
            <Stat value={analysis.metrics.pauseCount} label="pauses" />
          </View>
          <Text style={s.h3}>Retour de l'agent</Text>
          {analysis.feedback.map((item, index) => (
            <Text key={index} style={s.feedback}>• {item}</Text>
          ))}
        </Card>
      )}
      <Text style={s.footnote}>La séance est enregistrée automatiquement dans votre appareil.</Text>
    </ScrollView>
  );
}

/* ---------------- Écran Conversation ---------------- */

function ChatScreen({ state, setState }: { state: AppState; setState: React.Dispatch<React.SetStateAction<AppState>> }) {
  const [sceneId, setSceneId] = useState(catalog.scenes[0].id);
  const [personaId, setPersonaId] = useState(catalog.personas[0].id);
  const [topicId, setTopicId] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(180);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const scrollRef = useRef<any>(null);
  const voiceTextRef = useRef("");
  const sendRef = useRef<(text?: string) => void>(() => {});
  const voiceModeRef = useRef(false);

  const active = state.conversations.find((c) => c.status === "active") || null;
  const scene = catalog.scenes.find((x) => x.id === (active?.sceneId || sceneId)) || catalog.scenes[0];
  const persona = catalog.personas.find((x) => x.id === (active?.personaId || personaId)) || catalog.personas[0];

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      setSeconds((current) => {
        if (current <= 1) {
          clearInterval(timer);
          finish(true);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  useEffect(() => {
    if (!Tts) return;
    Tts.setDefaultLanguage("fr-FR").catch(() => {});
    Tts.setDefaultRate(0.5, true).catch(() => {});
    const onFinish = () => setSpeaking(false);
    const onCancel = () => setSpeaking(false);
    Tts.addEventListener("tts-finish", onFinish);
    Tts.addEventListener("tts-cancel", onCancel);
    return () => {
      try { Tts.removeEventListener("tts-finish", onFinish); } catch {}
      try { Tts.removeEventListener("tts-cancel", onCancel); } catch {}
      try { Tts.stop(); } catch {}
    };
  }, []);

  useEffect(() => {
    if (!Voice) return;
    Voice.onSpeechStart = () => setListening(true);
    Voice.onSpeechEnd = () => {
      setListening(false);
      if (voiceModeRef.current) {
        setTimeout(() => {
          const text = voiceTextRef.current.trim();
          if (text) sendRef.current(text);
        }, 350);
      }
    };
    Voice.onSpeechError = () => setListening(false);
    Voice.onSpeechResults = (e: any) => {
      const text = String(e?.value?.[0] || "").trim();
      if (text) {
        voiceTextRef.current = text;
        setInput(text);
      }
    };
    return () => {
      try { Voice.destroy().then(Voice.removeAllListeners); } catch {}
    };
  }, []);

  async function startListening() {
    if (!Voice) {
      Alert.alert("Voix indisponible", "Installez la dernière version de l'app ou utilisez le clavier.");
      return;
    }
    try {
      if (Platform.OS === "android") {
        const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert("Microphone", "Autorisez le micro pour utiliser la conversation vocale.");
          return;
        }
      }
      try { Tts?.stop(); } catch {}
      setSpeaking(false);
      voiceTextRef.current = "";
      setInput("");
      await Voice.start("fr-FR");
      setListening(true);
    } catch {
      setListening(false);
      Alert.alert("Voix", "Impossible de démarrer la reconnaissance vocale.");
    }
  }

  async function stopListening(autoSend = true) {
    try { await Voice.stop(); } catch {}
    setListening(false);
    if (autoSend) {
      setTimeout(() => {
        const text = voiceTextRef.current.trim();
        if (text) void send(text);
      }, 300);
    }
  }

  function speak(text: string) {
    if (!Tts) return;
    try {
      setSpeaking(true);
      Tts.stop();
      Tts.setDefaultLanguage("fr-FR");
      Tts.speak(text);
    } catch {
      setSpeaking(false);
    }
  }

  function start() {
    const topic = catalog.themes.find((t) => t.id === topicId);
    const conversation: LocalConversation = {
      id: uid(),
      sceneId,
      personaId,
      topicId: topic?.id,
      status: "active",
      startedAt: new Date().toISOString(),
      messages: [{
        role: "assistant",
        text: topic ? `${scene.starter} Parlons de « ${topic.title} ».` : scene.starter,
        at: new Date().toISOString(),
      }],
    };
    setState((current) => ({ ...current, conversations: [conversation, ...current.conversations].slice(0, 50) }));
    setSeconds(180);
  }

  function patchConversation(id: string, patch: Partial<LocalConversation>) {
    setState((current) => ({
      ...current,
      conversations: current.conversations.map((c) => c.id === id ? { ...c, ...patch } : c),
    }));
  }

  async function send(override?: string) {
    const text = String(override ?? input).trim();
    if (!active || busy || !text) return;
    if (override === undefined) setInput("");
    voiceTextRef.current = "";
    setBusy(true);
    const messages: ChatMessage[] = [...active.messages, { role: "user" as const, text, at: new Date().toISOString() }];
    patchConversation(active.id, { messages });
    const reply = await generateReply({ scene, persona, history: messages, userText: text, topics: state.profile.topics });
    const withReply: ChatMessage[] = [...messages, { role: "assistant" as const, text: reply.text, at: new Date().toISOString() }];
    patchConversation(active.id, { messages: withReply });
    setBusy(false);
    if (voiceMode) speak(reply.text);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }
  sendRef.current = send;
  voiceModeRef.current = voiceMode;

  function interrupt() {
    if (!active) return;
    patchConversation(active.id, {
      messages: [...active.messages, { role: "assistant", text: "D'accord, je m'arrête là. À vous de parler.", at: new Date().toISOString() }],
    });
  }

  function finish(auto = false) {
    if (!active) return;
    try { Voice?.stop(); } catch {}
    try { Tts?.stop(); } catch {}
    setListening(false);
    setSpeaking(false);
    const fillers = active.messages
      .filter((m) => m.role === "user")
      .reduce<string[]>((acc, m) => acc.concat(m.text.toLowerCase().match(/\b(euh|du coup|en fait|alors|hm)\b/g) || []), []);
    patchConversation(active.id, {
      status: "finished",
      endedAt: new Date().toISOString(),
      debrief: makeDebrief(active.messages, fillers),
    });
    if (!auto) Alert.alert("Conversation terminée", "Votre débrief est disponible ci-dessous.");
  }

  return (
    <View style={s.screen}>
      {!active ? (
        <ScrollView contentContainerStyle={s.content}>
          <Text style={s.h1}>Conversation IA</Text>
          <Text style={s.subtitle}>Choisissez une scène et un caractère, puis parlez ou écrivez.</Text>

          <Text style={s.h2}>Scène</Text>
          <View style={s.chipWrap}>
            {catalog.scenes.map((item) => (
              <Chip key={item.id} label={`${item.icon} ${item.title}`} active={sceneId === item.id} onPress={() => setSceneId(item.id)} />
            ))}
          </View>

          <Text style={s.h2}>Caractère</Text>
          <View style={s.chipWrap}>
            {catalog.personas.map((item) => (
              <Chip key={item.id} label={`${item.icon} ${item.title}`} active={personaId === item.id} onPress={() => setPersonaId(item.id)} />
            ))}
          </View>

          <Text style={s.h2}>Thème</Text>
          <View style={s.chipWrap}>
            <Chip label="Aucun" active={!topicId} onPress={() => setTopicId("")} />
            {catalog.themes.slice(0, 12).map((item) => (
              <Chip key={item.id} label={item.title} active={topicId === item.id} onPress={() => setTopicId(item.id)} />
            ))}
          </View>

          <Card style={{ marginTop: 14 }}>
            <Text style={s.muted}>{scene.description} Interlocuteur {persona.tone}.</Text>
          </Card>
          <View style={{ height: 14 }} />
          <Btn title="Démarrer la conversation" onPress={start} />
          <Text style={s.footnote}>Agent local gratuit par défaut. Activez le mode vocal dans la conversation pour parler avec l'IA. Ajoutez une clé dans Profil pour une IA en ligne.</Text>
        </ScrollView>
      ) : (
        <>
          <View style={s.chatHeader}>
            <View style={{ flex: 1 }}>
              <Text style={s.h3}>{scene.icon} {scene.title}</Text>
              <Text style={s.mutedSmall}>
                {persona.icon} {persona.title} · ⏱ {pad2(Math.floor(seconds / 60))}:{pad2(seconds % 60)} · {state.ai.apiKey ? "IA en ligne" : "IA locale"}
              </Text>
            </View>
            <View style={{ gap: 6, alignItems: "flex-end" }}>
              <TouchableOpacity onPress={() => setVoiceMode((v) => !v)} style={[s.voiceToggle, voiceMode && s.voiceToggleActive]}>
                <Text style={s.voiceToggleText}>{voiceMode ? "🎙 Vocal ON" : "🎙 Vocal"}</Text>
              </TouchableOpacity>
              <Btn title="Interrompre" variant="ghost" small onPress={interrupt} />
            </View>
          </View>

          <ScrollView ref={scrollRef} style={s.chatList} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
            {active.messages.map((message, index) => (
              <View key={index} style={[s.msg, message.role === "user" ? s.msgUser : s.msgAssistant]}>
                <Text style={s.msgText}>{message.text}</Text>
              </View>
            ))}
            {active.status === "finished" && active.debrief && (
              <Card style={{ marginTop: 12 }}>
                <Text style={s.h3}>Débrief</Text>
                {active.debrief.map((item, index) => <Text key={index} style={s.feedback}>• {item}</Text>)}
              </Card>
            )}
          </ScrollView>

          {active.status === "active" ? (
            <View>
              {(listening || speaking) && (
                <Text style={s.voiceStatus}>{listening ? "🎤 Écoute en cours… touchez le micro pour envoyer" : "🔊 L'IA répond à voix haute…"}</Text>
              )}
              <View style={s.compose}>
                {voiceMode && (
                  <TouchableOpacity
                    onPress={() => (listening ? void stopListening(true) : void startListening())}
                    style={[s.micBtn, listening && s.micBtnActive]}
                  >
                    <Text style={s.micBtnText}>{listening ? "⏹" : "🎤"}</Text>
                  </TouchableOpacity>
                )}
                <TextInput
                  style={[s.input, s.composeInput]}
                  value={input}
                  onChangeText={setInput}
                  placeholder={listening ? "Je vous écoute…" : "Votre message…"}
                  placeholderTextColor={C.muted}
                  multiline
                />
                <TouchableOpacity
                  onPress={() => void send()}
                  disabled={busy || !input.trim()}
                  style={[s.sendBtn, (busy || !input.trim()) && s.btnDisabled]}
                >
                  <Text style={s.sendBtnText}>{busy ? "…" : "➤"}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => finish()} style={s.endBtn}>
                  <Text style={s.endBtnText}>Finir</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={s.compose}>
              <Btn
                title="Nouvelle conversation"
                onPress={() => {
                  setState((current) => ({
                    ...current,
                    conversations: current.conversations.map((c) => ({ ...c, status: "finished" as const })),
                  }));
                  setInput("");
                }}
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}

/* ---------------- Écran Programmes ---------------- */

function ProgramsScreen({ go }: { go: (tab: Tab) => void }) {
  const [open, setOpen] = useState<string | null>(catalog.programs[0].id);
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>Programmes</Text>
      <Text style={s.subtitle}>Un jour, une séance courte et progressive.</Text>
      {catalog.programs.map((program) => (
        <Card key={program.id} style={{ marginBottom: 14 }}>
          <TouchableOpacity onPress={() => setOpen(open === program.id ? null : program.id)}>
            <Text style={s.h3}>{program.icon} {program.title}</Text>
            <Text style={s.mutedSmall}>{program.duration} · {program.days.length} jours</Text>
            <Text style={s.muted}>{program.description}</Text>
          </TouchableOpacity>
          {open === program.id && (
            <View style={{ marginTop: 10 }}>
              {program.days.map((day) => (
                <View key={day.day} style={s.day}>
                  <Text style={s.dayNum}>J{day.day}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.h3}>{day.title}</Text>
                    <Text style={s.mutedSmall}>{day.task}</Text>
                  </View>
                  <Btn title="Faire" small onPress={() => go("train")} />
                </View>
              ))}
            </View>
          )}
        </Card>
      ))}
    </ScrollView>
  );
}

/* ---------------- Écran Progrès ---------------- */

function ProgressScreen({ state, setState }: { state: AppState; setState: React.Dispatch<React.SetStateAction<AppState>> }) {
  const sessions = state.sessions;
  const average = sessions.length ? Math.round(sessions.reduce((a, x) => a + x.score, 0) / sessions.length) : 0;
  const best = sessions.length ? Math.max(...sessions.map((x) => x.score)) : 0;
  const chart = sessions.slice(0, 10).reverse();

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>Vos progrès</Text>
      <Text style={s.subtitle}>Comparez vos essais et suivez votre régularité.</Text>

      <View style={s.statsRow}>
        <Stat value={sessions.length} label="Séances" />
        <Stat value={average || "—"} label="Moyenne" />
        <Stat value={best || "—"} label="Meilleur" />
      </View>

      <Card>
        <Text style={s.h2}>Évolution</Text>
        <View style={s.chart}>
          {chart.length === 0 && <Text style={s.muted}>Aucune donnée.</Text>}
          {chart.map((session) => (
            <View key={session.id} style={s.chartCol}>
              <View style={[s.chartBar, { height: `${Math.max(4, session.score)}%` }]} />
            </View>
          ))}
        </View>
      </Card>

      <Text style={s.h2}>Historique</Text>
      {sessions.length === 0 ? (
        <Card><Text style={s.muted}>Enregistrez une séance pour voir l'historique.</Text></Card>
      ) : sessions.map((session) => (
        <Card key={session.id} style={{ marginBottom: 10 }}>
          <Text style={s.h3}>{session.title}</Text>
          <Text style={s.mutedSmall}>
            {formatDate(session.createdAt)} · {session.metrics.wordCount} mots · {session.score}/100
          </Text>
          <Text style={s.muted}>{session.transcript}</Text>
          <View style={{ height: 8 }} />
          <Btn title="Supprimer" variant="ghost" small onPress={() => {
            setState((current) => ({ ...current, sessions: current.sessions.filter((x) => x.id !== session.id) }));
          }} />
        </Card>
      ))}
    </ScrollView>
  );
}

/* ---------------- Écran Profil ---------------- */

function ProfileScreen({ state, setState }: { state: AppState; setState: React.Dispatch<React.SetStateAction<AppState>> }) {
  const [server, setServer] = useState(state.serverUrl);
  const [apiKey, setApiKey] = useState(state.ai.apiKey);
  const [baseUrl, setBaseUrl] = useState(state.ai.baseUrl);
  const [model, setModel] = useState(state.ai.model);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState("");

  function patchProfile(patch: Partial<AppState["profile"]>) {
    setState((current) => ({ ...current, profile: { ...current.profile, ...patch } }));
  }

  async function testServer() {
    if (!server.trim()) { setTestResult("Renseignez une URL."); return; }
    setTesting(true);
    setTestResult("");
    try {
      const response = await fetch(`${server.replace(/\/$/, "")}/api/catalog`);
      setTestResult(response.ok ? "Serveur accessible ✅" : `Réponse HTTP ${response.status}`);
    } catch {
      setTestResult("Serveur inaccessible ❌");
    }
    setTesting(false);
    setState((current) => ({ ...current, serverUrl: server.trim(), ai: { apiKey, baseUrl, model } }));
    setAiConfig({ apiKey, baseUrl, model });
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>Mon profil</Text>
      <Text style={s.subtitle}>Vos préférences et vos données restent sur votre appareil.</Text>

      <Card>
        <Text style={s.h2}>Informations</Text>
        <TextInput style={s.input} value={state.profile.name} onChangeText={(name) => patchProfile({ name })} placeholder="Nom" />
        <View style={{ height: 12 }} />
        <Text style={s.mutedSmall}>Niveau</Text>
        <View style={s.chipWrap}>
          {(["débutant", "intermédiaire", "avancé"] as const).map((level) => (
            <Chip key={level} label={level} active={state.profile.level === level} onPress={() => patchProfile({ level })} />
          ))}
        </View>
        <View style={{ height: 12 }} />
        <Text style={s.mutedSmall}>Centres d'intérêt</Text>
        <View style={s.chipWrap}>
          {catalog.themes.slice(0, 16).map((theme) => {
            const active = state.profile.topics.includes(theme.id);
            return (
              <Chip
                key={theme.id}
                label={theme.title}
                active={active}
                onPress={() => patchProfile({
                  topics: active ? state.profile.topics.filter((x) => x !== theme.id) : [...state.profile.topics, theme.id].slice(0, 8),
                })}
              />
            );
          })}
        </View>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.h2}>Serveur (optionnel)</Text>
        <Text style={s.muted}>URL d'un backend Kairos Clone pour charger le catalogue depuis Internet.</Text>
        <TextInput style={s.input} value={server} onChangeText={setServer} placeholder="https://mon-serveur.example.com" autoCapitalize="none" />
        <View style={{ height: 10 }} />
        <Btn title={testing ? "Test…" : "Tester et enregistrer"} onPress={testServer} small />
        {testResult ? <Text style={s.feedback}>{testResult}</Text> : null}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.h2}>Agent IA externe (optionnel)</Text>
        <Text style={s.muted}>Laissez la clé vide pour utiliser l'agent local gratuit.</Text>
        <TextInput style={s.input} value={apiKey} onChangeText={setApiKey} placeholder="Clé API" autoCapitalize="none" secureTextEntry />
        <View style={{ height: 10 }} />
        <TextInput style={s.input} value={baseUrl} onChangeText={setBaseUrl} placeholder="https://api.openai.com/v1" autoCapitalize="none" />
        <View style={{ height: 10 }} />
        <TextInput style={s.input} value={model} onChangeText={setModel} placeholder="gpt-4o-mini" autoCapitalize="none" />
        <View style={{ height: 10 }} />
        <Btn title="Enregistrer la configuration IA" small onPress={() => {
          setState((current) => ({ ...current, ai: { apiKey, baseUrl, model } }));
          setAiConfig({ apiKey, baseUrl, model });
          Alert.alert("Configuration enregistrée");
        }} />
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.h2}>Données</Text>
        <Text style={s.mutedSmall}>{state.sessions.length} séances · {state.conversations.length} conversations</Text>
        <View style={{ height: 10 }} />
        <Btn title="Effacer toutes mes données" variant="danger" small onPress={() => {
          Alert.alert("Confirmation", "Supprimer toutes les données locales ?", [
            { text: "Annuler", style: "cancel" },
            { text: "Supprimer", style: "destructive", onPress: () => setState((current) => ({
              ...current,
              sessions: [],
              conversations: [],
              profile: { ...current.profile, streak: 0 },
            })) },
          ]);
        }} />
      </Card>
    </ScrollView>
  );
}

/* ---------------- Application ---------------- */

const tabs: Array<{ id: Tab; icon: string; label: string }> = [
  { id: "home", icon: "🏠", label: "Accueil" },
  { id: "train", icon: "🎙️", label: "Entraînement" },
  { id: "chat", icon: "💬", label: "Conversation" },
  { id: "programs", icon: "🗓️", label: "Programmes" },
  { id: "progress", icon: "📈", label: "Progrès" },
  { id: "profile", icon: "👤", label: "Profil" },
];

function AppContent() {
  const [state, setState] = useState<AppState>({
    profile: {
      name: "Orateur", level: "débutant", topics: [], goals: [], streak: 0,
      createdAt: new Date().toISOString(), audioRetention: false,
    },
    sessions: [], conversations: [], serverUrl: "",
    ai: { apiKey: "", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  });
  const [tab, setTab] = useState<Tab>("home");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadState().then((loaded) => {
      setState(loaded);
      setAiConfig(loaded.ai);
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (ready) void saveState(state);
  }, [state, ready]);

  const screen = useMemo(() => {
    switch (tab) {
      case "train": return <TrainScreen state={state} setState={setState} />;
      case "chat": return <ChatScreen state={state} setState={setState} />;
      case "programs": return <ProgramsScreen go={setTab} />;
      case "progress": return <ProgressScreen state={state} setState={setState} />;
      case "profile": return <ProfileScreen state={state} setState={setState} />;
      default: return <HomeScreen state={state} go={setTab} />;
    }
  }, [tab, state]);

  if (!ready) {
    return (
      <View style={[s.screen, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color={C.accent} />
        <Text style={s.muted}>Chargement…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={s.root}>
      <StatusBar barStyle="light-content" />
      <View style={s.header}>
        <Text style={s.brand}><Text style={{ color: C.accent }}>K</Text>airos <Text style={{ color: C.green }}>Clone</Text></Text>
        <Text style={s.mutedSmall}>{state.serverUrl ? "● serveur configuré" : "● mode local"}</Text>
      </View>
      {screen}
      <View style={s.tabbar}>
        {tabs.map((item) => (
          <TouchableOpacity key={item.id} style={[s.tab, tab === item.id && s.tabActive]} onPress={() => setTab(item.id)}>
            <Text style={s.tabIcon}>{item.icon}</Text>
            <Text style={[s.tabText, tab === item.id && s.tabTextActive]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: string | null }> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: any) {
    return { error: String(error?.message || error) };
  }

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={[s.root, { justifyContent: "center", padding: 24 }]}>
          <Text style={s.h1}>Une erreur est survenue</Text>
          <Text style={s.muted}>{this.state.error}</Text>
          <Text style={s.footnote}>Redémarrez l'application. Si le problème persiste, réinstallez la dernière version.</Text>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <AppContent />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 40 },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border,
  },
  brand: { color: C.text, fontSize: 18, fontWeight: "700" },
  h1: { color: C.text, fontSize: 28, fontWeight: "800", marginBottom: 4 },
  h2: { color: C.text, fontSize: 18, fontWeight: "700", marginTop: 20, marginBottom: 10 },
  h3: { color: C.text, fontSize: 16, fontWeight: "700", marginBottom: 4 },
  subtitle: { color: C.muted, fontSize: 14, marginBottom: 16 },
  muted: { color: C.muted, fontSize: 14, lineHeight: 20 },
  mutedSmall: { color: C.muted, fontSize: 12 },
  footnote: { color: C.muted, fontSize: 11, marginTop: 20, textAlign: "center" },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 16, marginBottom: 12 },
  streakCard: { backgroundColor: C.card2 },
  streak: { color: C.green, fontSize: 18, fontWeight: "700", marginBottom: 4 },
  statsRow: { flexDirection: "row", gap: 10, marginVertical: 12 },
  stat: { flex: 1, backgroundColor: C.card2, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.border },
  statValue: { color: C.text, fontSize: 22, fontWeight: "800" },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  quick: { width: "47%", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 14, alignItems: "center" },
  quickText: { color: C.text, fontSize: 13, textAlign: "center", marginTop: 4 },
  itemIcon: { fontSize: 28, marginBottom: 6 },
  listItem: { marginBottom: 8 },
  btn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12 },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card2, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12, marginRight: 8, marginBottom: 8 },
  chipActive: { backgroundColor: "rgba(139,125,255,0.25)", borderColor: C.accent },
  chipText: { color: C.muted, fontSize: 13 },
  chipTextActive: { color: C.text },
  chipWrap: { flexDirection: "row", flexWrap: "wrap" },
  input: { backgroundColor: C.card2, borderWidth: 1, borderColor: C.border, borderRadius: 12, color: C.text, padding: 12, fontSize: 14 },
  textArea: { backgroundColor: C.card2, borderWidth: 1, borderColor: C.border, borderRadius: 12, color: C.text, padding: 12, fontSize: 14, minHeight: 110, textAlignVertical: "top" },
  metricsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginVertical: 12 },
  feedback: { color: C.muted, fontSize: 13, lineHeight: 20, marginBottom: 4 },
  progressTrack: { height: 10, borderRadius: 5, backgroundColor: C.card2, overflow: "hidden", marginVertical: 8 },
  progressFill: { height: "100%", backgroundColor: C.accent },
  chatHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: C.border },
  chatList: { flex: 1 },
  msg: { maxWidth: "88%", borderRadius: 14, padding: 12, marginBottom: 10 },
  msgAssistant: { alignSelf: "flex-start", backgroundColor: C.card2, borderWidth: 1, borderColor: C.border },
  msgUser: { alignSelf: "flex-end", backgroundColor: C.accent },
  msgText: { color: C.text, fontSize: 14, lineHeight: 20 },
  compose: { flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.bg },
  composeInput: { flex: 1, minHeight: 44, maxHeight: 120, paddingTop: 10, paddingBottom: 10 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" },
  sendBtnText: { color: "#fff", fontSize: 18, fontWeight: "700" },
  endBtn: { height: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.danger, alignItems: "center", justifyContent: "center" },
  endBtnText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  voiceToggle: { borderWidth: 1, borderColor: C.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: C.card2 },
  voiceToggleActive: { borderColor: C.accent, backgroundColor: "rgba(139,125,255,0.25)" },
  voiceToggleText: { color: C.text, fontSize: 11 },
  micBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card2, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  micBtnActive: { backgroundColor: C.danger, borderColor: C.danger },
  micBtnText: { fontSize: 20 },
  voiceStatus: { color: C.accent, fontSize: 12, paddingHorizontal: 12, paddingTop: 8 },
  day: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card2, borderRadius: 10, padding: 10, marginBottom: 8 },
  dayNum: { color: C.green, fontWeight: "800", width: 34 },
  chart: { flexDirection: "row", alignItems: "flex-end", height: 150, marginTop: 10 },
  chartCol: { flex: 1, height: "100%", justifyContent: "flex-end", marginHorizontal: 2 },
  chartBar: { backgroundColor: C.accent, borderRadius: 4 },
  tabbar: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.border, backgroundColor: "#0e1120", paddingVertical: 6 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: 10 },
  tabActive: { backgroundColor: C.card2 },
  tabIcon: { fontSize: 18 },
  tabText: { color: C.muted, fontSize: 10, marginTop: 2 },
  tabTextActive: { color: C.accent },
});
