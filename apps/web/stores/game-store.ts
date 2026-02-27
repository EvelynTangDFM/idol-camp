import { create } from "zustand";

type SkillStats = {
  vocal: number;
  dance: number;
  rap: number;
  visual: number;
  variety: number;
};

type StatusItem = {
  label: string;
  level: "green" | "yellow" | "orange" | "red";
};

export type GameStateResponse = {
  idol: {
    id: string;
    name: string;
    day: number;
    publicStats: {
      popularity: number;
      skills: SkillStats;
    };
    statusText: {
      energy: StatusItem;
      sanity: StatusItem;
      trust: StatusItem;
    };
  };
  user: { id: string; funds: number };
  timelineEvents: Array<{
    id: string;
    type: string;
    severity: string;
    timestamp: string;
    content: Record<string, unknown>;
  }>;
  billboard: Array<{ rank: number; keyword: string; heat: number }>;
  marketActions: Array<{
    id: string;
    actionId: string;
    name: string;
    costFunds: number;
  }>;
  leaderboard: Array<{
    rank: number;
    name: string;
    popularity: number;
    score: number;
    isPlayer: boolean;
    isNpc: boolean;
  }>;
  pendingDecision:
    | {
        id: string;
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
      }
    | null;
  storylineOverlay:
    | {
        id: string;
        type: string;
        severity: string;
        timestamp: string;
        content: Record<string, unknown>;
      }
    | null;
  finalSettlement:
    | {
        id: string;
        type: string;
        severity: string;
        timestamp: string;
        content: Record<string, unknown>;
      }
    | null;
  isChatLocked: boolean;
  chatLockExpiry: number | null;
  messages: Array<{
    id: string;
    sender: string;
    content: string;
    readStatus?: string | null;
    timestamp: string;
  }>;
};

type GameStore = {
  data: GameStateResponse | null;
  loading: boolean;
  error: string;
  setLoading: (loading: boolean) => void;
  setError: (error: string) => void;
  setData: (data: GameStateResponse) => void;
  addMessage: (message: GameStateResponse["messages"][number]) => void;
  markMessageRead: (messageId: string) => void;
  addTimelineEvent: (event: GameStateResponse["timelineEvents"][number]) => void;
  setChatLockState: (isLocked: boolean, lockExpiry: number | null) => void;
  setPendingDecision: (decision: GameStateResponse["pendingDecision"]) => void;
  setStorylineOverlay: (event: GameStateResponse["storylineOverlay"]) => void;
  setFinalSettlement: (event: GameStateResponse["finalSettlement"]) => void;
  setDay: (day: number) => void;
  updateStats: (payload: {
    publicStats: GameStateResponse["idol"]["publicStats"];
    funds?: number;
  }) => void;
  setBillboard: (billboard: GameStateResponse["billboard"]) => void;
  setLeaderboard: (leaderboard: GameStateResponse["leaderboard"]) => void;
};

export const useGameStore = create<GameStore>((set) => ({
  data: null,
  loading: true,
  error: "",
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
  setData: (data) => set({ data, loading: false, error: "" }),
  addMessage: (message) =>
    set((state) => {
      if (!state.data) return state;
      const exists = state.data.messages.some((item) => item.id === message.id);
      if (exists) return state;
      return {
        ...state,
        data: {
          ...state.data,
          messages: [...state.data.messages, message],
        },
      };
    }),
  markMessageRead: (messageId) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          messages: state.data.messages.map((message) =>
            message.id === messageId
              ? {
                  ...message,
                  readStatus: "read",
                }
              : message,
          ),
        },
      };
    }),
  addTimelineEvent: (event) =>
    set((state) => {
      if (!state.data) return state;
      const exists = state.data.timelineEvents.some((item) => item.id === event.id);
      if (exists) return state;
      return {
        ...state,
        data: {
          ...state.data,
          timelineEvents: [event, ...state.data.timelineEvents],
        },
      };
    }),
  setChatLockState: (isLocked, lockExpiry) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          isChatLocked: isLocked,
          chatLockExpiry: lockExpiry,
        },
      };
    }),
  setPendingDecision: (decision) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          pendingDecision: decision,
        },
      };
    }),
  setStorylineOverlay: (event) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          storylineOverlay: event,
        },
      };
    }),
  setFinalSettlement: (event) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          finalSettlement: event,
        },
      };
    }),
  setDay: (day) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          idol: {
            ...state.data.idol,
            day,
          },
        },
      };
    }),
  updateStats: (payload) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          idol: {
            ...state.data.idol,
            publicStats: payload.publicStats,
          },
          user:
            typeof payload.funds === "number"
              ? { ...state.data.user, funds: payload.funds }
              : state.data.user,
        },
      };
    }),
  setBillboard: (billboard) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          billboard,
        },
      };
    }),
  setLeaderboard: (leaderboard) =>
    set((state) => {
      if (!state.data) return state;
      return {
        ...state,
        data: {
          ...state.data,
          leaderboard,
        },
      };
    }),
}));
