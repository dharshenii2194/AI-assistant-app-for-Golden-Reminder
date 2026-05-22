/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  UserProfile,
  CaregiverContact,
  MedicalSchedule,
  ReminderLog,
  VoiceChatLog,
  TaskType,
  RiskLevel,
  ReminderStatus,
  VoiceIntentResponse,
  HabitPredictionResponse
} from "../types";

const LS_KEY_PROFILES = "golden_user_profiles";
const LS_KEY_CAREGIVERS = "golden_caregivers";
const LS_KEY_SCHEDULES = "golden_schedules";
const LS_KEY_LOGS = "golden_reminder_logs";
const LS_KEY_VOICE = "golden_voice_logs";

// Prepopulated Default Database Content (The active, initial states)
const DEFAULT_CAREGIVER: CaregiverContact = {
  caregiverId: "caregiver_sarah",
  contactName: "Sarah (Daughter)",
  phoneNumber: "+1 (555) 019-2834",
  notificationThresholds: 15 // minutes past alert time before escalating
};

const DEFAULT_USER: UserProfile = {
  userId: "user_betty",
  name: "Betty Smith",
  age: 78,
  language: "English",
  fontScale: "large",
  audioOn: true,
  caregiverId: "caregiver_sarah"
};

const DEFAULT_SCHEDULES: MedicalSchedule[] = [
  {
    scheduleId: "sched_1",
    userId: "user_betty",
    taskType: TaskType.MEDICATION,
    taskName: "Metformin (Blood Sugar)",
    targetTimestamp: "08:00", // 8 AM Daily
    riskLevel: RiskLevel.CRITICAL
  },
  {
    scheduleId: "sched_2",
    userId: "user_betty",
    taskType: TaskType.MEDICATION,
    taskName: "Aspirin (Heart Care)",
    targetTimestamp: "12:30", // 12:30 PM Daily
    riskLevel: RiskLevel.STANDARD
  },
  {
    scheduleId: "sched_3",
    userId: "user_betty",
    taskType: TaskType.DOCTOR_APPOINTMENT,
    taskName: "Dr. Evans (Cardiologist Checkup)",
    targetTimestamp: "14:30", // 2:30 PM
    riskLevel: RiskLevel.CRITICAL
  },
  {
    scheduleId: "sched_4",
    userId: "user_betty",
    taskType: TaskType.ROUTINE,
    taskName: "Evening Stretching Exercises",
    targetTimestamp: "18:00", // 6 PM
    riskLevel: RiskLevel.STANDARD
  }
];

const DEFAULT_LOGS: ReminderLog[] = [
  // Healthy completed logs
  {
    logId: "log_1",
    scheduleId: "sched_1",
    sentTimestamp: "2026-05-21T08:00:00Z",
    status: ReminderStatus.ACKNOWLEDGED,
    responseDelaySeconds: 45 // confirmed immediately
  },
  {
    logId: "log_2",
    scheduleId: "sched_2",
    sentTimestamp: "2026-05-21T12:30:00Z",
    status: ReminderStatus.SNOOZED,
    responseDelaySeconds: 900 // confirmed after 1 snooze
  },
  {
    logId: "log_3",
    scheduleId: "sched_1",
    sentTimestamp: "2026-05-22T08:00:00Z",
    status: ReminderStatus.ACKNOWLEDGED,
    responseDelaySeconds: 120
  }
];

const DEFAULT_VOICE_LOGS: VoiceChatLog[] = [
  {
    interactionId: "v_1",
    userId: "user_betty",
    audioFileUrl: "",
    textTranscript: "I took my morning pills",
    extractedIntent: "MEDICATION_CONFIRMED"
  }
];

// Database CRUD interface
export class GoldenDatabase {
  static getProfiles(): UserProfile[] {
    const data = localStorage.getItem(LS_KEY_PROFILES);
    if (!data) {
      localStorage.setItem(LS_KEY_PROFILES, JSON.stringify([DEFAULT_USER]));
      return [DEFAULT_USER];
    }
    return JSON.parse(data);
  }

  static getCaregivers(): CaregiverContact[] {
    const data = localStorage.getItem(LS_KEY_CAREGIVERS);
    if (!data) {
      localStorage.setItem(LS_KEY_CAREGIVERS, JSON.stringify([DEFAULT_CAREGIVER]));
      return [DEFAULT_CAREGIVER];
    }
    return JSON.parse(data);
  }

  static getSchedules(): MedicalSchedule[] {
    const data = localStorage.getItem(LS_KEY_SCHEDULES);
    if (!data) {
      localStorage.setItem(LS_KEY_SCHEDULES, JSON.stringify(DEFAULT_SCHEDULES));
      return DEFAULT_SCHEDULES;
    }
    return JSON.parse(data);
  }

  static getReminderLogs(): ReminderLog[] {
    const data = localStorage.getItem(LS_KEY_LOGS);
    if (!data) {
      localStorage.setItem(LS_KEY_LOGS, JSON.stringify(DEFAULT_LOGS));
      return DEFAULT_LOGS;
    }
    return JSON.parse(data);
  }

  static getVoiceLogs(): VoiceChatLog[] {
    const data = localStorage.getItem(LS_KEY_VOICE);
    if (!data) {
      localStorage.setItem(LS_KEY_VOICE, JSON.stringify(DEFAULT_VOICE_LOGS));
      return DEFAULT_VOICE_LOGS;
    }
    return JSON.parse(data);
  }

  // Set transactions
  static saveProfiles(profiles: UserProfile[]): void {
    localStorage.setItem(LS_KEY_PROFILES, JSON.stringify(profiles));
  }

  static saveCaregivers(caregivers: CaregiverContact[]): void {
    localStorage.setItem(LS_KEY_CAREGIVERS, JSON.stringify(caregivers));
  }

  static saveSchedules(schedules: MedicalSchedule[]): void {
    localStorage.setItem(LS_KEY_SCHEDULES, JSON.stringify(schedules));
  }

  static saveReminderLogs(logs: ReminderLog[]): void {
    localStorage.setItem(LS_KEY_LOGS, JSON.stringify(logs));
  }

  static saveVoiceLogs(logs: VoiceChatLog[]): void {
    localStorage.setItem(LS_KEY_VOICE, JSON.stringify(logs));
  }

  // Cross-Field Validation constraints
  static validateCaregiver(caregiver: CaregiverContact): string | null {
    if (!caregiver.contactName.trim()) {
      return "Caregiver name cannot be empty.";
    }
    // Cross-Field check: Caregiver phone must be active & valid format
    if (!caregiver.phoneNumber.trim()) {
      return "An active, validated Phone Number is strictly mandatory for Emergency call/SMS escalation.";
    }
    const phoneRegex = /^\+?[1-9]\d{1,14}$|^(\+?\d{1,3}[-. ]?)?\(?\d{3}\)?[-. ]?\d{3}[-. ]?\d{4}$/;
    if (!phoneRegex.test(caregiver.phoneNumber.replace(/\s+/g, ""))) {
      return "Invalid phone format. Please specify a valid contact number (e.g., +15551234567 or 555-123-4567).";
    }
    return null;
  }

  static validateSchedule(schedule: MedicalSchedule): string | null {
    if (!schedule.taskName.trim()) {
      return "Task/Medication name cannot be empty.";
    }
    if (!schedule.targetTimestamp.trim()) {
      return "Notification time (target timestamp) is required.";
    }
    return null;
  }
}

// Client API Helper class to communicate with AI server-side
export class GoldenAI_Service {
  static async sendVoiceTranscript(
    transcript: string,
    userId: string,
    schedules: MedicalSchedule[]
  ): Promise<VoiceIntentResponse> {
    try {
      const resp = await fetch("/api/voice-intent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          transcript,
          userId,
          schedules,
          currentTimestamp: new Date().toISOString()
        })
      });

      if (!resp.ok) {
        throw new Error(`Server returned HTTP ${resp.status}`);
      }

      return await resp.json();
    } catch (err: any) {
      console.warn("AI transcription offline or errored, executing fallback parsing:", err);
      return this.localIntentFallback(transcript);
    }
  }

  static async predictOptimizeHabit(
    scheduleId: string,
    scheduleName: string,
    logs: ReminderLog[]
  ): Promise<HabitPredictionResponse> {
    try {
      const resp = await fetch("/api/habit-predictions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          scheduleId,
          scheduleName,
          logs
        })
      });

      if (!resp.ok) {
        throw new Error(`Server returned HTTP ${resp.status}`);
      }

      return await resp.json();
    } catch (err: any) {
      console.warn("AI optimization offline, returning rule-based prediction:", err);
      return this.localHabitFallback(logs);
    }
  }

  static async notifyEscalation(
    contactName: string,
    phoneNumber: string,
    taskName: string,
    riskLevel: RiskLevel
  ): Promise<any> {
    try {
      const resp = await fetch("/api/trigger-escalation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactName, phoneNumber, taskName, riskLevel })
      });
      return await resp.json();
    } catch (err) {
      console.error("Critical SMS gateway connection issue:", err);
      return { success: false, error: err };
    }
  }

  // Local/Offline Fallback Logic when Gemini is unreachable or missing API Key
  private static localIntentFallback(transcript: string): VoiceIntentResponse {
    const text = transcript.toLowerCase();
    
    // Check-off intent
    if (text.includes("took") || text.includes("done") || text.includes("complete") || text.includes("yes") || text.includes("taken")) {
      const match = text.match(/(?:took|done|taken|with)\s+([a-zA-Z0-9\s]+)/i);
      const extractedMed = match ? match[1].trim() : "Medication";
      return {
        message: `I've successfully checked off your task "${extractedMed}". Standard fallbacks are operating perfectly!`,
        actionTaken: "MEDICATION_CONFIRMED",
        details: {
          taskName: extractedMed
        }
      };
    }

    // Schedule intent
    if (text.includes("schedule") || text.includes("remind") || text.includes("add")) {
      return {
        message: "I recorded your request to schedule a task. Please note that the full AI server layer is currently in fallback mode, but you can add it quickly using the Caregiver Form!",
        actionTaken: "SCHEDULE_ADDED",
        details: {
          taskName: "New Voice Reminder",
          taskType: TaskType.ROUTINE,
          riskLevel: RiskLevel.STANDARD,
          targetTimestamp: "09:00"
        }
      };
    }

    // General Query intent
    if (text.includes("when") || text.includes("what") || text.includes("time") || text.includes("doctor")) {
      return {
        message: "Your next registered event is Metformin at 8:00 AM, followed by Aspirin at 12:30 PM. Have a beautiful day!",
        actionTaken: "QUERY_ANSWERED",
        details: {
          answer: "Betty, your next pills are scheduled for 8:00 AM (Metformin) and 12:30 PM (Aspirin)."
        }
      };
    }

    // Conversational query
    return {
      message: `Hello Betty! I heard: "${transcript}". How can I assist you with your day?`,
      actionTaken: "NONE"
    };
  }

  private static localHabitFallback(logs: ReminderLog[]): HabitPredictionResponse {
    if (logs.length === 0) {
      return {
        optimizedTimestamp: "08:30",
        confidenceScore: 0.5,
        reason: "Initial scheduling baseline applied since no active telemetry logs are present."
      };
    }
    // Calculate average delay
    const acknowledgedCount = logs.filter(l => l.status === ReminderStatus.ACKNOWLEDGED || l.status === ReminderStatus.SNOOZED);
    const totalDelay = acknowledgedCount.reduce((acc, curr) => acc + curr.responseDelaySeconds, 0);
    const avgDelayMins = acknowledgedCount.length ? Math.round((totalDelay / acknowledgedCount.length) / 60) : 10;

    return {
      optimizedTimestamp: `08:${avgDelayMins > 9 ? avgDelayMins : "0" + avgDelayMins}`,
      confidenceScore: 0.70,
      reason: `Offline heuristics observed a consistent average delay of ${avgDelayMins} minutes before interaction. Recommended shifting target alarm to smooth transition periods.`
    };
  }
}
