export enum SocketEvent {
  ChatMessage = "CHAT_MESSAGE",
  ChatRead = "CHAT_READ",
  ChatLocked = "CHAT_LOCKED",
  ChatUnlocked = "CHAT_UNLOCKED",
  DecisionPush = "DECISION_PUSH",
  DecisionResult = "DECISION_RESULT",
  TimelineAlert = "TIMELINE_ALERT",
  StatsUpdate = "STATS_UPDATE",
  PrivateStatsUpdate = "PRIVATE_STATS_UPDATE",
  BillboardUpdate = "BILLBOARD_UPDATE",
  DayAdvance = "DAY_ADVANCE",
  StorylineEvent = "STORYLINE_EVENT",
}

export type HealthResponse = {
  status: string;
  service?: string;
  timestamp?: string;
  detail?: string;
};
