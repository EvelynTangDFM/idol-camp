import { GameStateResponse } from "@/stores/game-store";
import { useState } from "react";
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";

function toRadarData(skills: GameStateResponse["idol"]["publicStats"]["skills"]) {
  const values = [
    ["声乐", skills.vocal],
    ["舞蹈", skills.dance],
    ["说唱", skills.rap],
    ["形象", skills.visual],
    ["综艺", skills.variety],
  ] as const;
  const avg = Math.round(
    values.reduce((sum, [, value]) => sum + value, 0) / values.length,
  );

  return [...values.map(([name, value]) => ({ name, value })), { name: "综合", value: avg }];
}

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";

export function Dashboard({
  data,
  idolId,
}: {
  data: GameStateResponse;
  idolId: string;
}) {
  const radarData = toRadarData(data.idol.publicStats.skills);
  const [executingActionId, setExecutingActionId] = useState("");
  const [marketStatus, setMarketStatus] = useState("");

  async function handleMarketExecute(actionId: string) {
    setExecutingActionId(actionId);
    setMarketStatus("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/market/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ idolId, actionId }),
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.message ?? "操作失败");
      }
      const settleAt =
        typeof json.settleAt === "number"
          ? new Date(json.settleAt).toLocaleTimeString()
          : "约 1 小时后";
      setMarketStatus(`已入队，预计 ${settleAt} 结算`);
    } catch (error) {
      setMarketStatus(error instanceof Error ? error.message : "操作失败");
    } finally {
      setExecutingActionId("");
    }
  }

  return (
    <section className="h-full space-y-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <p className="text-xs text-zinc-500">进度</p>
        <p className="text-xl font-semibold">
          第 {data.idol.day} 天 / 30 · {data.idol.name}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
          <p className="text-xs text-zinc-500">人气值</p>
          <p className="text-xl font-semibold">
            {data.idol.publicStats.popularity.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
          <p className="text-xs text-zinc-500">资金余额</p>
          <p className="text-xl font-semibold">¥{data.user.funds.toLocaleString()}</p>
        </div>
      </div>

      <div className="h-56 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <p className="mb-2 text-xs text-zinc-500">技能雷达图</p>
        <ResponsiveContainer width="100%" height="90%">
          <RadarChart data={radarData}>
            <PolarGrid />
            <PolarAngleAxis dataKey="name" />
            <Radar dataKey="value" stroke="#818cf8" fill="#818cf8" fillOpacity={0.4} />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <p className="mb-2 text-xs text-zinc-500">资本操作</p>
        <div className="space-y-2">
          {data.marketActions.map((action) => (
            <button
              key={action.id}
              onClick={() => void handleMarketExecute(action.actionId)}
              disabled={executingActionId === action.actionId}
              className="w-full rounded-md border border-zinc-700 bg-zinc-900 p-2 text-left text-sm hover:bg-zinc-800"
            >
              <span className="block">{action.name}</span>
              <span className="text-xs text-zinc-500">费用: ¥{action.costFunds}</span>
            </button>
          ))}
        </div>
        {marketStatus ? (
          <p className="mt-2 text-xs text-zinc-300">{marketStatus}</p>
        ) : null}
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <p className="mb-2 text-xs text-zinc-500">赛季排行榜（含 NPC）</p>
        <div className="space-y-1">
          {data.leaderboard.length === 0 ? (
            <p className="text-xs text-zinc-500">暂无排行数据</p>
          ) : (
            data.leaderboard.map((entry) => (
              <div
                key={`${entry.rank}-${entry.name}`}
                className={`flex items-center justify-between rounded-md border px-2 py-1 text-xs ${
                  entry.isPlayer
                    ? "border-indigo-600 bg-indigo-950/30"
                    : "border-zinc-800"
                }`}
              >
                <span>
                  #{entry.rank} {entry.name}
                  {entry.isPlayer ? " (你)" : ""}
                </span>
                <span className="text-zinc-400">
                  人气 {entry.popularity.toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <p className="mb-2 text-xs text-zinc-500">热搜榜</p>
        <div className="space-y-1">
          {data.billboard.length === 0 ? (
            <p className="text-xs text-zinc-500">暂无热搜词条</p>
          ) : (
            data.billboard.map((item) => (
              <div
                key={`${item.rank}-${item.keyword}`}
                className="flex items-center justify-between rounded-md border border-zinc-800 px-2 py-1 text-xs"
              >
                <span>
                  #{item.rank} {item.keyword}
                </span>
                <span className="text-zinc-500">{item.heat.toLocaleString()}</span>
              </div>
            ))
          )}
        </div>
      </div>

    </section>
  );
}
