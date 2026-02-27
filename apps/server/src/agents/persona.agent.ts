import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VertexAI } from '@google-cloud/vertexai';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { z } from 'zod';

const personaReplySchema = z.object({
  reply_after_ms: z.number().min(0).max(40 * 60 * 1000).default(0),
  messages: z
    .array(
      z.object({
        text: z.string(),
        delay_ms: z.number().min(0).max(5000).default(0),
      }),
    )
    .min(1),
  mood_delta: z.number().default(0),
  interaction_quality: z
    .enum(['POSITIVE', 'NEUTRAL', 'NEGATIVE'])
    .default('NEUTRAL'),
});

type PersonaReply = z.infer<typeof personaReplySchema>;

@Injectable()
export class PersonaAgent {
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

  async reply(input: {
    idolName: string;
    traitsDescription: string;
    energy: number;
    sanity: number;
    trust: number;
    currentActivitySummary: string;
    todayScheduleSummary: string;
    todayEventsSummary: string;
    dailyRankSummary: string;
    interactionSummary: string;
    resolvedType1StorylineSummary: string;
    chatHistory: Array<{ sender: string; content: string }>;
    userMessage: string;
  }): Promise<PersonaReply> {
    const model = this.getGenerativeModel();
    const historyText =
      input.chatHistory
        .map((item) => `${item.sender}: ${item.content}`)
        .join('\n') || '无';

    const prompt = `
[System]
你是选秀偶像 ${input.idolName}。你在和经纪人聊天。
你的回复必须符合人设与当前状态，并参考今天已发生的事实。

[Persona]
${input.traitsDescription}

[Current State]
- 体力: ${input.energy}
- 理智: ${input.sanity}
- 信任: ${input.trust}

[Current Activity]
${input.currentActivitySummary}

[Today Schedule]
${input.todayScheduleSummary}

[Today Events]
${input.todayEventsSummary}

[Daily Rank]
${input.dailyRankSummary}

[User Interaction Record]
${input.interactionSummary}

[Resolved Type1 Storyline]
${input.resolvedType1StorylineSummary}

[Recent Chat History]
${historyText}

[User Input] ${input.userMessage}

[Behavior Rules]
1) 用口语回复 1-3 句话，不要书面腔
2) 必须体现当前状态：
   - 体力低时更疲惫
   - 理智低时更敏感或情绪化
   - 信任低时更防御和保留
3) 结合今天事件/剧情/排名/行程自然回应，不要机械复述列表
4) 不得编造未提供的关键事实
5) 根据当前活动、状态和人设，给出看到消息并开始回复的时间：
   - 输出 reply_after_ms（毫秒）
   - 高强度训练中通常更晚回复，休息中通常更快回复
   - reply_after_ms 范围 0~2400000
6) 将回复拆成 1-3 条消息，输出 messages 数组
   - 每条包含 text 和 delay_ms（相对上一条的间隔，毫秒）
   - 第一条 delay_ms 必须是 0
   - 后续 delay_ms 范围 300~5000，节奏符合人设
7) 输出字段：reply_after_ms, messages, mood_delta, interaction_quality(POSITIVE|NEUTRAL|NEGATIVE)
8) 严格 JSON，不要任何额外文本
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.7,
        },
      });

      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('') ?? '';

      const parsed = JSON.parse(text);
      return personaReplySchema.parse(parsed);
    } catch (error) {
      throw new InternalServerErrorException(
        `Persona agent failed: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
    }
  }

  async proactiveMessage(input: {
    idolName: string;
    traitsDescription: string;
    eventTitle: string;
    eventDescription: string;
    messageTone: string;
    messageHint: string;
    energy: number;
    sanity: number;
    trust: number;
  }): Promise<string> {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是选秀偶像 ${input.idolName}，你要主动给经纪人发消息。
[Traits] ${input.traitsDescription}
[Trigger] ${input.eventTitle}：${input.eventDescription}
[Tone] ${input.messageTone}
[Hint] ${input.messageHint}
[State] energy=${input.energy}, sanity=${input.sanity}, trust=${input.trust}

要求：
1) 主动消息 1-3 句话
2) 口语化，符合偶像人设
3) 只输出消息文本，不要 JSON
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.8,
        },
      });

      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('')
          .trim() ?? '';
      return text || '刚刚发生了一点事……你有空吗？';
    } catch {
      return '刚刚发生了一点事……你有空吗？';
    }
  }
}
