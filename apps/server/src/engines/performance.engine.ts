import { Injectable } from '@nestjs/common';

type IdolForPerformance = {
  publicStats: {
    skills: Record<string, number>;
  };
  privateStats: {
    energy: number;
    sanity: number;
  };
  traits: Record<string, number>;
};

type PerformanceConfig = {
  evaluated_skills: string[];
  weight: Record<string, number>;
  thresholds: Record<string, number>;
  trait_modifiers?: {
    stressResistance?: {
      low?: { penalty?: number };
      high?: { bonus?: number };
    };
  };
};

@Injectable()
export class PerformanceEngine {
  evaluate(idol: IdolForPerformance, config: PerformanceConfig) {
    const evaluatedSkills = config.evaluated_skills ?? [];
    const weight = config.weight ?? {};
    const thresholds = config.thresholds ?? { S: 85, A: 70, B: 50, F: 0 };

    let score = evaluatedSkills.reduce((sum, skill) => {
      const skillValue = Number(idol.publicStats.skills[skill] ?? 0);
      const w = Number(weight[skill] ?? 0);
      return sum + skillValue * w;
    }, 0);

    const stressResistance = Number(idol.traits.stressResistance ?? 0.5);
    const stressModifier = config.trait_modifiers?.stressResistance;
    if (stressResistance < 0.3) {
      score += Number(stressModifier?.low?.penalty ?? 0);
    } else if (stressResistance > 0.7) {
      score += Number(stressModifier?.high?.bonus ?? 0);
    }

    if (Number(idol.privateStats.energy ?? 100) < 20) score *= 0.6;
    if (Number(idol.privateStats.sanity ?? 70) < 30) score *= 0.7;

    const grade =
      score >= Number(thresholds.S ?? 85)
        ? 'S'
        : score >= Number(thresholds.A ?? 70)
          ? 'A'
          : score >= Number(thresholds.B ?? 50)
            ? 'B'
            : 'F';

    const gradeEffects = {
      S: { popularity: 30000, sanity: 20, trust: 10 },
      A: { popularity: 15000, sanity: 10, trust: 5 },
      B: { popularity: 5000, sanity: -5, trust: 0 },
      F: { popularity: -2000, sanity: -40, trust: -15 },
    } as const;

    return {
      score: Number(score.toFixed(2)),
      grade,
      effects: gradeEffects[grade],
    };
  }
}
