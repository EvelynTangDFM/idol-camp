import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VertexAI } from '@google-cloud/vertexai';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { z } from 'zod';

const initializerSchema = z.object({
  persona_description: z.string(),
  traits: z
    .object({
      coaxDifficulty: z.number().default(1),
      stressResistance: z.number().default(0.5),
      luckFactor: z.number().default(0.5),
      trainingEfficiency: z.number().default(1),
      energyCostRate: z.number().default(1),
      initiativeRate: z.number().default(1),
      personality: z.array(z.string()).default([]),
      hidden_tags: z.array(z.string()).default([]),
    })
    .passthrough(),
  initial_public_stats: z.object({
    popularity: z.number().default(1000),
    skills: z.object({
      vocal: z.number().default(25),
      dance: z.number().default(25),
      rap: z.number().default(25),
      visual: z.number().default(25),
      variety: z.number().default(25),
    }),
  }),
  initial_private_stats: z.object({
    energy: z.number().default(100),
    sanity: z.number().default(70),
    trust: z.number().default(40),
    vigilance: z.number().default(0),
  }),
  persona_prompt_additions: z.array(z.string()).default([]),
});

export type InitializerOutput = z.infer<typeof initializerSchema>;

@Injectable()
export class InitializerAgent {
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

  async generateProfile(input: {
    idolName: string;
    personalityTags: string[];
    skillTags: string[];
    hiddenTags: string[];
  }): Promise<InitializerOutput> {
    const model = this.getGenerativeModel();
    const prompt = `
[System] 你是偶像人设生成器。根据抽到的标签组合，生成一个完整且自洽的偶像初始档案，必须输出 JSON。

偶像名：${input.idolName}
抽到的性格标签：${input.personalityTags.join('、') || '无'}
抽到的技能倾向：${input.skillTags.join('、') || '无'}
抽到的隐藏标签：${input.hiddenTags.join('、') || '无'}

要求：
1) 生成 persona_description（2-3 句话）
2) 生成 traits，包含：coaxDifficulty、stressResistance、luckFactor、trainingEfficiency、energyCostRate、initiativeRate、personality、hidden_tags
3) 生成 initial_public_stats：popularity 与 skills(vocal/dance/rap/visual/variety)
4) 生成 initial_private_stats：energy/sanity/trust/vigilance
5) 生成 persona_prompt_additions（3-5条）
6) 严格输出 JSON，不要输出任何额外文本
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

      const parsedJson = JSON.parse(text) as unknown;
      return initializerSchema.parse(this.normalizeModelOutput(parsedJson));
    } catch (error) {
      return this.buildFallbackProfile(input);
    }
  }

  private normalizeModelOutput(output: unknown) {
    if (Array.isArray(output) && output.length > 0) {
      return output[0];
    }
    return output;
  }

  private buildFallbackProfile(input: {
    idolName: string;
    personalityTags: string[];
    skillTags: string[];
    hiddenTags: string[];
  }): InitializerOutput {
    const skills = {
      vocal: 25,
      dance: 25,
      rap: 25,
      visual: 25,
      variety: 25,
    };

    for (const tag of input.skillTags) {
      const name = tag.toLowerCase();
      if (name.includes('vocal') || tag.includes('声')) skills.vocal += 8;
      if (name.includes('dance') || tag.includes('舞')) skills.dance += 8;
      if (name.includes('rap') || tag.includes('说唱')) skills.rap += 8;
      if (name.includes('visual') || tag.includes('颜')) skills.visual += 8;
      if (name.includes('variety') || tag.includes('综艺')) skills.variety += 8;
    }

    return initializerSchema.parse({
      persona_description: `${input.idolName} 给人第一印象真诚努力，舞台上有明显成长潜力。`,
      traits: {
        coaxDifficulty: 1,
        stressResistance: 0.5,
        luckFactor: 0.5,
        trainingEfficiency: 1,
        energyCostRate: 1,
        initiativeRate: 1,
        personality: input.personalityTags,
        hidden_tags: input.hiddenTags,
      },
      initial_public_stats: {
        popularity: 1000,
        skills,
      },
      initial_private_stats: {
        energy: 100,
        sanity: 70,
        trust: 40,
        vigilance: 0,
      },
      persona_prompt_additions: [
        '说话口语化，情绪真实',
        '在压力下会寻求经纪人反馈',
        '遇到成绩起伏时会自我反思',
      ],
    });
  }
}
