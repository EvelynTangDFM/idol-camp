# Idol Camp · 偶像训练营

偶像经纪人模拟 Web 游戏。玩家扮演经纪人，带领一位 AI 驱动的虚拟选秀偶像经历 30 天赛程，通过聊天、行程安排与资本运作影响其成长与最终排名。

- **养成博弈**：人气与技能可见，体力、理智、信任隐藏，需从对话与事件中推断真实状态  
- **AI 叙事**：多 Agent 协作生成对话、随机事件与公演叙事，每局故事不同  
- **实时推进**：游戏时间持续流动，偶像会主动发消息，离线时世界仍在运转  

## 技术栈

- 前端：React / Next.js + Tailwind
- 后端：NestJS + Prisma (PostgreSQL) + Redis + Socket.io
- AI：Vertex AI (Gemini) 驱动剧情与对话

## 开发

```bash
pnpm install
pnpm dev        # 同时启动 web + server
```

## 仓库结构

- `apps/web` — 前端
- `apps/server` — 后端 API、剧情与日程逻辑
