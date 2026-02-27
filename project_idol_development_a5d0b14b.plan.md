---
name: Project IDOL Development
overview: Project IDOL 全三期开发计划：从项目脚手架到完整可玩的偶像经纪人模拟 Web 游戏。前端 Next.js + TailwindCSS，后端 NestJS，AI 使用 Google Gemini，本地 Docker Compose 运行。
todos:
  - id: m0-scaffold
    content: "Milestone 0: 项目脚手架 - Docker Compose + pnpm workspace + Next.js + NestJS + Prisma 初始化"
    status: completed
  - id: m1-data-layer
    content: "Milestone 1: 完整 Prisma Schema + 种子数据 (标签库、行程配置、剧本模板、资本操作模板)"
    status: completed
  - id: m2-gacha
    content: "Milestone 2: 抽卡流程 - 后端抽卡API + Initializer Agent (Gemini) + 前端抽卡UI + 动画"
    status: completed
  - id: m3-layout
    content: "Milestone 3: 三栏主界面 + 静态数据展示 (雷达图、人气值、状态条、Zustand store)"
    status: completed
  - id: m4-chat
    content: "Milestone 4: 聊天核心 - Socket.io + Persona Agent + 消息流 + 已读状态 + 打字机效果"
    status: completed
  - id: m5-schedule
    content: "Milestone 5: 行程系统 + 收益引擎 (自动结算 + Arbiter Agent 行程干预)"
    status: completed
  - id: m6-ambient
    content: "Milestone 6: Ambient Loop + 时间轴 (BullMQ Cron + 事件模板池 + Timeline UI + Toast)"
    status: completed
  - id: m7-curfew
    content: "Milestone 7: 查房警戒系统 (Redis vigilance + 聊天锁定)"
    status: completed
  - id: m8-storyline
    content: "Milestone 8: 剧本事件 + 公演引擎 + 决策系统 (Day推进 + 评级 + A/B决策 + Director Agent)"
    status: completed
  - id: m9-market
    content: "Milestone 9: 资本操作 (买热搜 + 延迟结算 + 热搜榜)"
    status: pending
  - id: m10-ai-full
    content: "Milestone 10: Phase 2 AI 全量接入 (Ambient/Initiative/Director Agent 替换规则引擎)"
    status: pending
  - id: m11-polish
    content: "Milestone 11: Phase 3 内容丰富 (Storyline Generator + 结算 + 排行榜 + 移动端 + 动画打磨)"
    status: pending
isProject: false
---

# Project IDOL 完整开发计划

## 技术栈确认


| 层    | 技术                                                                |
| ---- | ----------------------------------------------------------------- |
| 前端   | Next.js 14 (App Router) + TailwindCSS + Zustand + GSAP + Recharts |
| 后端   | NestJS + TypeScript + Prisma ORM                                  |
| 数据库  | PostgreSQL (JSONB) + Redis                                        |
| 消息队列 | BullMQ (基于 Redis)                                                 |
| 实时通讯 | Socket.io                                                         |
| AI   | Google Gemini API (gemini-2.0-flash 开发阶段, gemini-2.0-pro 生产)      |
| 本地运行 | Docker Compose (PG + Redis)                                       |


## 游戏时间与真实时间对齐

- **1 游戏日 = 1 真实日**：游戏内 24h 与真实世界 24h 一一对应，不做时间压缩或倍速。
- **游戏起始日**：Idol 表增加 `gameStartDate`（Date，仅日期）。**抽卡确认当天 = Day 1**，即 `gameStartDate` = 抽卡确认当天日期；当日历日期 > gameStartDate + (idol.day - 1) 时推进 Day。
- **Day 推进**：BullMQ 每天真实 00:00（cron `0 0 * * *`）执行：对每个偶像若「当前真实日期」已大于「当前 idol.day 对应的日期」则 `idol.day += 1`，重置 vigilance，检查当天 storyline_templates，day > 30 则结算。
- **Schedule**：每条 Schedule 的 `startTime` / `endTime` 使用真实日期时间。Day 推进时为「该日真实日期」生成当日行程（如 VOCAL_TRAINING 09:00–11:00、SLEEP 23:00–次日 07:00）。当前行程 = 查询 `startTime <= now() AND endTime >= now()`。
- **EventLog**：`timestamp` 使用 `now()`，既是真实时间也是游戏内时间；时间轴按 `timestamp` 排序展示。
- **Ambient Loop**：Cron 运行时用**当前真实时间**查「当前行程」（上述 Schedule 查询），再结合 privateStats/traits 抛骰子生成事件。
- **查房**：SLEEP 时段 = **真实时间 23:00–07:00**。该时段内发消息才累加 vigilance、可能触发查房。
- **资本操作延迟**：「1 小时后结算」= 真实 1 小时后执行 BullMQ job。


## 项目结构

```
idol2/
├── docker-compose.yml          # PG + Redis
├── apps/
│   ├── web/                    # Next.js 前端
│   │   ├── app/
│   │   │   ├── page.tsx        # 入口 -> GachaScreen
│   │   │   └── game/
│   │   │       └── [idolId]/
│   │   │           └── page.tsx # GameLayout 三栏主界面
│   │   ├── components/
│   │   │   ├── gacha/          # 抽卡相关组件
│   │   │   ├── monitor/        # 左栏：监控页
│   │   │   ├── chat/           # 中栏：聊天页
│   │   │   ├── dashboard/      # 右栏：数据中台
│   │   │   └── storyline/      # 全屏剧情弹窗
│   │   ├── stores/             # Zustand stores
│   │   └── lib/                # socket client, api helpers
│   │
│   └── server/                 # NestJS 后端
│       └── src/
│           ├── modules/
│           │   ├── gacha/      # 抽卡模块
│           │   ├── chat/       # 聊天 + WebSocket Gateway
│           │   ├── schedule/   # 行程管理
│           │   ├── event/      # 事件系统 (Ambient Loop, Storyline)
│           │   ├── market/     # 资本操作
│           │   ├── game/       # 游戏流程 (Day 推进, 结算)
│           │   └── idol/       # 偶像 CRUD + 数值引擎
│           ├── agents/         # 所有 AI Agent 封装
│           │   ├── agent.service.ts       # 统一 Gemini 调用入口
│           │   ├── persona.agent.ts       # Agent 1
│           │   ├── arbiter.agent.ts       # Agent 2
│           │   ├── director.agent.ts      # Agent 3
│           │   ├── ambient.agent.ts       # Agent 4
│           │   ├── initiative.agent.ts    # Agent 5
│           │   ├── storyline.agent.ts     # Agent 6
│           │   └── initializer.agent.ts   # Agent 7
│           ├── engines/        # 纯数值引擎 (不含 AI)
│           │   ├── performance.engine.ts  # 公演结算
│           │   ├── schedule.engine.ts     # 行程收益
│           │   └── market.engine.ts       # 资本结算
│           └── prisma/
│               ├── schema.prisma
│               └── seed.ts
├── packages/
│   └── shared/                 # 前后端共享类型定义
│       └── types/
└── package.json                # workspace root
```

---

## Milestone 0: 项目脚手架 (1-2 天)

**目标**：dev 环境能跑，前后端 Hello World。

- docker-compose.yml: PostgreSQL 15 + Redis 7
- pnpm workspace 初始化 (apps/web, apps/server, packages/shared)
- Next.js 14 初始化 + TailwindCSS 4 配置
- NestJS 初始化 + `GET /api/health`
- Prisma 初始化，先建 User + Idol 两张表，跑通 migrate
- packages/shared: 导出 Socket 事件名枚举、公共 TypeScript 类型
- `.env` 配置: DATABASE_URL, REDIS_URL, GEMINI_API_KEY

**验收**：`pnpm dev` 前后端都能跑，Prisma 连上 PG，前端能 fetch `/api/health`。

---

## Milestone 1: 完整数据层 + 种子数据 (2-3 天)

**目标**：所有数据库表就位，配置数据可查。

- 完整 Prisma Schema: User, Idol（含 `gameStartDate` Date 字段）, Schedule, EventLog, Message, StorylineTemplate, MarketActionTemplate, PersonaTag, ScheduleActivityConfig
- seed.ts 写入:
  - 9 个性格标签 (TSUNDERE, GLASS_HEART, TALKATIVE, ALOOF, HARD_WORKER, GENIUS, UNLUCKY, SOCIAL_BUTTERFLY, HIDE_PAIN, GREEN_TEA)
  - 5 个技能倾向标签 (BORN_BEAUTY, DANCE_MACHINE, MIC_KING, ALL_ROUNDER, RAP_GOD)
  - 3 个隐藏标签 (GREEN_TEA, SECRET_TALENT, JINX)
  - 10 个行程活动配置 (VOCAL_TRAINING, DANCE_TRAINING, REST, SLEEP 等)
  - 2-3 个资本操作模板 (ACT_HOT_SEARCH_VOCAL 等)
  - 5-8 个手写剧本 (Day 1/3/7/10/15/20/25/30)

**验收**：`prisma db seed` 成功，`prisma studio` 能看到所有种子数据。

---

## Milestone 2: 抽卡流程 (3-4 天)

**目标**：完整的"创建角色"体验。

后端:

- `POST /api/gacha/draw`: 按概率(COMMON 60%, RARE 30%, SSR 10%)抽取标签组合
- `POST /api/gacha/redraw`: 扣资金重抽
- `POST /api/gacha/confirm`: 调用 Initializer Agent (Gemini) 生成人设 JSON，写入 Idol 表
- `GET /api/gacha/pool`: 返回标签池信息
- agents/initializer.agent.ts: 封装 Gemini 调用，按文档 3.4 prompt 生成 persona_description + traits + initial_stats + persona_prompt_additions
- agents/agent.service.ts: 统一 Gemini 调用封装 (重试、JSON parse、schema 校验、fallback)

前端:

- `<GachaScreen>`: 整个抽卡页面容器
- `<NameInput>`: 输入偶像姓名
- `<CardDrawAnimation>`: 翻牌动画 (GSAP)
- `<TagReveal>`: 展示抽到的性格/技能标签，区分稀有度颜色
- `<PersonaPreview>`: 展示 AI 生成的人设描述
- `<ConfirmOrRedraw>`: 确认进入游戏 / 花钱重抽

**验收**：输入名字 -> 看到抽卡动画 -> 展示标签组合 -> AI 生成人设 -> 确认后数据入库。

---

## Milestone 3: 三栏主界面 + 静态数据展示 (3-4 天)

**目标**：游戏主界面框架完成，数据从 API 读取渲染。

后端:

- `GET /api/idol/:idolId/stats`: 返回 publicStats (人气、技能)
- `GET /api/idol/:idolId/status`: 返回模糊化的 privateStats 文案 (按文档第五章映射规则)
- `GET /api/game/state/:idolId`: 返回完整游戏状态

前端:

- `<GameLayout>`: 三栏 flex 布局 (左 30% / 中 40% / 右 30%)
- 右栏 `<Dashboard>`:
  - `<DayCounter>`: "Day 7 / 30"
  - `<AnimatedNumber>`: GSAP 数字缓动动画显示人气值
  - `<FundsDisplay>`: 资金余额
  - `<SkillRadar>`: Recharts 六维雷达图 (Vocal/Dance/Rap/Visual/Variety/综合)
  - `<Billboard>`: 热搜榜列表 (先空，预留)
  - `<MarketActions>`: 资本操作按钮区 (先空，预留)
- 左栏 `<LiveMonitor>`:
  - `<VideoPlaceholder>`: 静态图片占位
  - `<StatusIndicators>`: 三条模糊状态条 (体力/理智/信任)，颜色渐变 + 文案
  - `<Timeline>`: 时间轴容器 (先空，预留纵向滚动结构)
- 中栏 `<ChatWindow>`:
  - `<MessageList>`: 消息流容器 (先空)
  - `<MessageInput>`: 输入框 (先不发送)
- Zustand store 初始化: GameStore 按文档第十三章结构搭建

**验收**：抽卡确认后跳转到 `/game/[idolId]`，看到三栏布局，雷达图和数值正确渲染。

---

## Milestone 4: 聊天核心 - Persona Agent (4-5 天)

**目标**：能和偶像来回对话，回复风格符合人设。

后端:

- Socket.io WebSocket Gateway (NestJS):
  - 事件: CHAT_MESSAGE, CHAT_READ
  - 房间: 每个 idolId 一个房间
- `POST /api/chat/send`:
  1. 写入 Message 表 (sender: USER)
  2. 组装 Persona Agent prompt (system prompt + traits + privateStats + 最近 10 条消息 + 最近 3 条 EventLog)
  3. 调用 Gemini -> 解析 JSON {reply_text, mood_delta, interaction_quality}
  4. mood_delta 应用到 privateStats.sanity
  5. 写入 Message 表 (sender: IDOL)
  6. 先推 CHAT_READ -> 再推 CHAT_MESSAGE (模拟"已读后回复")
- `GET /api/chat/history/:idolId`: 分页返回聊天记录
- agents/persona.agent.ts: 被动回复 prompt + 主动消息 prompt 两种模式

前端:

- `<MessageList>` 渲染三种消息: `<UserMessage>`, `<IdolMessage>`, `<SystemMessage>`
- `<ReadReceipt>`: 已送达/已读状态
- `<MessageInput>`: 发送消息，发送后显示"已送达"
- Socket.io client 连接，监听 CHAT_MESSAGE / CHAT_READ 事件
- 收到偶像消息时自动滚动到底部 + 通知音
- 打字机效果: 偶像回复前显示"正在输入..."

**验收**：和偶像对话来回流畅，回复风格符合抽卡人设，已读状态正确。

---

## Milestone 5: 行程系统 + 收益引擎 (3-4 天)

**目标**：时间流动，训练产生技能增长。

后端:

- Idol 写入时设置 `gameStartDate` = 抽卡确认当天日期（抽卡日即 Day 1）。开局时为「Day 1 对应真实日期」按默认模板生成 Schedule，`startTime`/`endTime` 为真实日期时间（如 09:00–11:00、23:00–次日 07:00 SLEEP）。
- `GET /api/schedule/:idolId`: 返回当日行程（当日 = gameStartDate + (idol.day - 1) 对应的日期）。
- 当前行程查询：`Schedule` 中 `startTime <= now() AND endTime >= now()`（真实时间）。
- engines/schedule.engine.ts: 行程结算核心公式
`最终收益 = 基础收益 x 状态修正系数 x 互动加成系数 x 特质倍率`
- BullMQ repeatable job: 行程到点（真实时间）自动结算 -> 更新 publicStats/privateStats -> Socket 推送 STATS_UPDATE / PRIVATE_STATS_UPDATE
- `POST /api/schedule/intervene` + agents/arbiter.agent.ts:
玩家请求改行程 -> Arbiter Agent 判定接受/拒绝 -> 接受则修改 Schedule
- 行程中聊天的 interaction_quality 记录，结算时读取计算互动加成

前端:

- 左栏增加行程时间表展示 (当前行程高亮)
- STATS_UPDATE 事件触发人气跳动动画 + 雷达图过渡
- PRIVATE_STATS_UPDATE 事件触发状态条文案/颜色更新
- 行程干预 UI: 在聊天中发送行程相关内容或点击按钮触发

**验收**：看到偶像按行程执行，训练后技能增长，体力消耗，休息后恢复。改行程被接受或拒绝。

---

## Milestone 6: Ambient Loop + 时间轴 (3-4 天)

**目标**：世界自主运转，事件不断发生。

后端:

- BullMQ Cron Job: 每 10-15 分钟执行 Ambient Loop
  1. 用**当前真实时间**查 Schedule：`startTime <= now() AND endTime >= now()` 得到当前活动，再读 privateStats + traits + storyFlags
  2. 骰子概率 = baseRate + (100 - energy) * 0.003
  3. Phase 1: 从预写 20-30 个事件模板中按场景/性格匹配随机抽取
  4. 写入 EventLog -> Socket 推送 TIMELINE_ALERT
  5. 应用 effects 到 privateStats
- Phase 1 Initiative 简版 (规则引擎):
  - MAJOR -> 必发主动消息
  - MODERATE -> 50% 概率
  - MINOR -> 不发
  - 发送时调用 Persona Agent 主动消息模式

前端:

- `<Timeline>`: 纵向滚动时间轴，按时间排列事件节点
- `<TimelineNode>`: 灰(MINOR)/黄(MODERATE)/红(MAJOR) 三色标记
- `<AmbientToast>`: 右上角浮窗通知，5 秒 fadeOut (GSAP)
- 主动消息到达时播放通知音

**验收**：时间轴不断产生事件，偶像状态因事件波动，重大事件后偶像主动发消息。

---

## Milestone 7: 查房系统 (1-2 天)

**目标**：深夜聊天有风险。

后端:

- SLEEP 时段 = **真实时间 23:00–07:00**（或配置的查房时段）。当前真实时间落在该区间即视为 SLEEP。
- Redis key `idol:{id}:vigilance` (TTL 到次日重置)
- 聊天 API 中间件: 当前行程为 SLEEP（或当前钟点属于 23:00–07:00）时，每条消息 vigilance += 20
- vigilance > 80 -> 50% 概率触发 -> Socket 推送 CHAT_LOCKED -> Redis 写入 lock (TTL 6h)
- 锁定期间 chat API 返回 403
- TTL 到期后 Socket 推送 CHAT_UNLOCKED

前端:

- 锁定时输入框禁用 + 显示倒计时
- 系统消息提示"被查房了"

**验收**：深夜连续发消息后被查房，聊天锁定 6 小时，倒计时后恢复。

---

## Milestone 8: 剧本事件 + 公演引擎 + 决策系统 (4-5 天)

**目标**：游戏主线推进，公演评级，A/B 决策。

后端:

- BullMQ 定时任务: 每天**真实 00:00**（cron `0 0 * * *`）执行 Day 推进。对每个偶像：若当前真实日期 > gameStartDate + (idol.day - 1)，则执行：
  1. idol.day += 1
  2. vigilance 清零
  3. 为「新 Day 对应的真实日期」生成当日 Schedule（startTime/endTime 为真实日期时间）
  4. 检查 storyline_templates 当天是否有剧本
  5. 有剧本 -> 触发 Type 1 事件 -> Socket 推送 STORYLINE_EVENT
  6. day > 30 -> 触发游戏结算
- engines/performance.engine.ts: 公演结算 (文档 9.4)
加权技能分 + 特质修正 + 状态修正 -> S/A/B/F 评级 -> 人气增减
- agents/director.agent.ts: 结算后生成叙事文本 (timeline_events + triggers_idol_message)
- `POST /api/decision/choose`: 提交 A/B 选择 -> 应用 effects -> Director Agent 生成结局叙事
- Type 2 决策: DECISION_PUSH / DECISION_RESULT Socket 事件

前端:

- `<StorylineOverlay>`: 全屏剧情弹窗 (Type 1)
- `<DecisionBubble>`: A/B 两个全宽按钮，隐藏输入框
- 决策选择后显示 loading -> 展示结局文本 -> 恢复输入框
- DAY_ADVANCE 事件更新 DayCounter

**验收**：游戏能从 Day 1 推进到 Day 7 公演，看到评级+叙事，能做 A/B 决策。

---

## Milestone 9: 资本操作 (2-3 天)

**目标**：花钱买热搜，延迟结算。

后端:

- `GET /api/market/actions`: 从 MarketActionTemplate 读取
- `POST /api/market/execute`: 校验资金 -> 扣费 -> BullMQ 延迟 1h 结算
- engines/market.engine.ts: 技能值 vs threshold -> success/failure outcome -> 应用 effects
- 结算后 Director Agent 生成热搜叙事
- Socket 推送 STATS_UPDATE + BILLBOARD_UPDATE + TIMELINE_ALERT

前端:

- `<MarketActions>`: 操作列表，显示名称/费用/余额
- 点击后显示"结算中..."
- `<Billboard>`: 热搜榜渲染，自己的词条带"沸"标签

**验收**：能买热搜，看到资金扣除，1 小时后收到成功或翻车结果。

---

## Milestone 10: Phase 2 - AI Agent 全量接入 (5-7 天)

**目标**：把 Phase 1 的规则引擎替换为真正的 AI Agent。

- agents/ambient.agent.ts (Agent 4): 替换固定事件池，Gemini 根据当前场景+性格+状态动态生成事件
- agents/initiative.agent.ts (Agent 5): 替换规则引擎，AI 判断是否主动发消息 + 延迟时间 + 语气方向 + message_hint
- Director Agent 全量接入: 所有事件结算后都生成叙事文本
- 互动加成系统完善: 行程期间聊天的 interaction_quality 真正影响训练收益
- 更多 MarketActionTemplate (5-8 种操作)
- 更多 PersonaTag 标签扩充

**验收**：事件内容不再重复，偶像主动消息的时机和语气更自然，叙事文本更丰富。

---

## Milestone 11: Phase 3 - 内容丰富 + 完善 (5-7 天)

**目标**：完整游戏体验。

- agents/storyline.agent.ts (Agent 6): Day 推进时离线预生成未来 2-3 天剧本，写入 storyline_templates
- Day 30 游戏结算: 最终排名计算 + 结局文本生成 + 结算页面
- 边界情况处理: sanity=0 崩溃事件、trust=0 偶像拒绝合作、资金耗尽
- 多偶像排行榜: 模拟 NPC 偶像的人气变化，提供竞争感
- SSR/隐藏标签特殊事件链 (GREEN_TEA 翻车、SECRET_TALENT 觉醒)
- 移动端适配: 三栏 -> Tab 切换 (responsive breakpoint)
- 动画打磨: 抽卡翻牌、人气跳动、雷达图过渡、时间轴插入
- AI 调用失败 fallback: 预写兜底文本，确保不会因 API 故障卡住

**验收**：完整 30 天游戏流程可走通，移动端可用，AI 故障不影响游戏进行。

---

## 关键架构决策

- **AI 与数值严格分离**: 所有 Agent 只输出 JSON/文本，数值变更由 TypeScript 引擎执行，AI 永远不直接写数据库
- **Gemini 调用统一封装**: agent.service.ts 统一处理 prompt 组装、JSON parse (Gemini structured output)、schema 校验 (zod)、重试 (3 次)、fallback 文本
- **开发阶段用 gemini-2.0-flash** 降低成本和延迟，上线切 gemini-2.0-pro
- **Socket 事件全部走 Zustand**: 前端 Socket listener 只做一件事 -- 调用 store action 更新状态，组件通过 store selector 响应变化
- **BullMQ 任务分三个队列**: ambient-loop (定时事件)、market-settle (延迟结算)、day-advance (日期推进)

