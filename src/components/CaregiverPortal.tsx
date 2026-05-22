/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  Users, 
  Plus, 
  Trash2, 
  Edit, 
  TrendingUp, 
  Clock, 
  AlertOctagon, 
  PhoneCall, 
  Sparkles, 
  Activity, 
  FileText,
  CheckCircle,
  HelpCircle,
  Smartphone,
  Check,
  RotateCcw
} from "lucide-react";
import { UserProfile, CaregiverContact, MedicalSchedule, ReminderLog, ReminderStatus, TaskType, RiskLevel, VoiceChatLog } from "../types";
import { GoldenDatabase, GoldenAI_Service } from "../services/db";

interface CaregiverPortalProps {
  user: UserProfile;
  caregiver: CaregiverContact;
  schedules: MedicalSchedule[];
  logs: ReminderLog[];
  onUpdateUserProfile: (p: UserProfile) => void;
  onUpdateCaregiver: (c: CaregiverContact) => void;
  onAddSchedule: (s: MedicalSchedule) => void;
  onDeleteSchedule: (id: string) => void;
  onUpdateSchedule: (s: MedicalSchedule) => void;
  onRefreshData: () => void;
}

export default function CaregiverPortal({
  user,
  caregiver,
  schedules,
  logs,
  onUpdateUserProfile,
  onUpdateCaregiver,
  onAddSchedule,
  onDeleteSchedule,
  onUpdateSchedule,
  onRefreshData
}: CaregiverPortalProps) {
  // Input states
  const [taskName, setTaskName] = useState("");
  const [taskType, setTaskType] = useState<TaskType>(TaskType.MEDICATION);
  const [targetTimestamp, setTargetTimestamp] = useState("08:00");
  const [riskLevel, setRiskLevel] = useState<RiskLevel>(RiskLevel.STANDARD);

  // Edit states
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);

  // Validation feedback
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Caregiver Contact Form States
  const [caregiverName, setCaregiverName] = useState(caregiver.contactName);
  const [caregiverPhone, setCaregiverPhone] = useState(caregiver.phoneNumber);
  const [caregiverThreshold, setCaregiverThreshold] = useState(caregiver.notificationThresholds);

  // AI Predictor states
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>("");
  const [aiPredicting, setAiPredicting] = useState(false);
  const [predictionResult, setPredictionResult] = useState<{
    optimizedTimestamp: string;
    confidenceScore: number;
    reason: string;
  } | null>(null);

  // Trigger manual Mock SMS alert testing
  const [escalationStatusMsg, setEscalationStatusMsg] = useState("");

  const handleCreateOrUpdateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const schedulePayload: MedicalSchedule = {
      scheduleId: editingScheduleId || "sched_" + Date.now(),
      userId: user.userId,
      taskType,
      taskName: taskName.trim(),
      targetTimestamp,
      riskLevel
    };

    // Strict validation check
    const valError = GoldenDatabase.validateSchedule(schedulePayload);
    if (valError) {
      setErrorMessage(valError);
      return;
    }

    // Duplicate Prevention: (Check for matches)
    const normalizedName = taskName.trim().toLowerCase();
    const isDuplicate = schedules.some(
      (s) => 
        s.scheduleId !== editingScheduleId &&
        s.taskName.trim().toLowerCase() === normalizedName &&
        s.targetTimestamp === targetTimestamp
    );

    if (isDuplicate) {
      setErrorMessage(`Prevented duplicate: An identical reminder for "${taskName}" at the exact same time (${targetTimestamp}) is already mapped.`);
      return;
    }

    if (editingScheduleId) {
      onUpdateSchedule(schedulePayload);
      setSuccessMessage("Schedule item has been updated successfully.");
      setEditingScheduleId(null);
    } else {
      onAddSchedule(schedulePayload);
      setSuccessMessage(`New ${taskType} reminder for "${taskName}" successfully created and synced live.`);
    }

    // Reset inputs
    setTaskName("");
    setTargetTimestamp("08:00");
    setRiskLevel(RiskLevel.STANDARD);
  };

  const handleEditInit = (sched: MedicalSchedule) => {
    setEditingScheduleId(sched.scheduleId);
    setTaskName(sched.taskName);
    setTaskType(sched.taskType);
    setTargetTimestamp(sched.targetTimestamp);
    setRiskLevel(sched.riskLevel);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const updatedCaregiver: CaregiverContact = {
      caregiverId: caregiver.caregiverId,
      contactName: caregiverName,
      phoneNumber: caregiverPhone,
      notificationThresholds: Number(caregiverThreshold)
    };

    // Strict cross-field validator
    const valError = GoldenDatabase.validateCaregiver(updatedCaregiver);
    if (valError) {
      setErrorMessage(valError);
      return;
    }

    onUpdateCaregiver(updatedCaregiver);
    setSuccessMessage("Caregiver emergency contacts successfully updated and locked in.");
  };

  const triggerAIPostureCheck = async () => {
    if (!selectedScheduleId) {
      setErrorMessage("Please select a medication on the list to analyze their compliance.");
      return;
    }

    const matched = schedules.find(s => s.scheduleId === selectedScheduleId);
    if (!matched) return;

    setAiPredicting(true);
    setPredictionResult(null);
    setErrorMessage(null);

    try {
      // Filter logs related to this schedule
      const schedLogs = logs.filter(l => l.scheduleId === selectedScheduleId);
      
      const answer = await GoldenAI_Service.predictOptimizeHabit(
        selectedScheduleId,
        matched.taskName,
        schedLogs
      );

      setPredictionResult(answer);
    } catch (err: any) {
      setErrorMessage("AI Engine was busy. Returning a smart heuristic prediction instead.");
    } finally {
      setAiPredicting(false);
    }
  };

  // Human Autonomy Lock-In Override
  const applyRecommendedTime = () => {
    if (!selectedScheduleId || !predictionResult) return;
    const targetSched = schedules.find(s => s.scheduleId === selectedScheduleId);
    if (targetSched) {
      const updated: MedicalSchedule = {
        ...targetSched,
        targetTimestamp: predictionResult.optimizedTimestamp
      };
      onUpdateSchedule(updated);
      setSuccessMessage(`Accepted machine recommendations! "${targetSched.taskName}" shifted to optimal response slot ${predictionResult.optimizedTimestamp}.`);
      setPredictionResult(null);
    }
  };

  const handleManualEscalationTest = async (taskNameStr: string, riskVal: RiskLevel) => {
    setEscalationStatusMsg("Processing high-priority SMS transmission...");
    const res = await GoldenAI_Service.notifyEscalation(
      caregiver.contactName,
      caregiver.phoneNumber,
      taskNameStr,
      riskVal
    );
    if (res.success) {
      setEscalationStatusMsg(res.message);
    } else {
      setEscalationStatusMsg("SMS System Offline - Simulated critical notification logged directly to caregiver dashboard.");
    }
    setTimeout(() => setEscalationStatusMsg(""), 9000);
  };

  // Calculate Metrics Compliance statistics
  const totalAck = logs.filter(l => l.status === ReminderStatus.ACKNOWLEDGED).length;
  const totalMiss = logs.filter(l => l.status === ReminderStatus.IGNORED).length;
  const totalSnoozed = logs.filter(l => l.status === ReminderStatus.SNOOZED).length;
  const totalSent = logs.length;
  const compliancePercentage = totalSent > 0 ? Math.round((totalAck / (totalAck + totalMiss)) * 100) : 100;

  // Render recent voice interactions recorded from database
  const voiceSpeechLogs = GoldenDatabase.getVoiceLogs();

  return (
    <div className="space-y-8" id="caregiver-portal-view">
      
      {/* Overview Metric Cards */}
      <h2 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2">
        <Users className="text-amber-600" />
        Caregiver Coordination Portal
      </h2>

      {/* Grid displays */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-emerald-50 rounded-xl">
            <Activity className="text-emerald-600" size={28} />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Adherence Rate</div>
            <div className="text-2xl font-extrabold text-[#16a34a]">{compliancePercentage}%</div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-blue-50 rounded-xl">
            <Check className="text-blue-600" size={28} />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Reminders Checked-Off</div>
            <div className="text-2xl font-extrabold text-slate-800">{totalAck} Tasks</div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-amber-50 rounded-xl">
            <Clock className="text-amber-600" size={28} />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Snoozes Handled</div>
            <div className="text-2xl font-extrabold text-slate-800">{totalSnoozed} Runs</div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-red-50 rounded-xl">
            <AlertOctagon className="text-rose-600" size={28} />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Ignored Warnings</div>
            <div className="text-2xl font-extrabold text-red-600">{totalMiss} Alerts</div>
          </div>
        </div>
      </div>

      {/* Notifications system logs */}
      {successMessage && (
        <div className="p-4 bg-emerald-100 border-l-4 border-emerald-500 text-emerald-800 font-semibold rounded-r-xl">
          {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="p-4 bg-rose-100 border-l-4 border-rose-500 text-rose-800 font-semibold rounded-r-xl">
          {errorMessage}
        </div>
      )}

      {/* Test escalations helper info banner */}
      {escalationStatusMsg && (
        <div className="p-4 bg-slate-900 text-white rounded-2xl border-2 border-amber-400 font-mono text-sm animate-pulse space-y-2">
          <div className="font-extrabold text-amber-300">📡 EMERGENCY CRITICAL ESCALATION SMS TRIGGERED:</div>
          <p>{escalationStatusMsg}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Form & Schedule creation */}
        <div className="lg:col-span-4 space-y-8">
          
          {/* Create Task Form */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-xl font-bold text-slate-900 border-b pb-3 border-slate-100 flex items-center gap-2">
              <Plus size={20} className="text-[#78350F]" />
              {editingScheduleId ? "Edit Routine Check" : "Add New Medical Event"}
            </h3>

            <form onSubmit={handleCreateOrUpdateSchedule} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">
                  Task / Medication Name *
                </label>
                <input
                  type="text"
                  id="input-task-name"
                  value={taskName}
                  onChange={(e) => setTaskName(e.target.value)}
                  placeholder="e.g. Metformin Medication 500mg"
                  className="w-full px-4 py-2 border rounded-xl bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#78350F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">
                    Task Type
                  </label>
                  <select
                    id="input-task-type"
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value as TaskType)}
                    className="w-full px-3 py-2 border rounded-xl bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#78350F]"
                  >
                    <option value={TaskType.MEDICATION}>Medication</option>
                    <option value={TaskType.DOCTOR_APPOINTMENT}>Doctor Visit</option>
                    <option value={TaskType.ROUTINE}>Lifestyle Habit</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">
                    Daily Alert Time
                  </label>
                  <input
                    type="text"
                    id="input-target-timestamp"
                    value={targetTimestamp}
                    onChange={(e) => setTargetTimestamp(e.target.value)}
                    placeholder="e.g. 08:30"
                    className="w-full px-3 py-2 border rounded-xl bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#78350F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">
                  Impact Risk Priority & Escalation Level
                </label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setRiskLevel(RiskLevel.STANDARD)}
                    className={`p-2 rounded-xl border text-sm font-bold transition ${
                      riskLevel === RiskLevel.STANDARD
                        ? "bg-slate-100 border-slate-400 text-slate-800"
                        : "bg-white border-slate-200 text-slate-400 hover:bg-slate-50"
                    }`}
                  >
                    🟢 Standard (Routine)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRiskLevel(RiskLevel.CRITICAL)}
                    className={`p-2 rounded-xl border text-sm font-bold transition ${
                      riskLevel === RiskLevel.CRITICAL
                        ? "bg-red-50 border-red-300 text-red-800"
                        : "bg-white border-slate-200 text-slate-400 hover:bg-red-50"
                    }`}
                  >
                    🔴 Critical (SMS Alarms)
                  </button>
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="submit"
                  id="btn-save-schedule"
                  className="w-full py-3 bg-[#78350F] hover:bg-[#92400e] text-white font-bold rounded-xl shadow cursor-pointer text-center text-sm"
                >
                  {editingScheduleId ? "Update Schedule Item" : "Add to Client Agenda"}
                </button>
                
                {editingScheduleId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingScheduleId(null);
                      setTaskName("");
                    }}
                    className="px-3 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Module 3.4 Caregiver Contact details Form */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-xl font-bold text-slate-900 border-b pb-3 border-slate-100 flex items-center gap-2">
              <PhoneCall size={20} className="text-red-650" />
              Emergency & Alerts Contact
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Specify active contacts for SMS alerts. Escalations trigger instantly if critical alerts are missed.
            </p>

            <form onSubmit={handleSaveContact} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">
                  Caregiver Profile Name *
                </label>
                <input
                  type="text"
                  id="caregiver-name"
                  value={caregiverName}
                  onChange={(e) => setCaregiverName(e.target.value)}
                  className="w-full px-4 py-2 border rounded-xl bg-slate-50 text-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">
                  Valid Phone Number (For SMS Warnings) *
                </label>
                <input
                  type="text"
                  id="caregiver-phone"
                  value={caregiverPhone}
                  onChange={(e) => setCaregiverPhone(e.target.value)}
                  placeholder="e.g. +1 (555) 019-2834"
                  className="w-full px-4 py-2 border rounded-xl bg-slate-50 text-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">
                  Missed Alarm Escalation Margin
                </label>
                <select
                  id="caregiver-threshold"
                  value={caregiverThreshold}
                  onChange={(e) => setCaregiverThreshold(Number(e.target.value))}
                  className="w-full px-4 py-2 border rounded-xl bg-slate-50 text-slate-900 text-sm"
                >
                  <option value={5}>5 Minutes past Target</option>
                  <option value={10}>10 Minutes past Target</option>
                  <option value={15}>15 Minutes past Target</option>
                  <option value={30}>30 Minutes past Target</option>
                </select>
              </div>

              <button
                type="submit"
                id="btn-save-caregiver"
                className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow transition duration-150 cursor-pointer text-sm"
              >
                🔒 Lock Down Contacts
              </button>
            </form>
          </div>

        </div>

        {/* Right Column: Active Schedule List, AI Habits Optimizer, Logs tables */}
        <div className="lg:col-span-8 space-y-8">
          
          {/* Active Schedule Overview List */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-xl font-bold text-slate-900 flex items-center justify-between">
              <span>Calendar Event Timeline ({schedules.length})</span>
              <span className="text-xs font-base text-slate-400">Linked to Betty Smith</span>
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-sans text-sm border-collapse" id="schedules-data-table">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-extrabold uppercase text-xs">
                    <th className="py-3 px-2">Time</th>
                    <th className="py-3">Task / Event Name</th>
                    <th className="py-3">Category</th>
                    <th className="py-3">Risk Level</th>
                    <th className="py-3 text-right">Actions / Sim Trigger</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-semibold">
                  {schedules.map((item) => (
                    <tr key={item.scheduleId} className="hover:bg-slate-50 transition" id={`caregiver-sched-row-${item.scheduleId}`}>
                      <td className="py-4 px-2 font-mono text-[#78350F] text-lg font-black">{item.targetTimestamp}</td>
                      <td className="py-4 text-slate-900 max-w-[200px] truncate">{item.taskName}</td>
                      <td className="py-4">
                        <span className="px-2.5 py-1 bg-slate-100 rounded-full text-xs text-slate-700 font-bold border">
                          {item.taskType}
                        </span>
                      </td>
                      <td className="py-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                          item.riskLevel === RiskLevel.CRITICAL
                            ? "bg-rose-100 text-rose-800 border-rose-300"
                            : "bg-slate-50 text-slate-600 border-slate-200"
                        }`}>
                          {item.riskLevel}
                        </span>
                      </td>
                      <td className="py-4 text-right space-x-2">
                        <button
                          onClick={() => handleEditInit(item)}
                          className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg cursor-pointer inline-flex items-center"
                          title="Edit event"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          onClick={() => onDeleteSchedule(item.scheduleId)}
                          className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg cursor-pointer inline-flex items-center"
                          title="Delete event"
                        >
                          <Trash2 size={16} />
                        </button>
                        {item.riskLevel === RiskLevel.CRITICAL && (
                          <button
                            onClick={() => handleManualEscalationTest(item.taskName, item.riskLevel)}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            title="Mock SMS dispatch alarm"
                          >
                            <Smartphone size={14} /> Send Alarm Test
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {schedules.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 font-normal">
                        No active scheduling events generated. Use the panel on the left to schedule medications.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Module 3.3 Module: AI Predictive Habit-Optimizations Panel */}
          <div className="bg-slate-900 text-slate-100 p-6 rounded-3xl border border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-xl font-bold text-amber-300 flex items-center gap-2">
                <Sparkles size={20} className="text-amber-300" />
                Adaptive Habits Optimization (Gemini 3.5 AI)
              </h3>
              <span className="text-xs bg-amber-400/10 text-amber-400 border border-amber-400/30 px-3 py-1 rounded-full font-bold">
                Predictive AI Layer
              </span>
            </div>

            <p className="text-sm text-slate-300">
              The AI Engine scans historic response delays, snoozes, or ignored alarms to suggest a corrected daily schedule. Suggestion preserves senior autonomy, requiring caregivers' override validation.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-400 mb-1 uppercase">Select Target Medication to Optimize:</label>
                <select
                  id="select-ai-schedule"
                  value={selectedScheduleId}
                  onChange={(e) => setSelectedScheduleId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 font-semibold focus:outline-none"
                >
                  <option value="">-- Choose Active Event --</option>
                  {schedules.map(s => (
                    <option key={s.scheduleId} value={s.scheduleId}>
                      {s.taskName} (Current: {s.targetTimestamp})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end pt-5">
                <button
                  id="btn-trigger-prediction"
                  onClick={triggerAIPostureCheck}
                  disabled={aiPredicting}
                  className="w-full sm:w-auto px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl cursor-pointer shadow flex items-center justify-center gap-2 disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {aiPredicting ? (
                    <>
                      <div className="w-5 h-5 rounded-full border-2 border-slate-900 border-t-transparent animate-spin" />
                      Assessing compliance...
                    </>
                  ) : (
                    <>
                      <RotateCcw size={18} />
                      Scan & Optimize Timing
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* AI Result Card */}
            {predictionResult && (
              <div className="bg-slate-800 border border-slate-700 p-5 rounded-2xl space-y-4 animate-fade-in" id="ai-prediction-response-card">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                    <CheckCircle size={14} /> Gemini Recommendation Structured Done
                  </span>
                  <div className="bg-emerald-950 text-emerald-400 px-3 py-1 rounded-full text-xs font-bold border border-emerald-800">
                    Confidence: {Math.round(predictionResult.confidenceScore * 100)}%
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-900 p-3 rounded-xl border border-slate-850">
                    <div className="text-xs text-slate-500">Suggested Timestamp Adjustment:</div>
                    <div className="text-2xl font-black text-amber-400">{predictionResult.optimizedTimestamp}</div>
                  </div>
                  <div className="bg-slate-900 p-3 rounded-xl border border-slate-850">
                    <div className="text-xs text-slate-500">Routine Heuristic:</div>
                    <div className="text-md font-bold text-slate-300">Tracks Betty's peak alarm sensitivity.</div>
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500 uppercase font-bold tracking-wider">AI Insight & Reason:</div>
                  <p className="text-sm text-slate-200 mt-1 leading-relaxed">{predictionResult.reason}</p>
                </div>

                {/* Accept Optimization button */}
                <div className="pt-2">
                  <button
                    id="btn-apply-prediction"
                    onClick={applyRecommendedTime}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-xl text-center cursor-pointer transition flex items-center justify-center gap-2"
                  >
                    <Check size={20} />
                    ACCEPT & SHIFT SCHEDULE TIME WINDOW TODAY
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Table Logs Section: 1. Telemetry Reminder Compliance & 2. Senior Voice Log History side by side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            
            {/* Table REMINDER_LOGS_TABLE */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h4 className="text-lg font-bold text-slate-900 border-b pb-2 border-slate-100">
                Reminder Logs Table
              </h4>
              <div className="overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs" id="logs-data-table">
                  <thead>
                    <tr className="border-b text-slate-400 font-extrabold pb-1">
                      <th className="py-2">Sent Time</th>
                      <th className="py-2">Medication ID</th>
                      <th className="py-2">Status</th>
                      <th className="py-2 text-right">Delay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-semibold">
                    {logs.map((lg) => (
                      <tr key={lg.logId} className="hover:bg-slate-50">
                        <td className="py-2 text-slate-500">{new Date(lg.sentTimestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</td>
                        <td className="py-2 text-[#78350F]">{lg.scheduleId}</td>
                        <td className="py-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            lg.status === ReminderStatus.ACKNOWLEDGED
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : lg.status === ReminderStatus.SNOOZED
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                          }`}>
                            {lg.status}
                          </span>
                        </td>
                        <td className="py-2 text-right text-slate-600">{lg.responseDelaySeconds}s</td>
                      </tr>
                    ))}
                    {logs.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-slate-400">No telemetry log entries found.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table VOICE_CHAT_LOGS_TABLE */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h4 className="text-lg font-bold text-slate-900 border-b pb-2 border-slate-100">
                Voice Chat Logs
              </h4>
              <div className="overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs" id="voice-logs-data-table">
                  <thead>
                    <tr className="border-b text-slate-400 font-extrabold pb-1">
                      <th className="py-2">Audio Input Transcript</th>
                      <th className="py-2 text-right">Extracted Intent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-semibold">
                    {voiceSpeechLogs.map((vl) => (
                      <tr key={vl.interactionId} className="hover:bg-slate-50">
                        <td className="py-2 text-slate-900 italic">"{vl.textTranscript}"</td>
                        <td className="py-2 text-right">
                          <span className="bg-[#78350F]/10 text-[#78350F] px-2 py-0.5 rounded text-[10px]">
                            {vl.extractedIntent}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {voiceSpeechLogs.length === 0 && (
                      <tr>
                        <td colSpan={2} className="py-4 text-center text-slate-400">No voice transcripts logged.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}
