
# Project IDOL V4.0 — 完整产品与技术架构文档

---

## 一、产品概述

### 1.1 产品定位

Project IDOL 是一款**偶像经纪人模拟 Web 游戏**。玩家扮演经纪人，管理一位 AI 驱动的虚拟选秀偶像，经历 30 天赛程。通过聊天互动、行程管理、资本运作影响偶像的成长轨迹与最终排名。

### 1.2 核心体验

- **养成博弈**：偶像属性分为可见层（人气/技能）和隐藏层（体力/理智/信任），玩家需要通过聊天语气、事件频率来"猜"偶像的真实状态
- **AI 驱动叙事**：7 个 AI Agent 协作，生成个性化的聊天对话、随机事件、公演叙事，每个玩家的故事线不同
- **实时感**：时间轴持续推进，偶像会主动发消息，事件随时发生，玩家不在线时世界也在运转

### 1.3 核心游戏循环

```
玩家安排行程 → 偶像执行行程 → 训练提升技能 (publicStats)
                    │
                    ↓
              行程中产生随机事件 (Type 3) → 消耗/恢复隐藏状态 (privateStats)
                    │
                    ↓
              偶像可能主动发消息 ←→ 玩家聊天/安抚/决策 → 影响信任/理智
                    │                       │
                    │                       ↓
                    │               行程中互动加成
                    │               (鼓励→训练收益↑)
                    │
                    │         ┌──────────────────────────────┐
                    │         ↓                              ↓
                    │   资本操作 → 延迟结算 → 直接改人气    公演日到来 (Day 触发)
                    │                                        │
                    │                                        ↓
                    └──→ 技能 + 隐藏状态 + 特质 → 综合算分 → 评级 → 改人气
                                                                     │
                                                                     ↓
                                                                   排名变动
```

**关键博弈**：随机事件是"慢性毒药"——它不直接影响排名，但在公演日到来时让偶像发挥失常。玩家要在"拼命训练提升技能"和"保持偶像身心健康"之间找平衡。行程中的聊天互动还能提升训练收益，鼓励得当则事半功倍。

---

## 二、技术栈

| 层 | 技术 | 用途 |
|---|---|---|
| 前端 | React 18 / Next.js + TailwindCSS | 页面渲染 |
| 状态管理 | Zustand | 全局状态（偶像数据、聊天记录） |
| 动画 | GSAP | 数字跳动、进度条缓动 |
| 图表 | Recharts / ECharts | 雷达图 |
| 后端 | Node.js + NestJS + TypeScript | API、业务逻辑 |
| 数据库 | PostgreSQL + Prisma ORM | 持久化存储，JSONB 存复杂属性 |
| 缓存 | Redis | WebSocket Session、查房警戒计数、聊天锁 |
| 消息队列 | BullMQ | 延迟任务（热搜结算）、定时任务（Ambient Loop） |
| 实时通讯 | Socket.io | 聊天推送、时间轴事件、数值跳动指令 |
| AI | OpenAI API / Claude API | 7 个 Agent 的 LLM 调用 |

---

## 三、开局抽卡系统

### 3.1 流程概览

```
用户输入偶像姓名
  │
  ↓
抽卡动画 → 从人设标签池抽取 2-3 个性格标签
  │
  ↓
展示抽卡结果（如："傲娇 + 努力型 + 运气差"）
  │
  ↓
用户确认 / 重抽（首次免费，后续消耗初始资金）
  │
  ↓
调用 Initializer Agent → 综合分析标签组合
  │
  ↓
生成完整初始人设（数值 + 人设描述 + 口癖 + Prompt 模板）
  │
  ↓
写入 Idol 表 → 进入游戏
```

### 3.2 人设标签库（PersonaTag）

预定义的标签池，分三个类别：

#### 性格标签（PERSONALITY）

| 标签 ID | 名称 | 稀有度 | 特质修正 | 效果说明 |
|---|---|---|---|---|
| TSUNDERE | 傲娇 | COMMON | coaxDifficulty +0.5 | trust 涨得慢但上限高 |
| GLASS_HEART | 玻璃心 | COMMON | stressResistance -0.3 | sanity 容易暴跌 |
| TALKATIVE | 话多 | COMMON | initiativeRate +0.3 | 主动发消息概率高 |
| ALOOF | 高冷 | RARE | initiativeRate -0.3 | 主动发消息概率低 |
| HARD_WORKER | 努力型 | COMMON | trainingEfficiency +0.3, energyCostRate +0.4 | 训练收益高但更累 |
| GENIUS | 天才型 | SSR | trainingEfficiency -0.2 | 初始技能高但训练增长慢 |
| UNLUCKY | 运气差 | COMMON | luckFactor -0.3 | 负面事件概率提高 |
| SOCIAL_BUTTERFLY | 社牛 | RARE | — | variety 技能天生加成 |
| HIDE_PAIN | 报喜不报忧 | RARE | — | 出事不主动说，玩家难感知真实状态 |
| GREEN_TEA | 绿茶 | SSR | — | 隐藏标签，某些热搜强制翻车 |

#### 技能倾向标签（SKILL_TENDENCY）

| 标签 ID | 名称 | 稀有度 | 技能修正 |
|---|---|---|---|
| BORN_BEAUTY | 天生丽质 | RARE | visual 基础 +30 |
| DANCE_MACHINE | 练舞机器 | COMMON | dance 基础 +20 |
| MIC_KING | 麦霸 | COMMON | vocal 基础 +20 |
| ALL_ROUNDER | 全能平庸 | COMMON | 所有项 +5，无突出项 |
| RAP_GOD | 说唱达人 | RARE | rap 基础 +25 |

#### 隐藏标签（HIDDEN）

抽到时不展示给玩家，只影响后端逻辑：

| 标签 ID | 名称 | 稀有度 | 效果 |
|---|---|---|---|
| GREEN_TEA | 绿茶 | SSR | "耿直人设"热搜必翻车 |
| SECRET_TALENT | 隐藏才华 | SSR | 某项技能在特定事件后突然觉醒 +30 |
| JINX | 扫把星 | RARE | 队友事件中更容易引发冲突 |

### 3.3 抽卡概率

| 稀有度 | 概率 | 每次抽取数量 |
|---|---|---|
| COMMON | 60% | 必抽 1 个性格 + 1 个技能倾向 |
| RARE | 30% | 第 3 张额外抽取，可能是性格/技能/隐藏 |
| SSR | 10% | 同上，替代 RARE 位 |

### 3.4 Initializer Agent 🎴（Agent 7）

**触发时机**：抽卡确认后，仅调用一次

**存在意义**：抽到的标签组合可能产生矛盾或有趣的化学反应（如"高冷 + 话多"），需要 AI 合成一个**自洽的人设描述**。

**Prompt**：

```text
[System] 你是偶像人设生成器。根据抽到的性格标签组合，生成一个完整且自洽的偶像初始档案。

偶像名：{用户输入的名字}
抽到的性格标签：傲娇、努力型、运气差
抽到的技能倾向：练舞机器

要求：
1. 生成一段人设描述（2-3 句话，用于 Persona Agent 的 System Prompt）
2. 根据标签计算初始数值（基于标签的修正值叠加到基础值上）
3. 如果标签之间有矛盾（如"高冷+话多"），创造性地融合（如"表面高冷但私下话很多"）
4. 生成 3-5 条口癖和行为模式描述
5. 严格按 JSON 输出
```

**输出 Schema**：

```json
{
  "persona_description": "表面上是个不坦率的小姑娘，嘴上总说着'我才不需要你帮忙'，但每次训练都拼到最后一个离开练习室。运气似乎总是差那么一点，但她从不承认自己在意。",

  "traits": {
    "coaxDifficulty": 1.5,
    "stressResistance": 0.4,
    "luckFactor": 0.2,
    "trainingEfficiency": 1.3,
    "energyCostRate": 1.4,
    "initiativeRate": 1.0,
    "personality": ["傲娇", "努力型", "运气差"],
    "hidden_tags": []
  },

  "initial_public_stats": {
    "popularity": 1000,
    "skills": { "vocal": 25, "dance": 55, "rap": 15, "visual": 40, "variety": 30 }
  },

  "initial_private_stats": {
    "energy": 100,
    "sanity": 70,
    "trust": 40,
    "vigilance": 0
  },

  "persona_prompt_additions": [
    "你说话经常用'才不是呢'、'哼'、'你别误会啊'这类口癖",
    "你被夸奖时会害羞但嘴上不承认",
    "你训练很拼命但不希望别人看到你努力的样子",
    "运气不好的时候你会小声嘟囔但不会大声抱怨",
    "你对经纪人的态度取决于信任值——信任高时偶尔会露出真心话"
  ]
}
```

`persona_prompt_additions` 会被拼接进 Persona Agent 的 System Prompt，让每个偶像的聊天风格都不同。

---

## 四、前端架构

### 4.1 页面布局

单页应用，三栏同屏常驻，不跳转：

```
┌─────────────────────────────────────────────────────────────┐
│  监控页 (LiveMonitor)    │   聊天页 (Chat)    │  数据中台    │
│                          │                    │ (Dashboard)  │
│  ┌────────────────────┐  │                    │              │
│  │  视频占位区        │  │  ┌──────────────┐  │  人气值      │
│  │  (Phase 1 静态图)  │  │  │  消息流      │  │  (数字跳动)  │
│  │  (Phase 2 接API)   │  │  │              │  │              │
│  └────────────────────┘  │  │  偶像回复    │  │  排名        │
│  ┌────────────────────┐  │  │  系统消息    │  │              │
│  │  状态指示条        │  │  │  决策气泡    │  │  技能雷达图  │
│  │  💪 精力充沛 █████ │  │  │              │  │              │
│  │  🧠 情绪波动 ███░░ │  │  └──────────────┘  │  热搜榜      │
│  │  🤝 有所保留 ██░░░ │  │                    │              │
│  ├────────────────────┤  │  ┌──────────────┐  │  资本操作    │
│  │  时间轴 Timeline   │  │  │  输入框      │  │  按钮区      │
│  │  (纵向滚动，主区域)│  │  └──────────────┘  │              │
│  └────────────────────┘  │                    │              │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 监控页组件 (LiveMonitor)

#### 视频占位区 `<VideoPlaceholder />`
- Phase 1：静态图片或循环动图
- Phase 2：接入视频 API，播放预置素材或实时生成的训练/公演片段

#### 状态指示条 `<StatusIndicators />`
- 接收 Socket 的 `PRIVATE_STATS_UPDATE` 事件
- 不显示数字，只显示模糊文案 + 颜色渐变进度条
- 渲染规则见下方"属性可见性分层"

#### 时间轴 `<Timeline />`
- 纵向滚动，按时间排列事件节点
- 事件标记分三色：灰色（MINOR）、黄色（MODERATE）、红色（MAJOR）
- 收到 `TIMELINE_ALERT` Socket 消息时，实时插入新节点并弹出实况快讯
- 实况快讯 `<AmbientToast />`：右上角浮窗，5 秒后 fadeOut

### 4.3 聊天页组件 (ChatWindow)

#### 消息流 `<MessageList />`
- 渲染三种消息来源：`USER`（玩家）、`IDOL`（偶像）、`SYSTEM`（系统通知）
- 支持文本、语音、图片消息

#### 决策气泡 `<DecisionBubble />`
- 触发时隐藏底部输入框，显示两个全宽按钮（A/B 选项）
- 点击后调用 `POST /api/decision`，不可撤回
- 等待结果时显示加载动画

#### 打字机延迟
- 「已读未读」：玩家发后显示 ✓已送达；已读在回复之前显示（后端先推 CHAT_READ 再推 CHAT_MESSAGE）；SLEEP/锁定时不变成已读。

#### 偶像主动消息
- 非用户触发，由后端 Initiative Agent 决定后通过 Socket 推送
- 前端收到时播放通知音 + 自动滚动到底部

### 4.4 数据中台组件 (Dashboard)

#### 人气跳动 `<AnimatedNumber />`
- GSAP 驱动数字缓动动画
- 收到 `STATS_UPDATE` Socket 事件时，从当前值平滑过渡到目标值

#### 技能雷达图 `<SkillRadar />`
- 六维雷达图：Vocal / Dance / Rap / Visual / Variety / （综合分）
- 数值变化时带过渡动画

#### 热搜榜 `<Billboard />`
- 列表展示 1-10 名热搜词条
- 玩家买热搜结算后，自己的词条带 `[沸]` 标签插入榜单

#### 资本操作区 `<MarketActions />`
- 动态渲染按钮列表（从 `market_action_templates` 配置表读取）
- 显示操作名称、费用、当前余额
- 点击后扣费 + 显示"结算中..."状态

---

## 五、属性可见性分层

### 第一层：数字直接可见（数据中台展示）

| 属性 | 字段 | 展示方式 |
|---|---|---|
| 人气值 | `publicStats.popularity` | 数字跳动，如 `125,000` |
| Vocal | `publicStats.skills.vocal` | 雷达图 + 数值 `30/100` |
| Dance | `publicStats.skills.dance` | 同上 |
| Rap | `publicStats.skills.rap` | 同上 |
| Visual | `publicStats.skills.visual` | 同上 |
| 综艺感 | `publicStats.skills.variety` | 同上 |
| 资金余额 | `User.funds` | 数字 `¥15,000` |
| 当前天数 | `Idol.day` | `Day 7 / 30` |

### 第二层：模糊文案可见（监控页状态条）

玩家看不到数字，只看到文案和颜色：

| 属性 | 字段 | >80 | >40 | >10 | ≤10 |
|---|---|---|---|---|---|
| 体力 | `privateStats.energy` | 精力充沛 🟢 | 微微出汗 🟡 | 极度疲惫 🟠 | 体力透支 🔴 |
| 理智 | `privateStats.sanity` | 状态稳定 🟢 | 情绪波动 🟡 | 濒临崩溃 🟠 | 精神失控 🔴 |
| 信任 | `privateStats.trust` | 完全信赖 🟢 | 有所保留 🟡 | 态度冷淡 🟠 | 极度抗拒 🔴 |

进度条长度大致反映区间，但不暴露精确数字。

### 第三层：完全隐藏（玩家不可见）

| 属性 | 字段 | 隐藏原因 |
|---|---|---|
| 底层特质 | `Idol.traits` | 哄骗难度、抗压系数等，暴露等于透题 |
| 警戒值 | `privateStats.vigilance` | 查房系统内部计数器 |
| 剧情标记 | `Idol.storyFlags` | `has_sold_cp`、`is_injured` 等，暴露等于剧透 |

### 第四层：间接感知（通过事件/聊天体现）

| 玩家感知 | 背后驱动 |
|---|---|
| 偶像回消息语气暴躁 | `sanity < 30` → Persona Agent 强制带怒气 |
| 偶像拒绝行程安排 | `trust < 50` → Arbiter Agent 判定拒绝 |
| 时间轴频繁出现红色事件 | `energy` 低 → Ambient Loop 出事概率飙升 |
| 聊天被锁 6 小时 | `vigilance > 80` → 查房触发 |

---

## 六、事件四分类体系

### 6.1 分类总览

| 类型 | 名称 | 出现位置 | 用户能否干预 | 触发方式 |
|---|---|---|---|---|
| **Type 1** | 剧本剧情 | 全屏/监控页弹出 | 不可改 | 按 Day 进度自动推进 |
| **Type 2** | 聊天决策 | 聊天页（决策气泡） | 用户选择 A/B | 由 Type 1/3 触发或系统主动抛出 |
| **Type 3** | 时间轴事件 | 监控页时间轴 | 不可改 | Ambient Agent 随机/定时生成 |
| **Type 4** | 操作结局 | 数据中台 | 不可改 | 用户资本操作延迟结算后推送 |

### 6.2 事件流转关系

```
Type 1 (剧本推进) ──┐
                    ├──→ 可能触发 Type 2 (要求用户决策)
Type 3 (时间轴事件) ─┘           │
                               ↓
                       用户做出选择
                               │
                       ┌───────┴────────┐
                       ↓                ↓
                影响行程/属性      产生决策结局
                (改 Schedule)    (写入 EventLog)
                                        │
                                        ↓
                                可能再触发 Type 3 (连锁反应)

Type 4 (操作结局) ← 用户在数据中台点击操作 → 延迟结算 → 结果不可改
```

### 6.3 Type 1：剧本剧情

按选秀赛程推进的关键节点，Phase 1 手动编写，Phase 2 由 AI 生成。

示例时间线：

| Day | 事件 | 来源 |
|---|---|---|
| Day 1 | 开营仪式 | MANUAL |
| Day 3 | 导师初见面 | MANUAL |
| Day 7 | 第一次公演评级 | MANUAL |
| Day 10 | 小组分配 | AI_GENERATED |
| Day 15 | 淘汰赛 | MANUAL |
| Day 20 | 粉丝见面会 | AI_GENERATED |
| Day 25 | 半决赛 | MANUAL |
| Day 30 | 总决赛 | MANUAL |

### 6.4 Type 2：聊天决策

出现在聊天页的 A/B 选择题，是唯一允许玩家干预的事件类型。

决策事件的 EventLog content 结构：

```json
{
  "phase": "PENDING | RESOLVED",
  "options": [
    { "key": "A", "label": "加练到凌晨", "effects_preview": "技能↑ 体力↓" },
    { "key": "B", "label": "正常休息", "effects_preview": "状态恢复" }
  ],
  "chosen": null,
  "outcome_text": null,
  "effects_applied": null
}
```

用户选择后更新为：

```json
{
  "phase": "RESOLVED",
  "options": [...],
  "chosen": "A",
  "outcome_text": "她练到凌晨三点，Vocal +5，但体力只剩 20...",
  "effects_applied": { "vocal": 5, "energy": -40 }
}
```

### 6.5 Type 3：时间轴随机事件

由 Ambient Agent 根据偶像当前活动 + 性格 + 状态动态生成。

事件严重程度分三档：

| 等级 | 标识 | 时间轴标记 | 举例 |
|---|---|---|---|
| MINOR | 灰点 | 无弹窗 | 食堂吃了好吃的、和队友聊天 |
| MODERATE | 黄点 | Toast 弹窗 | 鸟屎落头上、被偷拍、扭到脚 |
| MAJOR | 红点 | 全屏快讯 | 练舞严重摔倒、和队友大吵、被导师痛骂 |

### 6.6 Type 4：资本操作结局

玩家在数据中台执行资本操作后，延迟 1 小时结算，结果不可改。

结算后通过 Socket 推送到数据中台，更新人气跳动、热搜榜排名。

---

## 七、AI Agent 架构

### 7.1 核心原则

**AI 绝不直接修改数据库。** 所有 Agent 只输出 JSON 或文本，由后端代码解析验证后执行数据库写入。

### 7.2 Agent 清单（7 个）

| # | Agent | 类型 | 职责 |
|---|---|---|---|
| 1 | **Persona Agent** 🎭 | 实时 | 生成偶像聊天文本（被动回复 + 主动消息内容） |
| 2 | **Arbiter Agent** ⚖️ | 实时 | 判定行程干预是否被接受 |
| 3 | **Director Agent** 🎬 | 实时 | 公演/决策结算后生成叙事文本和事件描述 |
| 4 | **Ambient Agent** 🎲 | 定时 Cron | 根据当前活动 + 性格 + 状态生成时间轴随机事件 |
| 5 | **Initiative Agent** 📨 | 事件驱动 | 判断偶像是否主动发消息 + 决定语气和方向 |
| 6 | **Storyline Generator** 📝 | 离线预生成 | Phase 2 接入，批量预生成未来 2-3 天的剧本 |
| 7 | **Initializer Agent** 🎴 | 一次性 | 抽卡后合成自洽人设、初始数值、口癖和 Prompt 模板 |

### 7.3 Agent 调用关系

```
                    ┌──────────────────────────────────────────────────────┐
                    │              事件产生源                               │
                    ├──────────────────────────────────────────────────────┤
                    │                                                      │
定时 Cron ─→ Ambient Agent 🎲 ─→ 随机事件                                  │
                                      │                                    │
Day 推进 ─→ 剧本配置 ─→ 数值引擎 ─→ Director Agent 🎬 ─→ 叙事文本         │
                                      │                                    │
用户资本操作 ─→ 延迟结算 ─→ Director Agent 🎬 ─→ 叙事文本                  │
                                      │                                    │
用户聊天决策 ─→ 数值引擎 ─→ Director Agent 🎬 ─→ 叙事文本                  │
                                      │                                    │
                    ┌─────────────────┘                                    │
                    ↓                                                      │
         Initiative Agent 📨                                               │
         "要不要主动发消息？"                                                │
                    │                                                      │
              ┌─────┴─────┐                                                │
              ↓           ↓                                                │
           No: 结束    Yes: 延迟 N 分钟                                     │
                          ↓                                                │
                   Persona Agent 🎭 ─→ 生成消息 ─→ 推送聊天页               │
                          ↑                                                │
                          │                                                │
用户发普通聊天 ────────────┘                                                │
                                                                           │
用户干预行程 ─→ Arbiter Agent ⚖️ ─→ 接受/拒绝                              │
                    │ 接受                                                  │
                    ↓                                                      │
              修改 Schedule                                                │
                                                                           │
Day 推进 ─→ Storyline Generator 📝 ─→ 写入 storyline_templates            │
            (Phase 2 才启用)              供 Director 后续读取               │
                                                                           │
开局抽卡确认 ─→ Initializer Agent 🎴 ─→ 生成人设/数值/Prompt → 写入 Idol  │
               (仅调用一次)                                                │
                    └──────────────────────────────────────────────────────┘
```

---

### 7.4 Agent 1: Persona Agent 🎭（偶像聊天替身）

**触发时机**：
- 用户发送普通聊天消息（被动回复）
- Initiative Agent 判定需要主动发消息时（主动消息）

**被动回复 Prompt**：

```text
[System] 你是选秀偶像{name}，正在参加 30 天选秀节目。
[Traits] 你的性格是：{traits 描述，如：傲娇、玻璃心、话多}。
[Current State]
- 体力：{energy}（如果 <20，必须表现出极度疲惫）
- 理智：{sanity}（如果 <30，必须表现出暴躁或想哭）
- 信任：{trust}（如果 <30，语气冷淡，不愿多说）
- 当前行程：{当前 Schedule.activity}
- 最近发生的事：{最新 2-3 条 EventLog 描述}
[Chat History] {最近 10 条聊天记录}
[User Input] {用户发来的消息}

要求：
1. 用口语化的聊天风格回复，不要书面语
2. 回复长度 1-3 句话
3. 如果用户提到行程相关话题，在回复末尾加上 [INTENT:SCHEDULE] 标记
```

**主动消息 Prompt**：

```text
[System] 你是选秀偶像{name}，你要主动给经纪人发消息。
[Traits] 你的性格是：{traits 描述}
[Trigger] 刚才发生了：{event_description}
[Your Mood] 你现在的情绪是：{mood_shift}（由 Initiative Agent 提供）
[Message Direction] {message_hint}（由 Initiative Agent 提供）
[Current State] 体力 {energy}，理智 {sanity}，信任 {trust}

要求：
1. 用你的性格发一条主动消息
2. 可以是抱怨、求安慰、炫耀、发脾气、撒娇，取决于事件和性格
3. 回复长度 1-4 句话
```

**输出 Schema**：

被动回复模式输出 JSON（`reply_text` 展示给玩家，其余字段为隐藏内部数据）：

```json
{
  "reply_text": "哼，你说得倒轻巧……不过，谢谢啦。",
  "mood_delta": 5,
  "interaction_quality": "POSITIVE"
}
```

| 字段 | 说明 |
|---|---|
| `reply_text` | 展示给玩家的聊天文本 |
| `mood_delta` | sanity 变化值（正=心情变好，负=被惹怒），隐藏 |
| `interaction_quality` | `POSITIVE` / `NEUTRAL` / `NEGATIVE`，用于行程收益结算，隐藏 |

主动消息模式同样输出此结构（但 `interaction_quality` 固定为 `NEUTRAL`，因为不影响行程收益）。

---

### 7.5 Agent 2: Arbiter Agent ⚖️（规则裁判）

**触发时机**：用户发送行程干预意图时（通过 NLP 意图识别，或点击干预按钮）

**Prompt**：

```text
[System] 你是规则裁判，判定偶像是否接受经纪人的行程干预。
[Idol] 偶像名：{name}，性格：{traits 描述}
[Current Stats] Trust={trust}, Sanity={sanity}, Energy={energy}
[Current Schedule] {当前行程描述}
[User Intent] 玩家要求：{干预内容，如"明天上午休息不要练舞"}

规则：
1. Trust < 30：强制拒绝，偶像不信任经纪人
2. Trust 30-50：50% 概率拒绝，看理由是否合理
3. Trust > 50：大概率接受，除非干预内容违背偶像性格
4. 性格因素：傲娇偶像即使信任高也可能嘴硬式拒绝（但实际执行）

严格按 JSON 输出。
```

**输出 Schema**：

```json
{
  "accept": false,
  "reason_for_user": "不行，明天就要考核了，我不能休息！",
  "action_trigger": "NONE",
  "internal_note": "trust=42, 处于犹豫区间，但偶像性格傲娇+考核在即，判定拒绝"
}
```

| 字段 | 说明 |
|---|---|
| `accept` | 是否接受干预 |
| `reason_for_user` | 传给 Persona Agent 的拒绝/接受理由，用偶像口吻 |
| `action_trigger` | 接受时输出具体动作 ID，如 `CANCEL_MORNING_CLASS`、`ADD_REST_BLOCK` |
| `internal_note` | 判定逻辑说明（debug 用，不展示给玩家） |

---

### 7.6 Agent 3: Director Agent 🎬（剧情导演）

**触发时机**：
- 公演/评级等 Type 1 剧本事件的数值计算完成后
- Type 2 聊天决策结算后
- Type 4 资本操作结算后

**Prompt**：

```text
[System] 你是选秀节目的剧情导演，根据数值引擎的计算结果生成叙事文本。
[Event Type] 第一次公演评级
[Idol] {name}，性格：{traits 描述}
[Calculation Result]
- 得分：42 / 100
- 评级：F
- 原因：Vocal 30 + Dance 40，加权 34。抗压低扣 15。体力 18，发挥打六折。
- 数值变化：popularity -2000, sanity -40, trust -15
[Context] 这是她第一次登台，之前她跟经纪人说过"我一定能行的"。

请生成以下内容，严格按 JSON 输出：
```

**输出 Schema**：

```json
{
  "timeline_events": [
    {
      "time_offset_minutes": 0,
      "title": "公演开始",
      "description": "灯光亮起，{name}走上舞台，能看到她的手在微微发抖。",
      "severity": "MINOR"
    },
    {
      "time_offset_minutes": 3,
      "title": "高音段落翻车",
      "description": "副歌高音部分，她的声音突然破裂。台下一片寂静，导师皱起了眉头。",
      "severity": "MAJOR"
    },
    {
      "time_offset_minutes": 8,
      "title": "评级公布：F",
      "description": "导师面无表情地举起了 F 的牌子。{name}咬着嘴唇，眼眶通红。",
      "severity": "MAJOR"
    }
  ],
  "triggers_idol_message": true,
  "message_context": "她刚拿了 F，极度自责和崩溃，想找经纪人倾诉"
}
```

---

### 7.7 Agent 4: Ambient Agent 🎲（随机事件生成器）

**触发时机**：BullMQ Cron Job，每 10-15 分钟执行一次

**触发流程**：

```
Cron 触发
  │
  ↓
查询当前 Schedule → 她正在做什么？
查询 privateStats → 她状态怎样？
查询 traits → 她什么性格？
查询 storyFlags → 最近发生过什么？
  │
  ↓
抛骰子：这个时间段要不要发生事件？
  概率 = baseRate + (100 - energy) * 0.003
  体力越低，出事概率越高
  │
  ├─ 未命中 → 本轮跳过
  │
  ↓ 命中
调用 Ambient Agent
```

**Prompt**：

```text
[System] 你是选秀节目的随机事件生成器。根据偶像当前的活动和状态，生成一个合理的小事件。

当前时间：14:23
偶像正在做：去食堂吃午饭（LUNCH_BREAK）
偶像性格：傲娇、运气差、有洁癖
偶像体力：30（极度疲惫）
偶像理智：60（尚可）
最近事件：昨天练舞摔倒了，膝盖还没好

要求：
1. 事件必须和"去食堂吃午饭"这个场景相关
2. 要符合她的性格特征
3. 不要每次都是负面事件，偶尔来点好事
4. 严格按 JSON 输出
```

**输出 Schema**：

```json
{
  "event_title": "鸟屎从天而降",
  "event_description": "去食堂的路上，一坨鸟屎精准落在她新洗的头发上。她当场尖叫，旁边的练习生都在偷笑。",
  "severity": "MODERATE",
  "effects": {
    "sanity": -10,
    "energy": -5
  },
  "mood_shift": "愤怒且委屈"
}
```

---

### 7.8 Agent 5: Initiative Agent 📨（主动消息决策器）

**触发时机**：任何事件结算完毕后（Type 1/3/4 事件、决策结局）

**存在意义**：不是所有事件都该触发偶像主动发消息。发不发取决于性格、信任、事件严重程度、当前时间。

**Prompt**：

```text
[System] 你是一个判断器。根据偶像的性格和当前状态，判断她会不会主动给经纪人发消息。

偶像性格：傲娇、话少、报喜不报忧
当前状态：体力 30，理智 60，信任 35
当前时间：02:30（凌晨）
当前行程：SLEEP
刚发生的事件：练舞时被导师当众批评（severity: MODERATE）

请判断并严格按 JSON 输出。
```

**输出 Schema**：

```json
{
  "should_send": true,
  "reason": "虽然性格傲娇不爱诉苦，但被当众批评打击太大，忍不住想找人说",
  "delay_minutes": 45,
  "message_tone": "嘴硬但明显在难过",
  "message_hint": "表面说没事，但语气反常，暗示想被安慰"
}
```

| 字段 | 说明 |
|---|---|
| `should_send` | 是否发送主动消息 |
| `reason` | 判定逻辑（debug 用，不展示给玩家） |
| `delay_minutes` | 延迟发送时间（BullMQ 延迟任务） |
| `message_tone` | 传给 Persona Agent 的语气指令 |
| `message_hint` | 传给 Persona Agent 的内容方向指令 |

**判定场景举例**：

| 事件 | 性格 | trust | 时间 | 结果 |
|---|---|---|---|---|
| 鸟屎落头上 | 傲娇 | 70 | 下午 2 点 | 发，立刻发，暴怒吐槽 |
| 鸟屎落头上 | 高冷 | 70 | 下午 2 点 | 不发，这种小事她不会说 |
| 公演拿了 S | 傲娇 | 70 | 晚上 8 点 | 发，延迟 10 分钟，嘴硬但开心 |
| 公演拿了 F | 傲娇 | 25 | 晚上 8 点 | 不发，trust 太低不想跟你说 |
| 公演拿了 F | 爱哭 | 25 | 晚上 8 点 | 发，trust 虽低但忍不住，语气怪罪 |
| 被淘汰 | 任何 | 任何 | 任何 | 必发，severity CRITICAL 强制触发 |

**后续流转**：

```
Initiative Agent → should_send: true
  │
  ↓
BullMQ 延迟任务：delay_minutes 分钟后执行
  │
  ↓
调用 Persona Agent（主动消息模式，携带 tone + hint + 事件描述）
  │
  ↓
生成消息文本 → 写入 Message 表 → Socket 推送到聊天页
```

---

### 7.9 Agent 6: Storyline Generator 📝（剧本预生成器）

**状态**：Phase 1 不启用（手写剧本），Phase 2 接入

**触发时机**：Day 推进时，离线批量预生成未来 2-3 天的剧本

**Prompt**：

```text
[System] 你是选秀节目编剧。根据偶像当前状态生成未来 2-3 天的剧情节点。

偶像当前状态：
- Day: 8
- 人气: 45000
- 技能: Vocal 35, Dance 50, Rap 20, Visual 80, Variety 45
- 体力: 60, 理智: 45, 信任: 70
- 最近事件: Day 7 初评拿了 B 级
- 剧情标记: { is_injured: false, has_conflict_with_teammate: true }

已有的固定剧本节点：Day 15 淘汰赛（不要与之冲突）

生成 Day 9、Day 10、Day 11 的剧情节点。
每条包含：triggerDay, title, scene_text, has_decision, decision(如有), fixed_effects, follow_up_event。
严格按 JSON 数组输出。
```

**输出**：JSON 数组，写入 `storyline_templates` 表

**优先级规则**：同一天如果同时存在 MANUAL 和 AI_GENERATED 记录，优先使用 MANUAL。

---

## 八、数据库 Schema

### 8.1 Prisma 模型

```prisma
// schema.prisma

model User {
  id        String   @id @default(uuid())
  username  String   @unique
  funds     Int      @default(20000)
  idols     Idol[]
  createdAt DateTime @default(now())
}

model Idol {
  id             String   @id @default(uuid())
  userId         String
  name           String
  day            Int      @default(1)
  gameStartDate  DateTime @db.Date  // 抽卡确认当天 = Day 1（游戏时间与真实时间 1:1 对齐）

  // 底层特质（抽卡决定，永不改变）
  // { coaxDifficulty: 1.5, stressResistance: 0.5, personality: ["傲娇","玻璃心"], luckFactor: 0.3 }
  traits         Json

  // 生存指标（前端可见，数字直接展示）
  // { popularity: 5000, skills: { vocal: 30, dance: 40, rap: 20, visual: 80, variety: 50 } }
  publicStats    Json

  // 状态指标（前端模糊展示，不显示数字）
  // { energy: 100, sanity: 80, trust: 50, vigilance: 0 }
  privateStats   Json

  // 剧情记忆标记（AI 上下文用，前端不可见）
  // { has_sold_cp: false, is_injured: false, has_conflict_with_teammate: false }
  storyFlags     Json     @default("{}")

  user           User     @relation(fields: [userId], references: [id])
  schedules      Schedule[]
  events         EventLog[]
  messages       Message[]
  createdAt      DateTime @default(now())
}

model Schedule {
  id          String   @id @default(uuid())
  idolId      String
  startTime   DateTime
  endTime     DateTime
  activity    String   // DANCE_TRAINING, VOCAL_TRAINING, SLEEP, LUNCH_BREAK, REST, RECORDING, REHEARSAL, FREE_TIME
  isCompleted Boolean  @default(false)
  idol        Idol     @relation(fields: [idolId], references: [id])
}

model EventLog {
  id        String   @id @default(uuid())
  idolId    String
  type      String   // STORYLINE | DECISION | AMBIENT | MARKET_RESULT
  severity  String   @default("MINOR") // MINOR | MODERATE | MAJOR
  timestamp DateTime @default(now())
  content   Json
  idol      Idol     @relation(fields: [idolId], references: [id])
}

model Message {
  id         String   @id @default(uuid())
  idolId     String
  sender     String   // USER | IDOL | SYSTEM
  content    String
  isDecision Boolean  @default(false)
  readStatus String?  @default("sent") // 仅 USER 消息有效：sent | read
  timestamp  DateTime @default(now())
  idol       Idol     @relation(fields: [idolId], references: [id])
}

model StorylineTemplate {
  id          String   @id @default(uuid())
  triggerDay  Int
  triggerCond Json?    // 额外触发条件（如 { "popularity_gt": 10000 }）
  source      String   // MANUAL | AI_GENERATED
  content     Json     // 统一结构（见下方）
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
}

model MarketActionTemplate {
  id        String  @id @default(uuid())
  actionId  String  @unique // ACT_HOT_SEARCH_VOCAL, ACT_HIRE_WATER_ARMY, ...
  name      String
  costFunds Int
  checkRule Json    // { target_skill: "vocal", threshold: 80 }
  successOutcome Json // { effects: {...}, trigger_ai_event: "EVT_..." }
  failureOutcome Json // { effects: {...}, trigger_ai_event: "EVT_..." }
  isActive  Boolean @default(true)
}

model PersonaTag {
  id          String  @id @default(uuid())
  tagId       String  @unique  // TSUNDERE, HARD_WORKER, UNLUCKY, ...
  name        String           // 傲娇, 努力型, 运气差, ...
  category    String           // PERSONALITY | SKILL_TENDENCY | HIDDEN
  rarity      String           // COMMON | RARE | SSR
  traitMods   Json             // { coaxDifficulty: 0.5, stressResistance: -0.3 }
  skillMods   Json             // { dance: 20, vocal: -5 }
  description String           // 卡面描述文本
  isActive    Boolean @default(true)
}

model ScheduleActivityConfig {
  id            String  @id @default(uuid())
  activity      String  @unique // VOCAL_TRAINING, DANCE_TRAINING, REST, SLEEP, ...
  name          String          // 声乐训练, 舞蹈训练, 休息, ...
  durationHours Float           // 2, 1.5, 8, ...
  baseRewards   Json            // { vocal: 3 } or {}
  baseCosts     Json            // { energy: -15 } or { energy: 30, sanity: 15 }
  isTraining    Boolean @default(false) // 是否属于训练类（适用互动加成）
}
```

### 8.2 StorylineTemplate content 结构

```json
{
  "title": "第一次公演评级",
  "scene_text": "所有练习生集合在大厅，导师逐一点名...",
  "video_url": null,
  "type": "PERFORMANCE",
  "performance_config": {
    "evaluated_skills": ["vocal", "dance"],
    "weight": { "vocal": 0.6, "dance": 0.4 },
    "thresholds": { "S": 85, "A": 70, "B": 50, "F": 0 },
    "trait_modifiers": {
      "stressResistance": {
        "low": { "penalty": -15 },
        "high": { "bonus": 10 }
      }
    }
  },
  "has_decision": true,
  "decision": {
    "prompt": "上台前她紧张地看向你",
    "options": [
      { "key": "A", "label": "给她比个心", "effects": { "sanity": 10, "trust": 5 } },
      { "key": "B", "label": "严肃点头示意", "effects": { "sanity": -5, "trust": 10 } }
    ]
  },
  "fixed_effects": { "popularity": 500 },
  "follow_up_event": "EVT_CLASS_ASSIGNMENT"
}
```

### 8.3 MarketActionTemplate 示例数据

```json
{
  "actionId": "ACT_HOT_SEARCH_VOCAL",
  "name": "购买热搜：神仙Vocal现场",
  "costFunds": 5000,
  "checkRule": {
    "target_skill": "vocal",
    "threshold": 80
  },
  "successOutcome": {
    "effects": { "popularity": 15000, "sanity": 10, "trust": 5 },
    "trigger_ai_event": "EVT_MARKET_VOCAL_WIN"
  },
  "failureOutcome": {
    "effects": { "popularity": 2000, "sanity": -40, "trust": -15 },
    "trigger_ai_event": "EVT_MARKET_VOCAL_FAIL"
  }
}
```

---

## 九、后端引擎

### 9.1 Ambient Loop（实时日常引擎）

- **游戏时间与真实时间对齐**：1 游戏日 = 1 真实日；当前行程 = 用**当前真实时间**查 Schedule（`startTime <= now() AND endTime >= now()`）。
- BullMQ 重复任务，每 10-15 分钟执行
- 查询偶像当前 Schedule（按上述真实时间）→ 读取 privateStats → 抛骰子决定是否触发事件
- 命中时调用 Ambient Agent 生成事件内容
- 结果写入 EventLog → Socket 推送 `TIMELINE_ALERT` → 调用 Initiative Agent 决定是否主动发消息

### 9.2 查房警戒系统

- **SLEEP 时段**：按**真实时钟** 23:00–07:00 判定（或配置的查房时段）。当前真实时间落在该区间即视为 SLEEP。
- 监听 `POST /api/chat`
- 若当前行程为 `SLEEP`（或当前钟点属于 23:00–07:00），每条消息 `vigilance += 20`
- `vigilance` 存在 Redis（Key: `idol:{id}:vigilance`，session 级别，每天重置）
- `vigilance > 80` 时抛 50% 概率骰子
- 触发惩罚：Socket 发送 `CHAT_LOCKED`，Redis 写入 `idol:{id}:lock`（TTL 6 小时），期间所有消息接口返回 403

### 9.3 资本操作结算（Market Queue）

```
玩家点击"购买热搜" → POST /api/market/execute
  │
  ↓
校验资金 → 扣除 User.funds
  │
  ↓
BullMQ 延迟任务：delay 1 小时
  │
  ↓ 1 小时后 Worker 执行
  │
读取 MarketActionTemplate 配置
  │
  ↓
读取偶像当前技能值 → 与 checkRule.threshold 比对
  │
  ├─ 达标 → success_outcome
  │
  ├─ 未达标 → failure_outcome
  │
  ↓
应用 effects 到 publicStats / privateStats
  │
  ↓
调用 Director Agent 生成叙事（热搜词条、评论区反应）
  │
  ↓
Socket 推送 STATS_UPDATE（人气跳动）+ TIMELINE_ALERT（时间轴事件）
  │
  ↓
调用 Initiative Agent → 偶像可能主动发消息
```

### 9.4 公演结算引擎

```typescript
function evaluatePerformance(idol, config) {
  const { evaluated_skills, weight, thresholds, trait_modifiers } = config;

  // 加权技能分
  let score = evaluated_skills.reduce((sum, skill) =>
    sum + idol.publicStats.skills[skill] * weight[skill], 0
  );

  // 特质修正
  if (idol.traits.stressResistance < 0.3) {
    score += trait_modifiers.stressResistance.low.penalty;
  } else if (idol.traits.stressResistance > 0.7) {
    score += trait_modifiers.stressResistance.high.bonus;
  }

  // 状态修正
  if (idol.privateStats.energy < 20) score *= 0.6;
  if (idol.privateStats.sanity < 30) score *= 0.7;

  // 定级
  let grade;
  if (score >= thresholds.S) grade = 'S';
  else if (score >= thresholds.A) grade = 'A';
  else if (score >= thresholds.B) grade = 'B';
  else grade = 'F';

  const gradeEffects = {
    S: { popularity: 30000, sanity: 20, trust: 10 },
    A: { popularity: 15000, sanity: 10, trust: 5 },
    B: { popularity: 5000, sanity: -5, trust: 0 },
    F: { popularity: -2000, sanity: -40, trust: -15 }
  };

  return { score, grade, effects: gradeEffects[grade] };
}
```

计算完成后 → Director Agent 生成叙事 → Initiative Agent 判定主动发消息

### 9.5 行程收益系统

行程收益不是固定值，而是受隐藏状态和玩家互动动态修正。

#### 核心公式

```
最终收益 = 基础收益 × 状态修正系数 × 互动加成系数 × 特质倍率
```

#### 9.5.1 基础收益（行程配置表决定）

| 行程 activity | 时长 | 基础收益 | 基础消耗 |
|---|---|---|---|
| VOCAL_TRAINING | 2h | vocal +3 | energy -15 |
| DANCE_TRAINING | 2h | dance +3 | energy -20 |
| RAP_TRAINING | 2h | rap +3 | energy -15 |
| BEAUTY_CARE | 1.5h | visual +2 | energy -5, sanity +10 |
| VARIETY_PRACTICE | 2h | variety +3 | energy -10 |
| REST | 2h | — | energy +30, sanity +15 |
| SLEEP | 8h | — | energy +60, sanity +20 |
| LUNCH_BREAK | 1h | — | energy +10 |
| REHEARSAL | 3h | vocal +1, dance +1 | energy -25 |
| FREE_TIME | 1-2h | — | sanity +10 |

#### 9.5.2 状态修正系数（privateStats 影响训练效率）

| 状态 | 值 | 修正系数 | 含义 |
|---|---|---|---|
| energy | >60 | ×1.0 | 正常发挥 |
| energy | 30-60 | ×0.7 | 练不动了，效率下降 |
| energy | <30 | ×0.4 | 硬撑，几乎练不进去 |
| sanity | >50 | ×1.0 | 心态稳 |
| sanity | 20-50 | ×0.8 | 心烦意乱 |
| sanity | <20 | ×0.5 | 崩溃边缘，脑子里全是杂念 |

两个系数取**最低值**。如 energy=25, sanity=60 → 取 0.4。

#### 9.5.3 互动加成系数（聊天影响训练收益）

玩家在行程进行期间与偶像聊天，可能提升或降低训练收益。行程结算时检查该时段内的聊天记录：

| 互动情况 | 加成系数 | 判定依据 |
|---|---|---|
| 行程期间没聊天 | ×1.0 | 无互动 |
| 聊了但偶像情绪没变好 | ×1.0 | Persona Agent 返回 `interaction_quality: NEUTRAL` |
| 聊了且偶像心情变好 | ×1.2 | Persona Agent 返回 `interaction_quality: POSITIVE` |
| 聊天 + 成功鼓励（trust 高） | ×1.4 | `trust > 60` 且 `interaction_quality: POSITIVE` |
| 聊天但惹怒了偶像 | ×0.7 | Persona Agent 返回 `interaction_quality: NEGATIVE` |

Persona Agent 在被动回复时需要额外输出隐藏字段（不展示给玩家）：

```json
{
  "reply_text": "哼，你说得倒轻巧……不过，谢谢啦。",
  "mood_delta": +5,
  "interaction_quality": "POSITIVE"
}
```

#### 9.5.4 特质倍率（traits 决定，抽卡时固定）

| 特质 | 影响 |
|---|---|
| 努力型 | `trainingEfficiency: 1.3`，所有训练收益 ×1.3 |
| 天才型 | `trainingEfficiency: 0.8`，训练增长慢（但初始技能高） |
| 天生丽质 | 美容收益 ×1.5 |
| 练舞机器 | 舞蹈训练收益 ×1.3 |

消耗同样受特质影响：努力型的 `energyCostRate: 1.4`，即 energy 消耗 ×1.4。

#### 9.5.5 完整结算示例

偶像做 DANCE_TRAINING（2 小时）：

```
基础收益: dance +3

状态修正:
  energy = 45 → ×0.7
  sanity = 70 → ×1.0
  取最低 → ×0.7

互动加成:
  玩家在训练期间发消息鼓励，Persona Agent 返回 POSITIVE
  → ×1.2

特质倍率:
  努力型 trainingEfficiency = 1.3
  → ×1.3

最终: 3 × 0.7 × 1.2 × 1.3 = 3.276 → 取整 dance +3

消耗: energy -20 × energyCostRate(1.4) = energy -28
```

#### 9.5.6 玩家策略含义

- **训练前**：确保 energy 和 sanity 够高，否则训练效率打折
- **训练中**：适时发消息鼓励（但小心说错话反而减益）
- **训练后**：安排休息/美容恢复状态
- **整体节奏**：公演日前几天保状态，不能前一天还在高强度训练
- **互动时机**：信任值高时鼓励加成更大，低信任时不如不聊

### 9.6 Day 推进机制

- **1 游戏日 = 1 真实日**：游戏内 24h 与真实世界 24h 一一对应。**抽卡确认当天 = Day 1**，Idol 表需有 `gameStartDate`（抽卡日日期）；当日历日期 > gameStartDate + (idol.day - 1) 时推进 Day。
- BullMQ 定时任务在**真实每天 00:00**（cron）执行：
  1. 对每个偶像：若当前真实日期已大于当前 idol.day 对应的日期，则 `idol.day += 1`
  2. 为「新 Day 对应的真实日期」生成当日 Schedule（startTime/endTime 为真实日期时间）
  3. 重置 daily 数据（vigilance 清零）
  4. 检查 `storyline_templates` 是否有当天的剧本事件
  5. Phase 2：调用 Storyline Generator 预生成未来剧本
  6. 如果 `day > 30`，触发游戏结算

---

## 十、Socket 事件清单

| 事件名 | 方向 | 触发场景 | 前端处理 |
|---|---|---|---|
| `CHAT_MESSAGE` | Server → Client | 偶像回复/主动消息 | 插入消息流，播放提示音 |
| `CHAT_READ` | Server → Client | 偶像已读消息 | 对应消息状态变为 ✓✓已读 |
| `CHAT_LOCKED` | Server → Client | 查房触发 | 禁用输入框，显示锁定倒计时 |
| `CHAT_UNLOCKED` | Server → Client | 锁定到期 | 恢复输入框 |
| `DECISION_PUSH` | Server → Client | Type 2 决策事件 | 隐藏输入框，显示决策气泡 |
| `DECISION_RESULT` | Server → Client | 决策结算完成 | 显示结局文本，恢复输入框 |
| `TIMELINE_ALERT` | Server → Client | 时间轴新事件 | 插入时间轴节点，弹 Toast |
| `STATS_UPDATE` | Server → Client | 数值变化 | 人气跳动动画，雷达图更新 |
| `PRIVATE_STATS_UPDATE` | Server → Client | 隐藏属性变化 | 更新模糊状态条文案和颜色 |
| `BILLBOARD_UPDATE` | Server → Client | 热搜榜变动 | 更新热搜列表 |
| `DAY_ADVANCE` | Server → Client | 日期推进 | 更新 Day 显示，可能触发剧情 |
| `STORYLINE_EVENT` | Server → Client | Type 1 剧本事件 | 全屏/弹窗展示剧情 |

---

## 十一、API 接口清单

### 11.1 聊天相关

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/chat/send` | 发送聊天消息，触发 Persona Agent |
| GET | `/api/chat/history/:idolId` | 获取聊天记录（分页） |

### 11.2 决策相关

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/decision/choose` | 提交 Type 2 决策选择（A/B） |

### 11.3 行程相关

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/schedule/:idolId` | 获取当日行程表 |
| POST | `/api/schedule/intervene` | 行程干预，触发 Arbiter Agent |

### 11.4 数据中台

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/idol/:idolId/stats` | 获取偶像公开数据 |
| GET | `/api/idol/:idolId/status` | 获取模糊化的状态文案 |
| GET | `/api/billboard` | 获取热搜榜 |

### 11.5 资本操作

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/market/actions` | 获取可用操作列表（从 MarketActionTemplate 读取） |
| POST | `/api/market/execute` | 执行资本操作（扣费 + 入队延迟结算） |

### 11.6 时间轴

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/timeline/:idolId` | 获取时间轴事件列表（分页） |

### 11.7 抽卡系统

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/gacha/draw` | 执行一次抽卡，返回抽到的标签组合 |
| POST | `/api/gacha/confirm` | 确认抽卡结果，调用 Initializer Agent 生成人设 |
| POST | `/api/gacha/redraw` | 重抽（消耗资金），返回新标签组合 |
| GET | `/api/gacha/pool` | 获取当前标签池信息（展示用，不暴露概率细节） |

### 11.8 游戏流程

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/game/start` | 开始新游戏（输入姓名，进入抽卡流程） |
| GET | `/api/game/state/:idolId` | 获取当前游戏完整状态 |

---

## 十二、前端组件树

```
<App>
├── <GachaScreen>                   // 开局抽卡页面（游戏开始前）
│   ├── <NameInput />               // 输入偶像姓名
│   ├── <CardDrawAnimation />       // 抽卡翻牌动画
│   ├── <TagReveal />               // 标签展示（性格+技能+隐藏）
│   ├── <PersonaPreview />          // AI 生成的人设预览
│   └── <ConfirmOrRedraw />         // 确认 / 重抽按钮
│
├── <GameLayout>                    // 三栏布局容器（抽卡确认后进入）
│   ├── <LiveMonitor>               // 左栏：监控页
│   │   ├── <VideoPlaceholder />    // 视频占位区
│   │   ├── <StatusIndicators />    // 模糊状态条（体力/理智/信任）
│   │   └── <Timeline>             // 时间轴
│   │       ├── <TimelineNode />    // 事件节点（灰/黄/红）
│   │       └── <AmbientToast />    // 实况快讯浮窗
│   │
│   ├── <ChatWindow>                // 中栏：聊天页
│   │   ├── <MessageList>          // 消息流
│   │   │   ├── <UserMessage />
│   │   │   ├── <IdolMessage />
│   │   │   └── <SystemMessage />
│   │   ├── <DecisionBubble />      // 决策气泡（A/B 按钮）
│   │   ├── <ReadReceipt />         // 已读未读（✓已送达 / ✓✓已读）
│   │   └── <MessageInput />        // 输入框
│   │
│   └── <Dashboard>                 // 右栏：数据中台
│       ├── <DayCounter />          // Day 7 / 30
│       ├── <AnimatedNumber />      // 人气跳动
│       ├── <FundsDisplay />        // 资金余额
│       ├── <SkillRadar />          // 技能雷达图
│       ├── <Billboard />           // 热搜榜
│       └── <MarketActions />       // 资本操作按钮区
│
└── <StorylineOverlay />            // 全屏剧情弹窗（Type 1 事件）
```

---

## 十三、Zustand 状态管理

```typescript
interface GameStore {
  // 偶像数据
  idol: {
    id: string;
    name: string;
    day: number;
    publicStats: {
      popularity: number;
      skills: { vocal: number; dance: number; rap: number; visual: number; variety: number };
    };
    statusText: {
      energy: { label: string; level: 'green' | 'yellow' | 'orange' | 'red' };
      sanity: { label: string; level: 'green' | 'yellow' | 'orange' | 'red' };
      trust: { label: string; level: 'green' | 'yellow' | 'orange' | 'red' };
    };
  };

  // 用户数据
  user: { id: string; funds: number };

  // 聊天
  messages: Message[];  // 每条 Message 含 readStatus: 'sent' | 'read'
  isChatLocked: boolean;
  chatLockExpiry: number | null;
  pendingDecision: DecisionEvent | null;

  // 时间轴
  timelineEvents: TimelineEvent[];

  // 数据中台
  billboard: BillboardEntry[];
  marketActions: MarketAction[];

  // Actions
  addMessage: (msg: Message) => void;
  updateStats: (delta: Partial<PublicStats>) => void;
  updateStatus: (status: StatusText) => void;
  addTimelineEvent: (event: TimelineEvent) => void;
  setDecision: (decision: DecisionEvent | null) => void;
  setChatLocked: (locked: boolean, expiry?: number) => void;
}
```

---

## 十四、开发分期

### Phase 1：核心可玩（MVP）

- 开局抽卡流程（人设标签库 + 抽卡 UI + Initializer Agent）
- 前端三栏布局 + 基础组件
- 数据库 Schema + Prisma 迁移（含 PersonaTag、ScheduleActivityConfig）
- Persona Agent 聊天对话（含 interaction_quality 输出）
- Arbiter Agent 行程干预
- 行程收益系统（基础收益 + 状态修正 + 特质倍率）
- 手写 5-8 个关键 Day 剧本（storyline_templates MANUAL）
- 基础 Ambient Loop（简单骰子 + 固定事件池）
- 资本操作结算（1-2 种操作）
- Socket 基础通讯
- 视频区占位

### Phase 2：AI 增强

- Ambient Agent 接入（AI 生成随机事件）
- Initiative Agent 接入（偶像主动发消息）
- Director Agent 叙事生成
- 互动加成系数完善（行程中聊天影响训练收益）
- 公演数值引擎完善
- 更多 MarketActionTemplate 配置
- 更多 PersonaTag 标签扩充

### Phase 3：内容丰富

- Storyline Generator 接入（AI 预生成剧本）
- 视频区接入 API
- 多偶像排行榜
- 更多事件模板和性格特质
- 移动端适配（三栏 → Tab 切换）
- SSR/隐藏标签特殊事件链
