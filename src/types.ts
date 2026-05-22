/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface UserProfile {
  userId: string;
  name: string;
  age: number;
  language: string;
  fontScale: "normal" | "large" | "extra-large";
  audioOn: boolean;
  caregiverId: string;
}

export interface CaregiverContact {
  caregiverId: string;
  contactName: string;
  phoneNumber: string; // Mandatory caregiver phone
  notificationThresholds: number; // grace period in minutes before escalation
}

export enum TaskType {
  MEDICATION = "Medication",
  DOCTOR_APPOINTMENT = "Doctor Appointment",
  ROUTINE = "Routine"
}

export enum RiskLevel {
  CRITICAL = "Critical",
  STANDARD = "Standard"
}

export interface MedicalSchedule {
  scheduleId: string;
  userId: string;
  taskType: TaskType;
  taskName: string;
  targetTimestamp: string; // ISO date string or HH:MM format (we'll support daily recurrence & absolute datetime)
  riskLevel: RiskLevel;
}

export enum ReminderStatus {
  ACKNOWLEDGED = "Acknowledged",
  SNOOZED = "Snoozed",
  IGNORED = "Ignored"
}

export interface ReminderLog {
  logId: string;
  scheduleId: string;
  sentTimestamp: string;
  status: ReminderStatus;
  responseDelaySeconds: number;
}

export interface VoiceChatLog {
  interactionId: string;
  userId: string;
  audioFileUrl: string; // Source or placeholder
  textTranscript: string;
  extractedIntent: string; // Parsed intent
}

// Client-server message contracts
export interface VoiceIntentRequest {
  transcript: string;
  userId: string;
}

export interface VoiceIntentResponse {
  message: string;
  actionTaken: "SCHEDULE_ADDED" | "MEDICATION_CONFIRMED" | "QUERY_ANSWERED" | "NONE";
  details?: {
    taskName?: string;
    taskType?: TaskType;
    riskLevel?: RiskLevel;
    targetTimestamp?: string;
    answer?: string;
  };
}

export interface HabitPredictionResponse {
  optimizedTimestamp: string;
  confidenceScore: number;
  reason: string;
}
