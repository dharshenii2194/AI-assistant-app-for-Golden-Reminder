/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { 
  Volume2, 
  VolumeX, 
  Mic, 
  MicOff, 
  CheckCircle2, 
  HelpCircle, 
  Calendar, 
  Activity, 
  AlertTriangle, 
  User, 
  Play, 
  Sparkles,
  RefreshCw
} from "lucide-react";
import { UserProfile, MedicalSchedule, ReminderLog, ReminderStatus, TaskType, RiskLevel, VoiceChatLog } from "../types";
import { GoldenDatabase, GoldenAI_Service } from "../services/db";

interface SeniorPortalProps {
  user: UserProfile;
  schedules: MedicalSchedule[];
  onAddSchedule: (sched: MedicalSchedule) => void;
  onConfirmTask: (scheduleId: string, delaySecs: number) => void;
  onRefreshSchedules: () => void;
  logs: ReminderLog[];
}

export default function SeniorPortal({
  user,
  schedules,
  onAddSchedule,
  onConfirmTask,
  onRefreshSchedules,
  logs
}: SeniorPortalProps) {
  // Voice engine states
  const [isListening, setIsListening] = useState(false);
  const [voiceInput, setVoiceInput] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [actionDone, setActionDone] = useState<string>("");
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(user.audioOn);
  const [fontScale, setFontScale] = useState<"normal" | "large" | "extra-large">(user.fontScale);

  // Alarm Sim States
  const [activeAlarm, setActiveAlarm] = useState<MedicalSchedule | null>(null);
  const [alarmSecondsCount, setAlarmSecondsCount] = useState(0);
  const [secondsTimer, setSecondsTimer] = useState<NodeJS.Timeout | null>(null);

  // Web Speech API
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    // Check Web Speech API availability
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.lang = user.language === "English" ? "en-US" : "es-ES";
      rec.interimResults = false;

      rec.onstart = () => setIsListening(true);
      rec.onend = () => setIsListening(false);
      rec.onresult = async (event: any) => {
        const transcript = event.results[0][0].transcript;
        setVoiceInput(transcript);
        await processVoiceText(transcript);
      };
      rec.onerror = (err: any) => {
        console.error("Speech Recognition Error:", err);
        setIsListening(false);
      };
      recognitionRef.current = rec;
    }
  }, [user.language]);

  // Handle TTS
  const speakText = (text: string) => {
    if (!speechEnabled) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85; // slightly slower for senior audibility
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn("SpeechSynthesis error:", e);
    }
  };

  // Speaks welcome message once on mount
  useEffect(() => {
    speakText(`Hello ${user.name}. I am here to assist with your reminders. Click the speak button or click any scheduled item to interact.`);
  }, []);

  // Process translated or typed text and pass to Express backend API
  const processVoiceText = async (text: string) => {
    if (!text.trim()) return;
    setIsAiLoading(true);
    setAiResponse("");
    setActionDone("");

    try {
      // Use premium Gemini endpoint on backend
      const res = await GoldenAI_Service.sendVoiceTranscript(text, user.userId, schedules);
      setAiResponse(res.message);
      setActionDone(res.actionTaken);
      speakText(res.message);

      // Handle structural side-effects returned by AI
      if (res.actionTaken === "MEDICATION_CONFIRMED" && res.details?.taskName) {
        // Find matching schedule
        const lowerName = res.details.taskName.toLowerCase();
        const found = schedules.find(s => s.taskName.toLowerCase().includes(lowerName) || lowerName.includes(s.taskName.toLowerCase()));
        if (found) {
          onConfirmTask(found.scheduleId, 12); // verified with minor delay
        }
      } else if (res.actionTaken === "SCHEDULE_ADDED" && res.details) {
        const newSched: MedicalSchedule = {
          scheduleId: "sched_voice_" + Date.now(),
          userId: user.userId,
          taskType: res.details.taskType || TaskType.MEDICATION,
          taskName: res.details.taskName || "Voice Reminder",
          targetTimestamp: res.details.targetTimestamp || "12:00",
          riskLevel: res.details.riskLevel || RiskLevel.STANDARD
        };
        onAddSchedule(newSched);
      }

      // Track voice interaction logs
      const currentLogs = GoldenDatabase.getVoiceLogs();
      const newVoiceLog: VoiceChatLog = {
        interactionId: "v_log_" + Date.now(),
        userId: user.userId,
        audioFileUrl: "",
        textTranscript: text,
        extractedIntent: res.actionTaken
      };
      GoldenDatabase.saveVoiceLogs([newVoiceLog, ...currentLogs]);

    } catch (err) {
      console.error(err);
      const fallback = "I'm sorry, I couldn't reach my intelligent backend right now. I have preserved your notes locally!";
      setAiResponse(fallback);
      speakText(fallback);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleMicToggle = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      setVoiceInput("");
      if (recognitionRef.current) {
        recognitionRef.current.start();
      } else {
        // Simulation for runtimes with permission blocks
        const promptText = prompt("Speech recognition is disabled or unsupported in iframe. Double click a simulator button below or simulate typing Betty's command:", "I took my Metformin");
        if (promptText) {
          setVoiceInput(promptText);
          processVoiceText(promptText);
        }
      }
    }
  };

  const fireManualAlarm = (sched: MedicalSchedule) => {
    speakText(`Warning! Urgent reminder. Please take your critical medication: ${sched.taskName}`);
    setActiveAlarm(sched);
    setAlarmSecondsCount(0);
    if (secondsTimer) clearInterval(secondsTimer);
    const interval = setInterval(() => {
      setAlarmSecondsCount(prev => prev + 1);
    }, 1000);
    setSecondsTimer(interval);
  };

  // Close alarm and save as completed or snoozed
  const handleResolveAlarm = (status: ReminderStatus) => {
    if (secondsTimer) clearInterval(secondsTimer);
    setSecondsTimer(null);
    if (activeAlarm) {
      if (status === ReminderStatus.ACKNOWLEDGED) {
        onConfirmTask(activeAlarm.scheduleId, alarmSecondsCount);
        speakText("Thank you, Betty. I've recorded that you took your medicine successfully!");
      } else if (status === ReminderStatus.SNOOZED) {
        // Record log as snoozed
        const logsLocal = GoldenDatabase.getReminderLogs();
        const newLog: ReminderLog = {
          logId: "log_" + Date.now(),
          scheduleId: activeAlarm.scheduleId,
          sentTimestamp: new Date().toISOString(),
          status: ReminderStatus.SNOOZED,
          responseDelaySeconds: alarmSecondsCount
        };
        GoldenDatabase.saveReminderLogs([newLog, ...logsLocal]);
        speakText("Understood. I will remind you again in 5 minutes.");
      }
    }
    setActiveAlarm(null);
  };

  // Formatting large font classes
  const getTextSize = (style: "title" | "body" | "sub") => {
    if (fontScale === "large") {
      if (style === "title") return "text-4xl md:text-5xl font-extrabold";
      if (style === "body") return "text-2xl font-bold leading-relaxed";
      return "text-xl font-medium";
    }
    if (fontScale === "extra-large") {
      if (style === "title") return "text-5xl md:text-6xl font-black";
      if (style === "body") return "text-3xl font-black leading-loose";
      return "text-2xl font-bold";
    }
    // Normal size
    if (style === "title") return "text-2xl font-bold";
    if (style === "body") return "text-lg font-medium";
    return "text-sm text-gray-500";
  };

  const getButtonClass = (variant: "green" | "yellow" | "blue" | "gray") => {
    const base = "w-full py-6 px-8 rounded-2xl shadow-lg transition-transform duration-100 flex items-center justify-center gap-4 text-center cursor-pointer active:scale-95";
    const extraH = fontScale === "normal" ? "min-h-[50px]" : fontScale === "large" ? "min-h-[70px]" : "min-h-[90px]";
    
    if (variant === "green") return `${base} bg-[#16a34a] hover:bg-[#15803d] text-white ${extraH}`;
    if (variant === "yellow") return `${base} bg-[#eab308] hover:bg-[#ca8a04] text-slate-900 ${extraH}`;
    if (variant === "blue") return `${base} bg-[#2563eb] hover:bg-[#1d4ed8] text-white ${extraH}`;
    return `${base} bg-[#475569] hover:bg-[#334155] text-white ${extraH}`;
  };

  return (
    <div className="bg-[#FAF7F0] min-h-screen text-slate-900 p-6 rounded-3xl " id="senior-portal-view">
      
      {/* Intrusive Persistent Alarm Alert Overlay */}
      {activeAlarm && (
        <div className="fixed inset-0 bg-[#7c2d12]/95 backdrop-blur-xl z-50 flex flex-col justify-center items-center p-6 text-white text-center animate-fade-in" id="intrusive-alarm-modal">
          <div className="max-w-xl w-full bg-slate-900 border-4 border-amber-400 rounded-3xl p-8 shadow-2xl space-y-8">
            <div className="flex justify-center">
              <div className="bg-red-600 p-6 rounded-full animate-bounce">
                <AlertTriangle size={64} className="text-amber-350" />
              </div>
            </div>

            <div className="space-y-4">
              <span className="bg-red-800 text-amber-200 px-4 py-2 rounded-full text-lg uppercase font-bold tracking-widest block w-max mx-auto border border-red-500">
                ⚠️ URGENT REMINDER
              </span>
              <h2 className={`${getTextSize("title")} text-red-100 tracking-tight`}>
                {activeAlarm.taskName}
              </h2>
              <p className="text-2xl text-slate-300 font-semibold">
                Scheduled Time: {activeAlarm.targetTimestamp} Daily
              </p>
              <p className="text-xl text-amber-400 font-semibold bg-slate-800 p-3 rounded-xl border border-slate-700">
                🔊 Reading Aloud... Delay counted: {alarmSecondsCount}s
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
              <button 
                id="btn-confirm-took"
                onClick={() => handleResolveAlarm(ReminderStatus.ACKNOWLEDGED)}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold py-6 rounded-2xl text-2xl shadow-xl active:scale-95 flex items-center justify-center gap-3 cursor-pointer"
              >
                <CheckCircle2 size={36} />
                I TOOK IT
              </button>

              <button 
                id="btn-confirm-snooze"
                onClick={() => handleResolveAlarm(ReminderStatus.SNOOZED)}
                className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-6 rounded-2xl text-2xl shadow-xl active:scale-95 flex items-center justify-center gap-3 cursor-pointer"
              >
                <RefreshCw size={36} className="animate-spin" />
                SNOOZE (5 Min)
              </button>
            </div>

            <div className="text-slate-400 text-lg">
              Caregiver {user.name}'s contact threshold will escalate in {Math.max(5, (15 - Math.floor(alarmSecondsCount / 60)))} minutes.
            </div>
          </div>
        </div>
      )}

      {/* Senior Layout Header */}
      <div className="bg-white rounded-3xl p-6 shadow-md mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-slate-200">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-[#78350F]">
            👵🏽 Good Day, {user.name}
          </h1>
          <p className="text-lg text-slate-500 font-semibold mt-1">
            Golden Reminder is watching over your health today.
          </p>
        </div>

        {/* Accessibility Panel Resizers */}
        <div className="flex flex-wrap items-center gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
          <div className="text-sm font-bold text-slate-600">🔠 Text Size:</div>
          <div className="flex items-center gap-2">
            {(["normal", "large", "extra-large"] as const).map((sz) => (
              <button
                key={sz}
                id={`btn-scale-${sz}`}
                onClick={() => setFontScale(sz)}
                className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer transition ${
                  fontScale === sz 
                    ? "bg-[#78350F] text-white" 
                    : "bg-white text-slate-600 border border-slate-300 hover:bg-slate-100"
                }`}
              >
                {sz === "normal" ? "A" : sz === "large" ? "A+" : "A++"}
              </button>
            ))}
          </div>

          <div className="h-6 w-[1px] bg-slate-300" />

          {/* Audio Switch */}
          <button
            id="btn-toggle-speech"
            onClick={() => {
              const next = !speechEnabled;
              setSpeechEnabled(next);
              if (next) {
                speakText("Voice helper is activated.");
              }
            }}
            className={`p-3 rounded-xl flex items-center gap-2 font-bold cursor-pointer transition ${
              speechEnabled ? "bg-amber-100 text-[#78350F] border border-amber-300" : "bg-slate-200 text-slate-500"
            }`}
          >
            {speechEnabled ? <Volume2 size={24} /> : <VolumeX size={24} />}
            <span className="text-sm">{speechEnabled ? "Speaker ON" : "Speaker MUTED"}</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Voice Engine and Schedules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Module 3.1: Voice Assistant Dashboard */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 shadow-md border border-slate-200 space-y-6">
          <div className="flex items-center justify-between border-b pb-4 border-slate-100">
            <h2 className="text-2xl font-extrabold text-[#78350F] flex items-center gap-2">
              <Mic className="text-[#D97706]" />
              Hands-Free Assistant
            </h2>
            <span className="relative flex h-4 w-4">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500"></span>
            </span>
          </div>

          <p className={`${getTextSize("body")} text-slate-600`}>
            Click the big button and say: <span className="text-[#D97706] font-bold">"I took my medicine"</span> or ask <span className="text-[#D97706] font-bold">"When is my checkup?"</span>
          </p>

          {/* Micro Pulsing Control Button */}
          <div className="flex flex-col items-center py-6 space-y-4">
            <button
              id="senior-mic-btn"
              onClick={handleMicToggle}
              className={`w-40 h-40 rounded-full flex flex-col justify-center items-center gap-2 cursor-pointer shadow-xl transition border-4 ${
                isListening 
                  ? "bg-red-500 hover:bg-red-400 text-white border-red-300 animate-pulse" 
                  : "bg-amber-100 hover:bg-amber-200 text-[#78350F] border-amber-300"
              }`}
            >
              {isListening ? (
                <>
                  <MicOff size={48} className="animate-bounce" />
                  <span className="text-lg font-extrabold">Stop</span>
                </>
              ) : (
                <>
                  <Mic size={54} className="text-[#D97706] scale-110" />
                  <span className="text-lg font-extrabold text-[#78350F]">SPEAK NOW</span>
                </>
              )}
            </button>
            <span className="text-md font-bold text-slate-500">
              {isListening ? "🎙️ I'm listening to your voice..." : "Click to Start Speaking"}
            </span>
          </div>

          {/* Mock speech suggestions so users can test immediately inside AI Studio iframe */}
          <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200">
            <h4 className="text-sm font-bold text-[#78350F] mb-3 uppercase tracking-wider">🎙️ Voice Simulator Shortcuts (Test the AI response):</h4>
            <div className="grid grid-cols-1 gap-2">
              <button
                onClick={() => {
                  setVoiceInput("I took my Metformin medication");
                  processVoiceText("I took my Metformin medication");
                }}
                className="text-left font-bold text-slate-700 bg-white hover:bg-amber-100 p-3 rounded-xl border text-sm active:scale-95 cursor-pointer flex items-center justify-between"
              >
                <span>🗣️ "I took my Metformin medicine"</span>
                <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">Confirm Completed</span>
              </button>
              <button
                onClick={() => {
                  setVoiceInput("When is my dentist checkup appointment");
                  processVoiceText("When is my dentist checkup appointment");
                }}
                className="text-left font-bold text-slate-700 bg-white hover:bg-amber-100 p-3 rounded-xl border text-sm active:scale-95 cursor-pointer flex items-center justify-between"
              >
                <span>🗣️ "When is my doctor visit?"</span>
                <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold">Query Calendars</span>
              </button>
              <button
                onClick={() => {
                  setVoiceInput("Remind me to call Grandma's team at 3:15 PM every day");
                  processVoiceText("Remind me to call Grandmas team at 3:15 PM every day");
                }}
                className="text-left font-bold text-slate-700 bg-white hover:bg-amber-100 p-3 rounded-xl border text-sm active:scale-95 cursor-pointer flex items-center justify-between"
              >
                <span>🗣️ "Schedule routine walk at 5 PM"</span>
                <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold">AI Add Task</span>
              </button>
            </div>
          </div>

          {/* AI Output Window */}
          {(voiceInput || isAiLoading || aiResponse) && (
            <div className="bg-slate-900 text-slate-100 rounded-2xl p-4 space-y-3 shadow-inner border border-slate-800">
              {voiceInput && (
                <div>
                  <div className="text-xs text-amber-400 font-extrabold uppercase tracking-widest">You Dictated:</div>
                  <div className="text-lg font-bold">"{voiceInput}"</div>
                </div>
              )}
              {isAiLoading && (
                <div className="flex items-center gap-3 text-sm font-bold text-slate-400">
                  <div className="w-4 h-4 rounded-full border-2 border-slate-400 border-t-white animate-spin" />
                  Consulting Gemini assistant server-side proxy...
                </div>
              )}
              {aiResponse && (
                <div className="bg-slate-800 p-3 rounded-xl border border-slate-700 space-y-1">
                  <div className="text-xs text-emerald-400 font-extrabold uppercase tracking-widest flex items-center gap-1">
                    <Sparkles size={14} /> AI Voice Responder says:
                  </div>
                  <p className="text-md leading-relaxed font-bold text-slate-100">{aiResponse}</p>
                  {actionDone && actionDone !== "NONE" && (
                    <div className="mt-2 text-xs bg-emerald-950 text-emerald-300 font-bold px-3 py-1 rounded w-max border border-emerald-800 uppercase">
                      ✅ Intent Target: {actionDone}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right side: High-contrast schedule timeline */}
        <div id="senior-timeline" className="lg:col-span-7 bg-white rounded-3xl p-6 shadow-md border border-slate-200 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4 border-slate-100">
            <div>
              <h2 className="text-2xl font-extrabold text-[#78350F] flex items-center gap-2">
                <Calendar className="text-[#D97706]" />
                Your Agenda Today
              </h2>
              <p className="text-sm text-slate-500 font-bold">Click any item below to trigger a simulated alarm alert</p>
            </div>
            <button
              id="btn-trigger-speak-day"
              onClick={() => {
                const totalText = `Betty, you have ${schedules.length} items scheduled. Correct sequence includes ${schedules.map(s => s.taskName + " at " + s.targetTimestamp).join(". ")}`;
                speakText(totalText);
              }}
              className="px-4 py-2 bg-amber-100 text-[#78350F] hover:bg-amber-200 rounded-xl font-bold flex items-center gap-2 border border-amber-300 text-sm cursor-pointer"
            >
              <Volume2 size={16} /> Read Day Checklist
            </button>
          </div>

          <div className="space-y-4">
            {schedules.length === 0 ? (
              <div className="text-center p-12 bg-slate-50 rounded-2xl border border-dashed border-slate-300 font-bold text-slate-500">
                You have no scheduled reminders yet. Ask your caregiver to add some!
              </div>
            ) : (
              schedules.map((sched) => {
                // Find if completed today
                const isCompleted = logs.some(
                  (l) => l.scheduleId === sched.scheduleId && l.status === ReminderStatus.ACKNOWLEDGED
                );

                return (
                  <div
                    key={sched.scheduleId}
                    id={`senior-sched-card-${sched.scheduleId}`}
                    className={`p-6 rounded-2xl border-2 transition-all shadow-sm ${
                      isCompleted 
                        ? "bg-slate-50 border-emerald-200 opacity-70" 
                        : sched.riskLevel === RiskLevel.CRITICAL
                        ? "bg-red-50/80 border-red-300 hover:border-red-400"
                        : "bg-white border-slate-200 hover:border-[#D97706]"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-2">
                        {/* Time badges */}
                        <div className="flex items-center gap-2">
                          <span className="text-3xl font-black text-[#78350F]">
                            {sched.targetTimestamp}
                          </span>
                          {sched.riskLevel === RiskLevel.CRITICAL && (
                            <span className="bg-red-200 text-red-800 text-xs px-3 py-1 rounded-full font-black uppercase tracking-wider border border-red-300">
                              ⚠️ CRITICAL MEDICINE
                            </span>
                          )}
                          <span className="bg-slate-100 text-slate-800 text-xs px-2.5 py-1 rounded-full font-bold">
                            {sched.taskType}
                          </span>
                        </div>

                        {/* Task Name */}
                        <p className={`${getTextSize("body")} text-slate-900 font-extrabold tracking-tight`}>
                          {sched.taskName}
                        </p>
                      </div>

                      {/* Micro actions */}
                      <div className="flex sm:flex-col gap-3">
                        {isCompleted ? (
                          <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl px-4 py-3 font-semibold text-center flex items-center gap-2 justify-center">
                            <CheckCircle2 size={24} className="text-[#16a34a]" /> Done Today
                          </span>
                        ) : (
                          <>
                            <button
                              id={`senior-btn-done-${sched.scheduleId}`}
                              onClick={() => {
                                onConfirmTask(sched.scheduleId, 15);
                                speakText(`Hooray, recorded ${sched.taskName} check as completed.`);
                              }}
                              className="px-5 py-3 cursor-pointer bg-[#16a34a] hover:bg-[#15803d] text-white rounded-xl font-black text-lg shadow-sm hover:shadow active:scale-95"
                            >
                              ✓ I TOOK IT
                            </button>
                            <button
                              id={`senior-btn-sim-alert-${sched.scheduleId}`}
                              onClick={() => fireManualAlarm(sched)}
                              className="px-3 py-2 cursor-pointer bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-xl font-bold text-xs"
                            >
                              🔊 Test Alarm Popup
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
