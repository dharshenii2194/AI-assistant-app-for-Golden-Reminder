/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { UserProfile, CaregiverContact, MedicalSchedule, ReminderLog, ReminderStatus, TaskType, RiskLevel, VoiceChatLog } from "./types";
import { GoldenDatabase } from "./services/db";
import SeniorPortal from "./components/SeniorPortal";
import CaregiverPortal from "./components/CaregiverPortal";
import { Heart, Activity, User, Shield, Server, CheckSquare } from "lucide-react";

export default function App() {
  // Load initial relational states from SQLite/localStorage wrapper
  const [userProfile, setUserProfile] = useState<UserProfile>(() => GoldenDatabase.getProfiles()[0]);
  const [caregiverContact, setCaregiverContact] = useState<CaregiverContact>(() => GoldenDatabase.getCaregivers()[0]);
  const [schedules, setSchedules] = useState<MedicalSchedule[]>(() => GoldenDatabase.getSchedules());
  const [reminderLogs, setReminderLogs] = useState<ReminderLog[]>(() => GoldenDatabase.getReminderLogs());

  // Active view switcher state
  const [activePortal, setActivePortal] = useState<"senior" | "caregiver">("senior");

  // Multi-User state synchronization down to LocalStorage
  useEffect(() => {
    GoldenDatabase.saveProfiles([userProfile]);
  }, [userProfile]);

  useEffect(() => {
    GoldenDatabase.saveCaregivers([caregiverContact]);
  }, [caregiverContact]);

  useEffect(() => {
    GoldenDatabase.saveSchedules(schedules);
  }, [schedules]);

  useEffect(() => {
    GoldenDatabase.saveReminderLogs(reminderLogs);
  }, [reminderLogs]);

  // Handle Event Side effects
  const handleAddSchedule = (newSched: MedicalSchedule) => {
    setSchedules(prev => {
      const updated = [...prev, newSched];
      // Keep sorted by time format "HH:MM"
      return updated.sort((a, b) => a.targetTimestamp.localeCompare(b.targetTimestamp));
    });
  };

  const handleDeleteSchedule = (id: string) => {
    setSchedules(prev => prev.filter(s => s.scheduleId !== id));
    // clean related logs if needed
    setReminderLogs(prev => prev.filter(l => l.scheduleId !== id));
  };

  const handleUpdateSchedule = (updatedSched: MedicalSchedule) => {
    setSchedules(prev => {
      const filtered = prev.filter(s => s.scheduleId !== updatedSched.scheduleId);
      const withUpdated = [...filtered, updatedSched];
      return withUpdated.sort((a, b) => a.targetTimestamp.localeCompare(b.targetTimestamp));
    });
  };

  const handleConfirmTask = (scheduleId: string, delaySecs: number) => {
    const newLog: ReminderLog = {
      logId: "log_" + Date.now(),
      scheduleId,
      sentTimestamp: new Date().toISOString(),
      status: ReminderStatus.ACKNOWLEDGED,
      responseDelaySeconds: delaySecs
    };
    setReminderLogs(prev => [newLog, ...prev]);
  };

  const refreshDataset = () => {
    setUserProfile(GoldenDatabase.getProfiles()[0]);
    setCaregiverContact(GoldenDatabase.getCaregivers()[0]);
    setSchedules(GoldenDatabase.getSchedules());
    setReminderLogs(GoldenDatabase.getReminderLogs());
  };

  return (
    <div className="min-h-screen bg-[#FDFBF7] font-sans antialiased text-[#1E293B] pb-16">
      
      {/* Top Navigation Frame Switchers */}
      <header className="bg-white border-b border-amber-100 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          
          {/* Logo Brand Brand */}
          <div className="flex items-center gap-3">
            <span className="p-2.5 bg-[#78350F] text-[#FCD34D] rounded-2xl shadow-md">
              <Heart size={28} className="fill-[#FCD34D] animate-pulse" />
            </span>
            <div>
              <h1 className="text-xl font-black text-[#78350F] tracking-tight">
                Golden Reminder
              </h1>
              <p className="text-xs text-[#B45309] font-bold tracking-wider uppercase">
                AI Senior Assistant &bull; Portal Hub
              </p>
            </div>
          </div>

          {/* Double-Tab Sandbox switchers */}
          <div className="bg-amber-100/60 p-1.5 rounded-2xl flex items-center gap-2 border border-amber-200">
            <button
              id="switch-btn-senior"
              onClick={() => setActivePortal("senior")}
              className={`px-5 py-2.5 rounded-xl font-extrabold text-sm transition-all focus:outline-none cursor-pointer flex items-center gap-2 ${
                activePortal === "senior"
                  ? "bg-[#78350F] text-[#FFFBEB] shadow-md"
                  : "text-[#78350F] hover:bg-amber-100"
              }`}
            >
              👵🏽 Senior View (Betty)
            </button>
            <button
              id="switch-btn-caregiver"
              onClick={() => setActivePortal("caregiver")}
              className={`px-5 py-2.5 rounded-xl font-extrabold text-sm transition-all focus:outline-none cursor-pointer flex items-center gap-2 ${
                activePortal === "caregiver"
                  ? "bg-[#78350F] text-[#FFFBEB] shadow-md"
                  : "text-[#78350F] hover:bg-amber-100"
              }`}
            >
              👩🏽‍⚕️ Caregiver Command
            </button>
          </div>

          {/* Workspace sandbox info (Humor/Telemetry-light) */}
          <div className="hidden lg:flex items-center gap-2 text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-full border">
            <Shield size={14} className="text-[#78350F]" />
            <span>SQLite-Client Layer Online</span>
          </div>

        </div>
      </header>

      {/* Main Container Viewport routing */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Helper Banner for Sandbox flow review */}
        <div className="bg-amber-50 rounded-2xl p-4 mb-6 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="bg-amber-200 text-amber-900 text-[10px] font-black uppercase px-2 py-0.5 rounded tracking-widest">
              Reviewer Interactive Sandbox Guideline
            </span>
            <p className="text-sm font-semibold text-amber-950">
              You are testing custom workflows. You can switch to <span className="underline cursor-pointer" onClick={() => setActivePortal("caregiver")}>Caregiver Command</span> to add new medication reminders, view real-time adherence charts, or trigger AI optimum timing analyses.
            </p>
          </div>
          <button
            onClick={() => {
              // Reset DB to defaults
              localStorage.clear();
              refreshDataset();
              alert("Database successfully reset to initial Betty Smith baseline.");
            }}
            className="px-4 py-2 bg-white text-xs border border-amber-200 hover:bg-neutral-50 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer text-[#78350F]"
          >
            Reset Database Baseline
          </button>
        </div>

        {activePortal === "senior" ? (
          <SeniorPortal
            user={userProfile}
            schedules={schedules}
            onAddSchedule={handleAddSchedule}
            onConfirmTask={handleConfirmTask}
            onRefreshSchedules={refreshDataset}
            logs={reminderLogs}
          />
        ) : (
          <CaregiverPortal
            user={userProfile}
            caregiver={caregiverContact}
            schedules={schedules}
            logs={reminderLogs}
            onUpdateUserProfile={setUserProfile}
            onUpdateCaregiver={setCaregiverContact}
            onAddSchedule={handleAddSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onUpdateSchedule={handleUpdateSchedule}
            onRefreshData={refreshDataset}
          />
        )}

      </main>

      {/* Elegant Footer conforming to strict Non-visual noise */}
      <footer className="text-center text-xs text-slate-400 font-semibold space-y-1 py-4 border-t border-slate-200 bg-white">
        <p>Golden Reminder &bull; Dedicated Senior Supportive Living Workspace</p>
      </footer>
    </div>
  );
}
