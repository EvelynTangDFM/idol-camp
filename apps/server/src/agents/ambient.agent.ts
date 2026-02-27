import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VertexAI } from '@google-cloud/vertexai';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { z } from 'zod';

const ambientEventSchema = z.object({
  title: z.string(),
  description: z.string(),
  severity: z.enum(['MINOR', 'MODERATE', 'MAJOR']).default('MINOR'),
  effects: z
    .object({
      sanity: z.number().optional(),
      energy: z.number().optional(),
    })
    .default({}),
  proactive_hint: z.string().default(''),
});

type AmbientEventOutput = z.infer<typeof ambientEventSchema>;

@Injectable()
export class AmbientAgent {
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

  async generateEvent(input: {
    idolName: string;
    activity: string;
    traitsDescription: string;
    energy: number;
    sanity: number;
    trust: number;
  }): Promise<AmbientEventOutput> {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是偶像养成游戏的环境事件生成器，输出严格 JSON。
[Idol] ${input.idolName}
[Activity] ${input.activity}
[Traits] ${input.traitsDescription}
[Stats] energy=${input.energy}, sanity=${input.sanity}, trust=${input.trust}

要求：
1) 生成 1 条贴合当前活动的短事件
2) 字段：title, description, severity(MINOR|MODERATE|MAJOR), effects, proactive_hint
3) effects 只允许 sanity/energy，数值范围 -15 到 +10
4) 只输出 JSON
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
      const parsed = ambientEventSchema.parse(JSON.parse(text));
      return {
        ...parsed,
        effects: {
          sanity:
            typeof parsed.effects.sanity === 'number'
              ? this.clamp(parsed.effects.sanity, -15, 10)
              : undefined,
          energy:
            typeof parsed.effects.energy === 'number'
              ? this.clamp(parsed.effects.energy, -15, 10)
              : undefined,
        },
      };
    } catch {
      return {
        title: '临时状态波动',
        description: `${input.idolName} 在 ${input.activity} 中出现短暂状态起伏。`,
        severity: input.energy < 30 || input.sanity < 30 ? 'MODERATE' : 'MINOR',
        effects: {
          sanity: input.sanity < 30 ? -4 : 2,
          energy: input.energy < 30 ? -4 : 1,
        },
        proactive_hint: '想确认经纪人是否关注她现在的状态',
      };
    }
  }

  private clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }
}
