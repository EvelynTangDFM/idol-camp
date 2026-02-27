"use client";

import { useEffect } from "react";
import { useGameStore, type GameStateResponse } from "@/stores/game-store";
import { LiveMonitor } from "./live-monitor";
import { ChatWindow } from "./chat-window";
import { Dashboard } from "./dashboard";
import { useState } from "react";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";

export function GameLayout({ idolId }: { idolId: string }) {
  const {
    data,
    loading,
    error,
    setData,
    setError,
    setLoading,
    setStorylineOverlay,
    setFinalSettlement,
  } = useGameStore();
  const [activeTab, setActiveTab] = useState<"monitor" | "chat" | "dashboard">(
    "monitor",
  );
  const [schedule, setSchedule] = useState<
    Array<{
      id: string;
      activity: string;
      startTime: string;
      endTime: string;
      isCompleted: boolean;
    }>
  >([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [stateResponse, scheduleResponse] = await Promise.all([
          fetch(`${apiBaseUrl}/api/game/state/${idolId}`, { cache: "no-store" }),
          fetch(`${apiBaseUrl}/api/schedule/${idolId}`, { cache: "no-store" }),
        ]);
        const [stateJson, scheduleJson] = await Promise.all([
          stateResponse.json(),
          scheduleResponse.json(),
        ]);
        if (!stateResponse.ok) {
          throw new Error(stateJson.message ?? "Failed to load game state.");
        }
        if (!cancelled) {
          setData(stateJson as GameStateResponse);
          setSchedule(Array.isArray(scheduleJson.schedules) ? scheduleJson.schedules : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load.");
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [idolId, setData, setError, setLoading]);

  if (loading) {
    return (
      <main className="min-h-screen bg-zinc-950 p-8 text-zinc-100">
        <p className="text-zinc-400">Loading game state...</p>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-zinc-950 p-8 text-zinc-100">
        <div className="max-w-xl rounded-lg border border-red-800 bg-red-950/30 p-4">
          <p className="font-medium">加载失败</p>
          <p className="text-sm text-red-200">{error || "Unknown error"}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 p-4 text-zinc-100">
      {data.storylineOverlay ? (
        <div className="mb-4 rounded-xl border border-purple-700 bg-purple-950/30 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-purple-300">剧情事件</p>
              <p className="text-base font-semibold">
                {typeof data.storylineOverlay.content.title === "string"
                  ? data.storylineOverlay.content.title
                  : "主线推进"}
              </p>
              <p className="mt-1 text-sm text-zinc-200">
                {typeof data.storylineOverlay.content.scene_text === "string"
                  ? data.storylineOverlay.content.scene_text
                  : typeof data.storylineOverlay.content.description === "string"
                    ? data.storylineOverlay.content.description
                    : ""}
              </p>
            </div>
            <button
              onClick={() => setStorylineOverlay(null)}
              className="rounded-md border border-purple-600 px-2 py-1 text-xs text-purple-200"
            >
              关闭
            </button>
          </div>
        </div>
      ) : null}
      {data.finalSettlement ? (
        <div className="mb-4 rounded-xl border border-emerald-700 bg-emerald-950/30 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-emerald-300">赛季结算</p>
              <p className="text-base font-semibold">
                {typeof data.finalSettlement.content.title === "string"
                  ? data.finalSettlement.content.title
                  : "最终结算"}
              </p>
              <p className="mt-1 text-sm text-zinc-200">
                {typeof data.finalSettlement.content.description === "string"
                  ? data.finalSettlement.content.description
                  : ""}
              </p>
              <p className="mt-2 text-xs text-zinc-300">
                最终名次 #
                {typeof data.finalSettlement.content.final_rank === "number"
                  ? data.finalSettlement.content.final_rank
                  : "-"}
                {" · "}
                最终评分
                {typeof data.finalSettlement.content.final_score === "number"
                  ? ` ${data.finalSettlement.content.final_score}`
                  : " -"}
              </p>
            </div>
            <button
              onClick={() => setFinalSettlement(null)}
              className="rounded-md border border-emerald-600 px-2 py-1 text-xs text-emerald-200"
            >
              关闭
            </button>
          </div>
        </div>
      ) : null}
      <div className="mb-3 flex gap-2 lg:hidden">
        <button
          onClick={() => setActiveTab("monitor")}
          className={`rounded-md px-3 py-1 text-sm ${
            activeTab === "monitor"
              ? "bg-indigo-600 text-white"
              : "border border-zinc-700 bg-zinc-900 text-zinc-300"
          }`}
        >
          监控
        </button>
        <button
          onClick={() => setActiveTab("chat")}
          className={`rounded-md px-3 py-1 text-sm ${
            activeTab === "chat"
              ? "bg-indigo-600 text-white"
              : "border border-zinc-700 bg-zinc-900 text-zinc-300"
          }`}
        >
          聊天
        </button>
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`rounded-md px-3 py-1 text-sm ${
            activeTab === "dashboard"
              ? "bg-indigo-600 text-white"
              : "border border-zinc-700 bg-zinc-900 text-zinc-300"
          }`}
        >
          数据台
        </button>
      </div>

      <div className="lg:hidden">
        {activeTab === "monitor" ? (
          <LiveMonitor data={data} schedule={schedule} />
        ) : null}
        {activeTab === "chat" ? <ChatWindow data={data} idolId={idolId} onScheduleUpdated={setSchedule} /> : null}
        {activeTab === "dashboard" ? (
          <Dashboard data={data} idolId={idolId} />
        ) : null}
      </div>

      <div className="hidden h-[calc(100vh-2rem)] grid-cols-12 gap-4 lg:grid">
        <div className="col-span-4 h-full min-h-0">
          <LiveMonitor data={data} schedule={schedule} />
        </div>
        <div className="col-span-4 h-full min-h-0">
          <ChatWindow data={data} idolId={idolId} onScheduleUpdated={setSchedule} />
        </div>
        <div className="col-span-4 h-full min-h-0">
          <Dashboard data={data} idolId={idolId} />
        </div>
      </div>
    </main>
  );
}
