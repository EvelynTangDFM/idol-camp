import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VertexAI } from '@google-cloud/vertexai';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { z } from 'zod';

const arbiterSchema = z.object({
  accept: z.boolean(),
  reason_for_user: z.string(),
  action_trigger: z.string().default('NONE'),
  internal_note: z.string().default(''),
});

type ArbiterOutput = z.infer<typeof arbiterSchema>;

@Injectable()
export class ArbiterAgent {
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

  async decide(input: {
    idolName: string;
    traitsDescription: string;
    trust: number;
    sanity: number;
    energy: number;
    currentSchedule: string;
    userIntent: string;
  }): Promise<ArbiterOutput> {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是规则裁判，判定偶像是否接受经纪人的行程干预。严格输出 JSON。
[Idol] ${input.idolName}
[Traits] ${input.traitsDescription}
[Current Stats] Trust=${input.trust}, Sanity=${input.sanity}, Energy=${input.energy}
[Current Schedule] ${input.currentSchedule}
[User Intent] ${input.userIntent}

规则：
1) Trust < 30：强制拒绝
2) Trust 30-50：50% 概率拒绝
3) Trust > 50：大概率接受，除非明显违背性格
4) 输出字段：accept, reason_for_user, action_trigger, internal_note
5) 只输出 JSON
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
      });

      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('') ?? '';

      return arbiterSchema.parse(JSON.parse(text));
    } catch (error) {
      throw new InternalServerErrorException(
        `Arbiter agent failed: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
    }
  }
}
