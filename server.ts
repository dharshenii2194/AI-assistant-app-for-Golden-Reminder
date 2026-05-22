/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

// Lazy initialize Gemini clients
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not defined. Please add it to Settings > Secrets.");
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // 1. API: Voice Intent Processing via Gemini 3.5 Flash
  app.post("/api/voice-intent", async (req, res) => {
    try {
      const { transcript, userId, schedules, currentTimestamp } = req.body;

      if (!transcript) {
        return res.status(400).json({ error: "No transcript provided" });
      }

      const ai = getGeminiClient();

      const prompt = `
You are the AI Intelligence brain for "Golden Reminder", an accessibility-first assistant for senior citizens.
Your job is to parse messy voice/text inputs from a senior citizen and output a structured response for the UI to update.

Context:
- Current Senior User ID: ${userId}
- Current Time: ${currentTimestamp || new Date().toISOString()}
- Existing Schedules: ${JSON.stringify(schedules || [])}

Instructions:
1. Parse the senior's voice transcript: "${transcript}"
2. Decide which action they want to take:
   a. "SCHEDULE_ADDED" - If they are dictating or trying to add a new appointment, medicine, or reminder. E.g., "Schedule medical checkup tomorrow at 2 PM", "Remind me to take Metformin at 8:00 AM daily".
   b. "MEDICATION_CONFIRMED" - If they are confirming they have taken their medicine, performed a task, or completed an item. E.g., "I took my metformin", "I've completed my exercises", "Done with sleeping pill".
   c. "QUERY_ANSWERED" - If they are asking about their schedule. E.g., "When is my doctor visit?", "What's my schedule?", "What do I need to do next?".
   d. "NONE" - If they are chatting or saying something unrelated.
3. Provide a clear, warm, loud, elder-friendly spoken confirmation back in "message" that will be read aloud back to them.

Output format must be valid JSON:
{
  "message": "Elder-friendly confirmation or answer in natural spoken language",
  "actionTaken": "SCHEDULE_ADDED" | "MEDICATION_CONFIRMED" | "QUERY_ANSWERED" | "NONE",
  "details": {
    "taskName": "extracted task name, e.g., Metformin, Doctor Visit (optional)",
    "taskType": "Medication" | "Doctor Appointment" | "Routine" (optional),
    "riskLevel": "Critical" | "Standard" (optional),
    "targetTimestamp": "ISO string format or HH:MM daily format for scheduling (optional)",
    "answer": "If QUERY_ANSWERED, provide a very helper answer summarizing their schedules/visits clearly. Or just conversational reply (optional)"
  }
}
      `.trim();

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              message: { type: Type.STRING, description: "Compassionate feedback for the senior." },
              actionTaken: {
                type: Type.STRING,
                enum: ["SCHEDULE_ADDED", "MEDICATION_CONFIRMED", "QUERY_ANSWERED", "NONE"]
              },
              details: {
                type: Type.OBJECT,
                properties: {
                  taskName: { type: Type.STRING },
                  taskType: { type: Type.STRING, enum: ["Medication", "Doctor Appointment", "Routine"] },
                  riskLevel: { type: Type.STRING, enum: ["Critical", "Standard"] },
                  targetTimestamp: { type: Type.STRING },
                  answer: { type: Type.STRING }
                }
              }
            },
            required: ["message", "actionTaken"]
          }
        }
      });

      const responseText = response.text || "{}";
      const resultObj = JSON.parse(responseText);
      res.json(resultObj);

    } catch (error: any) {
      console.error("Error processing voice intent:", error);
      res.status(500).json({
        message: "I am having trouble processing your voice input right now. Please tell your caregiver or type manually.",
        actionTaken: "NONE",
        error: error.message
      });
    }
  });

  // 2. API: Habit & Sequence Optimization Layer
  app.post("/api/habit-predictions", async (req, res) => {
    try {
      const { scheduleId, scheduleName, logs } = req.body;
      const ai = getGeminiClient();

      const prompt = `
You are the "Predictive Habit Personalization Engine" for Golden Reminder.
Your goal is to optimize the schedule timestamp of a medicine or routine for an elder based on their historic response logs.
E.g., if a medicine is scheduled for 8:00 AM (08:00), but the senior consistently completes/clicks it around 9:15 AM (delay of 1.25 hours) or ignores/snoozes it, predict an optimal timing that maximizes their compliance statistic.

Schedule Name: "${scheduleName}"
Related response logs (ReminderLogsTable):
${JSON.stringify(logs || [])}

Analyze the response delay seconds and status patterns:
- Are they consistently snoozing at the scheduled time?
- Do they answer much faster at a different period?
- Calculate and suggest the statistically optimal, personalized timestamp for this task (returning standard HH:MM daily format or an offset time window).
- Explain your recommendation simply so the caregiver understands why you suggested the shift.

Output JSON:
{
  "optimizedTimestamp": "HH:MM daily time suggested, e.g., 09:15",
  "confidenceScore": 0.0 to 1.0 based on behavioral evidence strength,
  "reason": "A supportive human-readable explanation of why this adjustment is best."
}
      `.trim();

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              optimizedTimestamp: { type: Type.STRING },
              confidenceScore: { type: Type.NUMBER },
              reason: { type: Type.STRING }
            },
            required: ["optimizedTimestamp", "confidenceScore", "reason"]
          }
        }
      });

      const responseText = response.text || "{}";
      const resultObj = JSON.parse(responseText);
      res.json(resultObj);

    } catch (error: any) {
      console.error("Error optimizing habits:", error);
      res.status(500).json({
        error: error.message
      });
    }
  });

  // Mock safety net escalation proxy (Simulates Twilio integration)
  app.post("/api/trigger-escalation", (req, res) => {
    const { contactName, phoneNumber, taskName, riskLevel } = req.body;
    console.log(`[ALERT] CRITICAL ESCALATION TRIGGERED for ${taskName} (${riskLevel} risk). Sending SMS to Caregiver: ${contactName} at ${phoneNumber}`);
    res.json({
      success: true,
      message: `Critically escalated via mock alert callback to ${contactName} (${phoneNumber}). SMS payload: "URGENT: Your senior has not acknowledged their critical medication '${taskName}' past the grace threshold. Please check in immediately."`
    });
  });

  // Vite development integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express golden server running on http://localhost:${PORT}`);
  });
}

startServer();
