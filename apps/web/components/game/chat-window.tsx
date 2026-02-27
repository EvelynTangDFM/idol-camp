import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useGameStore, type GameStateResponse } from "@/stores/game-store";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";

type ChatReadPayload = {
  messageId: string;
  readStatus: string;
};

type ChatLockPayload = {
  idolId: string;
  lockExpiry?: number;
};

type DecisionEvent = {
  id: string;
  idolId: string;
  type: string;
  severity: string;
  timestamp: string;
  content: {
    phase: string;
    prompt: string;
    options: Array<{
      key: string;
      label: string;
      effects?: Record<string, number>;
    }>;
    chosen?: string | null;
    outcome_text?: string | null;
  };
};

type TimelineToast = {
  id: string;
  title: string;
  description: string;
};

function getEventTitle(event: {
  type?: string;
  content?: Record<string, unknown>;
}) {
  const content = event.content ?? {};
  if (typeof content.title === "string" && content.title.trim()) return content.title;
  if (event.type === "DECISION") return "新的剧情决策";
  if (event.type === "GAME_OVER") return "赛季结算";
  return "事件更新";
}

function getEventDescription(event: {
  content?: Record<string, unknown>;
  severity?: string;
}) {
  const content = event.content ?? {};
  if (typeof content.description === "string" && content.description.trim()) {
    return content.description;
  }
  if (typeof content.scene_text === "string" && content.scene_text.trim()) {
    return content.scene_text;
  }
  if (typeof content.prompt === "string" && content.prompt.trim()) {
    return content.prompt;
  }
  if (event.severity) {
    return `严重度：${event.severity}`;
  }
  return "请查看时间轴详情";
}

export function ChatWindow({
  data,
  idolId,
  onScheduleUpdated,
}: {
  data: GameStateResponse;
  idolId: string;
  onScheduleUpdated?: (schedules: Array<{
    id: string;
    activity: string;
    startTime: string;
    endTime: string;
    isCompleted: boolean;
  }>) => void;
}) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [nowTs, setNowTs] = useState(Date.now());
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionOutcome, setDecisionOutcome] = useState("");
  const [interveneStatus, setInterveneStatus] = useState("");
  const [timelineToast, setTimelineToast] = useState<TimelineToast | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const {
    addMessage,
    markMessageRead,
    addTimelineEvent,
    setChatLockState,
    setPendingDecision,
    setStorylineOverlay,
    setFinalSettlement,
    setDay,
    updateStats,
    setBillboard,
    setLeaderboard,
  } = useGameStore();

  useEffect(() => {
    if (!timelineToast) return;
    const timer = setTimeout(() => {
      setTimelineToast((current) =>
        current?.id === timelineToast.id ? null : current,
      );
    }, 4200);
    return () => clearTimeout(timer);
  }, [timelineToast]);

  useEffect(() => {
    const socket: Socket = io(apiBaseUrl, {
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      socket.emit("JOIN_IDOL_ROOM", { idolId });
    });

    socket.on("CHAT_MESSAGE", (message) => {
      if (message?.idolId === idolId) {
        addMessage(message);
      }
    });

    socket.on("CHAT_READ", (payload: ChatReadPayload) => {
      if (payload?.messageId) {
        markMessageRead(payload.messageId);
      }
    });

    socket.on("TIMELINE_ALERT", (event) => {
      if (event?.idolId === idolId) {
        addTimelineEvent(event);
        setTimelineToast({
          id: event.id ?? `${Date.now()}`,
          title: getEventTitle(event),
          description: getEventDescription(event),
        });
      }
    });

    socket.on("STORYLINE_EVENT", (event) => {
      if (event?.idolId === idolId) {
        addTimelineEvent(event);
        setStorylineOverlay(event);
        setTimelineToast({
          id: event.id ?? `${Date.now()}`,
          title: getEventTitle(event),
          description: getEventDescription(event),
        });
      }
    });

    socket.on("DECISION_PUSH", (event: DecisionEvent) => {
      if (event?.idolId === idolId) {
        setPendingDecision(event);
      }
    });

    socket.on("DECISION_RESULT", (event: DecisionEvent) => {
      if (event?.idolId === idolId) {
        setPendingDecision(null);
        const outcome =
          typeof event.content?.outcome_text === "string"
            ? event.content.outcome_text
            : "";
        setDecisionOutcome(outcome);
        addTimelineEvent(event);
        setTimelineToast({
          id: event.id ?? `${Date.now()}`,
          title: getEventTitle(event),
          description: getEventDescription(event),
        });
      }
    });

    socket.on("DAY_ADVANCE", (payload: { idolId: string; day: number }) => {
      if (payload?.idolId === idolId && typeof payload.day === "number") {
        setDay(payload.day);
      }
    });

    socket.on("STATS_UPDATE", (payload) => {
      if (payload?.idolId === idolId && payload?.publicStats) {
        updateStats({
          publicStats: payload.publicStats,
          funds: typeof payload.funds === "number" ? payload.funds : undefined,
        });
      }
    });

    socket.on("BILLBOARD_UPDATE", (payload) => {
      if (Array.isArray(payload)) {
        setBillboard(payload);
      }
    });

    socket.on("LEADERBOARD_UPDATE", (payload) => {
      if (Array.isArray(payload)) {
        setLeaderboard(payload);
      }
    });

    socket.on("GAME_SETTLED", (event) => {
      if (event?.idolId === idolId) {
        setFinalSettlement(event);
        addTimelineEvent(event);
        setTimelineToast({
          id: event.id ?? `${Date.now()}`,
          title: getEventTitle(event),
          description: getEventDescription(event),
        });
      }
    });

    socket.on("CHAT_LOCKED", (payload: ChatLockPayload) => {
      if (payload?.idolId === idolId) {
        setChatLockState(true, payload.lockExpiry ?? null);
      }
    });

    socket.on("CHAT_UNLOCKED", (payload: ChatLockPayload) => {
      if (payload?.idolId === idolId) {
        setChatLockState(false, null);
      }
    });

    socket.on("SCHEDULE_UPDATE", (payload) => {
      if (Array.isArray(payload)) {
        onScheduleUpdated?.(payload);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [
    idolId,
    addMessage,
    markMessageRead,
    addTimelineEvent,
    setChatLockState,
    setPendingDecision,
    setStorylineOverlay,
    setFinalSettlement,
    setDay,
    updateStats,
    setBillboard,
    setLeaderboard,
    onScheduleUpdated,
  ]);

  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const isNearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < 120;
    if (isNearBottom) {
      container.scrollTop = container.scrollHeight;
    }
  }, [data.messages.length]);

  async function handleSend() {
    const content = input.trim();
    if (!content) return;
    if (data.isChatLocked) return;
    setSending(true);
    setSendError("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/chat/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          idolId,
          content,
        }),
      });

      if (!response.ok) {
        const json = await response.json();
        if (json.message === 'CHAT_LOCKED') {
          setChatLockState(true, json.lockExpiry ?? null);
        }
        throw new Error(json.message ?? "发送失败");
      }

      const json = await response.json();
      if (json.intervene) {
        setInterveneStatus(
          json.intervene.accept
            ? `行程已调整`
            : `干预被拒绝：${json.intervene.reason ?? ""}`
        );
        setTimeout(() => setInterveneStatus(""), 5000);
      }

      setInput("");
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "发送失败");
    } finally {
      setSending(false);
    }
  }

  async function handleChooseDecision(optionKey: string) {
    if (!data.pendingDecision) return;
    setDecisionLoading(true);
    setDecisionOutcome("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/decision/choose`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          idolId,
          decisionEventId: data.pendingDecision.id,
          optionKey,
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.message ?? "决策提交失败");
      }
      setPendingDecision(null);
      const outcome =
        typeof json.content?.outcome_text === "string" ? json.content.outcome_text : "";
      setDecisionOutcome(outcome);
      addTimelineEvent(json);
    } catch (error) {
      setDecisionOutcome(error instanceof Error ? error.message : "决策提交失败");
    } finally {
      setDecisionLoading(false);
    }
  }

  return (
    <section className="relative flex h-full min-h-0 flex-col rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      {timelineToast ? (
        <div className="pointer-events-none absolute left-4 right-4 top-12 z-20 rounded-lg border border-indigo-500/60 bg-indigo-950/90 p-3 shadow-lg backdrop-blur">
          <p className="text-sm font-semibold text-indigo-100">{timelineToast.title}</p>
          <p className="mt-1 line-clamp-2 text-xs text-indigo-200/90">
            {timelineToast.description}
          </p>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setTimelineToast(null)}
              className="pointer-events-auto rounded-md border border-indigo-300/60 bg-indigo-700/60 px-2 py-1 text-xs text-indigo-50 hover:bg-indigo-600/70"
            >
              确认
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <h3 className="shrink-0 text-sm font-medium">聊天页</h3>
        <div
          ref={scrollContainerRef}
          className="min-h-0 flex-1 space-y-2 overflow-y-scroll overflow-x-hidden rounded-lg border border-zinc-800 bg-zinc-950 p-3"
        >
          {data.messages.length === 0 ? (
            <p className="text-xs text-zinc-500">暂无消息，开始和偶像聊天吧。</p>
          ) : (
            data.messages.map((message) => (
              <article key={message.id} className="rounded-md border border-zinc-800 p-2">
                <p className="text-[11px] text-zinc-500">
                  {message.sender === "USER" ? "你" : data.idol.name}
                  {message.sender === "USER" && (
                    <span className="ml-2 text-[10px] text-zinc-400">
                      {message.readStatus === "read" ? "✓✓ 已读" : "✓ 已送达"}
                    </span>
                  )}
                </p>
                <p className="text-sm">{message.content}</p>
              </article>
            ))
          )}
        </div>
        {data.pendingDecision ? (
          <div className="shrink-0 rounded-lg border border-indigo-700 bg-indigo-950/20 p-3">
            <p className="text-sm font-medium">剧情决策</p>
            <p className="mt-1 text-xs text-zinc-300">{data.pendingDecision.content.prompt}</p>
            <div className="mt-2 grid gap-2">
              {data.pendingDecision.content.options.map((option) => (
                <button
                  key={option.key}
                  onClick={() => void handleChooseDecision(option.key)}
                  disabled={decisionLoading}
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-left text-sm disabled:opacity-50"
                >
                  <span className="mr-2 text-xs text-zinc-500">{option.key}</span>
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void handleSend();
                }
              }}
              className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none"
              placeholder="给偶像发消息... (输入 /干预 改行程)"
              disabled={sending || data.isChatLocked}
            />
            <button
              onClick={() => void handleSend()}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium disabled:opacity-50"
              disabled={sending || !input.trim() || data.isChatLocked}
            >
              发送
            </button>
          </div>
          {data.isChatLocked ? (
            <p className="mt-2 text-xs text-amber-300">
              聊天锁定中
              {data.chatLockExpiry
                ? `，剩余 ${Math.max(0, Math.ceil((data.chatLockExpiry - nowTs) / 60000))} 分钟`
                : ""}
            </p>
          ) : null}
          {sendError ? (
            <p className="mt-2 text-xs text-red-300">{sendError}</p>
          ) : null}
          {decisionOutcome ? (
            <p className="mt-2 text-xs text-emerald-300">{decisionOutcome}</p>
          ) : null}
          {interveneStatus ? (
            <p className="mt-2 text-xs text-sky-300">{interveneStatus}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
