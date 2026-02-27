import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VertexAI } from '@google-cloud/vertexai';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { z } from 'zod';

const initiativeSchema = z.object({
  should_send: z.boolean(),
  tone: z.string().default('有点委屈，想要安慰'),
  hint: z.string().default('希望经纪人给出明确反馈'),
});

type InitiativeOutput = z.infer<typeof initiativeSchema>;

@Injectable()
export class InitiativeAgent {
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
    severity: 'MINOR' | 'MODERATE' | 'MAJOR';
    eventTitle: string;
    eventDescription: string;
    energy: number;
    sanity: number;
    trust: number;
  }): Promise<InitiativeOutput> {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是偶像主动沟通判断器，输出严格 JSON。
[Idol] ${input.idolName}
[Traits] ${input.traitsDescription}
[Event] ${input.eventTitle} - ${input.eventDescription}
[Severity] ${input.severity}
[State] energy=${input.energy}, sanity=${input.sanity}, trust=${input.trust}

规则倾向：
- MAJOR: 大概率 should_send=true
- trust > 70: 更容易主动沟通
- sanity < 35: 更容易主动沟通

输出字段：
- should_send: boolean
- tone: string
- hint: string
只输出 JSON。
`.trim();

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.5,
        },
      });
      const text =
        result.response.candidates?.[0]?.content?.parts
          ?.map((part) => ('text' in part ? part.text : ''))
          .join('') ?? '';
      return initiativeSchema.parse(JSON.parse(text));
    } catch {
      const shouldSend =
        input.severity === 'MAJOR' ||
        input.sanity < 35 ||
        (input.severity === 'MODERATE' && input.trust >= 50);
      return {
        should_send: shouldSend,
        tone: input.severity === 'MAJOR' ? '情绪波动明显，急需倾诉' : '有点委屈，想被安慰',
        hint: '想确认经纪人是否会站在她这边',
      };
    }
  }
}
