import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VertexAI } from '@google-cloud/vertexai';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { z } from 'zod';

const scheduleItemSchema = z.object({
  activity: z.string(),
  startHour: z.number(),
  durationHours: z.number(),
});

const dayScheduleSchema = z.object({
  schedule: z.array(scheduleItemSchema),
});

const performanceNarrativeSchema = z.object({
  timeline_events: z
    .array(
      z.object({
        time_offset_minutes: z.number(),
        title: z.string(),
        description: z.string(),
        severity: z.enum(['MINOR', 'MODERATE', 'MAJOR']),
      }),
    )
    .default([]),
  triggers_idol_message: z.boolean().default(false),
  message_context: z.string().default(''),
});

const decisionOutcomeSchema = z.object({
  outcome_text: z.string(),
});

const ambientNarrativeSchema = z.object({
  title: z.string(),
  description: z.string(),
});

const marketNarrativeSchema = z.object({
  title: z.string(),
  description: z.string(),
  keyword: z.string().default('热搜词条'),
});

@Injectable()
export class DirectorAgent {
  constructor(private readonly configService: ConfigService) {}

  private getGenerativeModel() {
    const credentialsPathRaw = this.configService.get<string>(
      'GOOGLE_APPLICATION_CREDENTIALS',
    );
    if (!credentialsPathRaw) {
      throw new InternalServerErrorException(
        'GOOGLE_APPLICATION_CREDENTIALS is not configured.',
      );
    }

    const credentialsPath = isAbsolute(credentialsPathRaw)
      ? credentialsPathRaw
      : resolve(process.cwd(), credentialsPathRaw);
    process.env.GOOGLE_APPLICATION_CREDENTIALS = credentialsPath;

    const credentialJson = JSON.parse(readFileSync(credentialsPath, 'utf-8'));
    const projectId =
      this.configService.get<string>('VERTEX_PROJECT_ID') ??
      credentialJson.project_id;
    const location =
      this.configService.get<string>('VERTEX_LOCATION') ?? 'us-central1';
    const model =
      this.configService.get<string>('VERTEX_MODEL') ?? 'gemini-2.0-flash-001';

    const vertexAI = new VertexAI({ project: projectId, location });
    return vertexAI.getGenerativeModel({ model });
  }

  async generatePerformanceNarrative(input: {
    idolName: string;
    grade: string;
    score: number;
    effects: Record<string, number>;
  }) {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是剧情导演，根据公演结算结果输出 JSON。
[Idol] ${input.idolName}
[Result] grade=${input.grade}, score=${input.score}
[Effects] ${JSON.stringify(input.effects)}

输出字段：
- timeline_events: 2-3 个事件（title/description/severity）
- triggers_idol_message: boolean
- message_context: string
只输出 JSON。
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
      });
      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('') ?? '';
      return performanceNarrativeSchema.parse(JSON.parse(text));
    } catch {
      return {
        timeline_events: [
          {
            time_offset_minutes: 0,
            title: '公演结算完成',
            description: `${input.idolName} 本次评级 ${input.grade}，得分 ${input.score}。`,
            severity: input.grade === 'F' ? 'MAJOR' : 'MODERATE',
          },
        ],
        triggers_idol_message: true,
        message_context: `${input.idolName} 想聊聊这次公演结果。`,
      };
    }
  }

  async generateDecisionOutcome(input: {
    idolName: string;
    decisionPrompt: string;
    chosenOptionLabel: string;
    effects: Record<string, number>;
  }) {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是剧情导演，生成一句决策结局文本，只输出 JSON。
[Idol] ${input.idolName}
[Prompt] ${input.decisionPrompt}
[Choice] ${input.chosenOptionLabel}
[Effects] ${JSON.stringify(input.effects)}

输出：{"outcome_text":"..."}
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
      });
      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('') ?? '';
      return decisionOutcomeSchema.parse(JSON.parse(text));
    } catch {
      return {
        outcome_text: `${input.idolName} 选择了「${input.chosenOptionLabel}」，状态发生了变化。`,
      };
    }
  }

  async generateAmbientNarrative(input: {
    idolName: string;
    activity: string;
    eventTitle: string;
    eventDescription: string;
    severity: 'MINOR' | 'MODERATE' | 'MAJOR';
    effects: Record<string, number | undefined>;
  }) {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是剧情导演，润色一条环境事件文案，输出 JSON。
[Idol] ${input.idolName}
[Activity] ${input.activity}
[Raw Event] ${input.eventTitle} - ${input.eventDescription}
[Severity] ${input.severity}
[Effects] ${JSON.stringify(input.effects)}

输出：
{"title":"...", "description":"..."}
要求：title 8-16 字；description 20-50 字；语气贴合偶像养成游戏。
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
      });
      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('') ?? '';
      return ambientNarrativeSchema.parse(JSON.parse(text));
    } catch {
      return {
        title: input.eventTitle,
        description: input.eventDescription,
      };
    }
  }

  async generateMarketNarrative(input: {
    idolName: string;
    actionName: string;
    success: boolean;
    effects: Record<string, number>;
  }) {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是剧情导演，生成热搜结算文案，输出 JSON。
[Idol] ${input.idolName}
[Action] ${input.actionName}
[Result] ${input.success ? 'SUCCESS' : 'FAILURE'}
[Effects] ${JSON.stringify(input.effects)}

输出：
{"title":"...", "description":"...", "keyword":"..."}
要求：keyword 为可展示的热搜短词（6-16 字）。
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.75 },
      });
      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('') ?? '';
      return marketNarrativeSchema.parse(JSON.parse(text));
    } catch {
      return {
        title: input.success ? '热搜操作成功' : '热搜操作翻车',
        description: input.success
          ? `${input.actionName} 结算成功，热度开始发酵。`
          : `${input.actionName} 口碑失控，舆论出现反噬。`,
        keyword: input.success ? `${input.idolName} 热搜上榜` : `${input.idolName} 争议发酵`,
      };
    }
  }

  async generateDaySchedule(input: {
    idolName: string;
    traits: string;
    day: number;
    startHour: number;
    availableActivities: string[];
  }) {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是偶像训练营行程规划师。请为选手安排一天的训练行程（从 ${input.startHour}:00 到次日 00:00），输出 JSON。
[Idol] ${input.idolName}
[Day] 第 ${input.day} 天
[Traits] ${input.traits}
[可选活动] ${input.availableActivities.join('、')}

规则：
1) 行程必须覆盖 ${input.startHour}:00 到 24:00（或 23:00-07:00 SLEEP），不留空白
2) 每个活动 activity 必须是可选活动之一
3) SLEEP 固定 23:00 起（durationHours=8），LUNCH_BREAK 固定 12:00（1h）
4) 训练类活动 1-3 小时，REST/FREE_TIME 1-2 小时
5) 合理安排训练与休息交替
6) startHour 为整数，durationHours 为整数或 0.5 的倍数

输出格式：
{"schedule":[{"activity":"...","startHour":9,"durationHours":2},...]"}
严格 JSON，无额外文本。
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.8,
        },
      });

      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('') ?? '';

      const parsed = dayScheduleSchema.parse(JSON.parse(text));
      return parsed.schedule;
    } catch {
      return this.fallbackSchedule(input.startHour);
    }
  }

  private fallbackSchedule(startHour: number) {
    const items: Array<{ activity: string; startHour: number; durationHours: number }> = [];
    const clampedStart = Math.max(0, Math.min(23, startHour));
    let hour = clampedStart;

    const cycle = ['VOCAL_TRAINING', 'DANCE_TRAINING', 'RAP_TRAINING', 'REST', 'FREE_TIME'];
    let cycleIdx = 0;

    while (hour < 23) {
      if (hour < 12 && hour + 2 > 12) {
        items.push({ activity: cycle[cycleIdx % cycle.length], startHour: hour, durationHours: 12 - hour });
        hour = 12;
        continue;
      }
      if (hour === 12) {
        items.push({ activity: 'LUNCH_BREAK', startHour: 12, durationHours: 1 });
        hour = 13;
        continue;
      }
      const nextHour = Math.min(23, hour + 2);
      items.push({
        activity: cycle[cycleIdx % cycle.length],
        startHour: hour,
        durationHours: nextHour - hour,
      });
      hour = nextHour;
      cycleIdx += 1;
    }

    items.push({ activity: 'SLEEP', startHour: 23, durationHours: 8 });
    return items;
  }
}
