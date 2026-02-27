import { GameStateResponse } from "@/stores/game-store";

function barColor(level: "green" | "yellow" | "orange" | "red") {
  if (level === "green") return "bg-emerald-500";
  if (level === "yellow") return "bg-yellow-500";
  if (level === "orange") return "bg-orange-500";
  return "bg-red-500";
}

const activityLabels: Record<string, string> = {
  VOCAL_TRAINING: "声乐训练",
  DANCE_TRAINING: "舞蹈训练",
  RAP_TRAINING: "说唱训练",
  VISUAL_TRAINING: "形象训练",
  VARIETY_TRAINING: "综艺训练",
  LUNCH_BREAK: "午餐休息",
  DINNER_BREAK: "晚餐休息",
  REST: "休息",
  FREE_TIME: "自由时间",
  SLEEP: "睡眠",
  BEAUTY_CARE: "形象管理",
  MEDIA_INTERVIEW: "媒体采访",
  FAN_MEETING: "粉丝见面",
  RECORDING: "录制",
  PHOTOSHOOT: "拍摄",
  MORNING_ROUTINE: "晨间准备",
};

function activityLabel(activity: string) {
  return activityLabels[activity] ?? activity;
}

function timelineTitle(content: Record<string, unknown>) {
  return typeof content.title === "string" ? content.title : "事件";
}

function timelineDesc(content: Record<string, unknown>) {
  return typeof content.description === "string"
    ? content.description
    : typeof content.scene_text === "string"
      ? content.scene_text
      : "";
}

export function LiveMonitor({
  data,
  schedule,
}: {
  data: GameStateResponse;
  schedule: Array<{
    id: string;
    activity: string;
    startTime: string;
    endTime: string;
    isCompleted: boolean;
  }>;
}) {
  const status = data.idol.statusText;
  const now = Date.now();

  return (
    <section className="h-full space-y-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <p className="text-xs text-zinc-400">视频占位区（Phase 1）</p>
        <div className="h-40 rounded-md bg-gradient-to-br from-zinc-800 to-zinc-700" />
      </div>

      <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <h3 className="text-sm font-medium">状态指示条</h3>
        {([
          ["体力", status.energy],
          ["理智", status.sanity],
          ["信任", status.trust],
        ] as const).map(([title, value]) => (
          <div key={title} className="space-y-1">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>{title}</span>
              <span>{value.label}</span>
            </div>
            <div className="h-2 rounded-full bg-zinc-800">
              <div
                className={`h-2 rounded-full ${barColor(value.level)}`}
                style={{
                  width:
                    value.level === "green"
                      ? "90%"
                      : value.level === "yellow"
                        ? "60%"
                        : value.level === "orange"
                          ? "30%"
                          : "15%",
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <h3 className="text-sm font-medium">今日行程</h3>
        <div className="space-y-1">
          {schedule.map((item) => {
            const start = new Date(item.startTime).getTime();
            const end = new Date(item.endTime).getTime();
            const current = now >= start && now <= end;
            return (
              <div
                key={item.id}
                className={`rounded-md border px-2 py-1 text-xs ${
                  current
                    ? "border-indigo-500 bg-indigo-500/10"
                    : "border-zinc-800 bg-zinc-900"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>{activityLabel(item.activity)}</span>
                  <span className="text-zinc-500">
                    {new Date(item.startTime).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {" - "}
                    {new Date(item.endTime).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3">
        <h3 className="text-sm font-medium">时间轴</h3>
        {data.timelineEvents.length === 0 ? (
          <p className="text-xs text-zinc-500">暂无事件</p>
        ) : (
          data.timelineEvents.map((event) => (
            <article key={event.id} className="rounded-md border border-zinc-800 p-2">
              <p className="text-xs text-zinc-500">
                {new Date(event.timestamp).toLocaleTimeString()}
              </p>
              <p className="text-sm font-medium">{timelineTitle(event.content)}</p>
              <p className="text-xs text-zinc-400">{timelineDesc(event.content)}</p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
