import { Prisma, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const personaTags = [
  {
    tagId: "TSUNDERE",
    name: "傲娇",
    category: "PERSONALITY",
    rarity: "COMMON",
    traitMods: { coaxDifficulty: 0.5 },
    skillMods: {},
    description: "trust 涨得慢但上限高。",
  },
  {
    tagId: "GLASS_HEART",
    name: "玻璃心",
    category: "PERSONALITY",
    rarity: "COMMON",
    traitMods: { stressResistance: -0.3 },
    skillMods: {},
    description: "sanity 容易暴跌。",
  },
  {
    tagId: "TALKATIVE",
    name: "话多",
    category: "PERSONALITY",
    rarity: "COMMON",
    traitMods: { initiativeRate: 0.3 },
    skillMods: {},
    description: "主动发消息概率高。",
  },
  {
    tagId: "ALOOF",
    name: "高冷",
    category: "PERSONALITY",
    rarity: "RARE",
    traitMods: { initiativeRate: -0.3 },
    skillMods: {},
    description: "主动发消息概率低。",
  },
  {
    tagId: "HARD_WORKER",
    name: "努力型",
    category: "PERSONALITY",
    rarity: "COMMON",
    traitMods: { trainingEfficiency: 0.3, energyCostRate: 0.4 },
    skillMods: {},
    description: "训练收益高但更累。",
  },
  {
    tagId: "GENIUS",
    name: "天才型",
    category: "PERSONALITY",
    rarity: "SSR",
    traitMods: { trainingEfficiency: -0.2 },
    skillMods: {},
    description: "初始技能高但训练增长慢。",
  },
  {
    tagId: "UNLUCKY",
    name: "运气差",
    category: "PERSONALITY",
    rarity: "COMMON",
    traitMods: { luckFactor: -0.3 },
    skillMods: {},
    description: "负面事件概率提高。",
  },
  {
    tagId: "SOCIAL_BUTTERFLY",
    name: "社牛",
    category: "PERSONALITY",
    rarity: "RARE",
    traitMods: {},
    skillMods: { variety: 10 },
    description: "综艺感有先天加成。",
  },
  {
    tagId: "HIDE_PAIN",
    name: "报喜不报忧",
    category: "PERSONALITY",
    rarity: "RARE",
    traitMods: {},
    skillMods: {},
    description: "出事不主动说，玩家难感知真实状态。",
  },
  {
    tagId: "BORN_BEAUTY",
    name: "天生丽质",
    category: "SKILL_TENDENCY",
    rarity: "RARE",
    traitMods: {},
    skillMods: { visual: 30 },
    description: "visual 基础 +30。",
  },
  {
    tagId: "DANCE_MACHINE",
    name: "练舞机器",
    category: "SKILL_TENDENCY",
    rarity: "COMMON",
    traitMods: {},
    skillMods: { dance: 20 },
    description: "dance 基础 +20。",
  },
  {
    tagId: "MIC_KING",
    name: "麦霸",
    category: "SKILL_TENDENCY",
    rarity: "COMMON",
    traitMods: {},
    skillMods: { vocal: 20 },
    description: "vocal 基础 +20。",
  },
  {
    tagId: "ALL_ROUNDER",
    name: "全能平庸",
    category: "SKILL_TENDENCY",
    rarity: "COMMON",
    traitMods: {},
    skillMods: { vocal: 5, dance: 5, rap: 5, visual: 5, variety: 5 },
    description: "所有项 +5。",
  },
  {
    tagId: "RAP_GOD",
    name: "说唱达人",
    category: "SKILL_TENDENCY",
    rarity: "RARE",
    traitMods: {},
    skillMods: { rap: 25 },
    description: "rap 基础 +25。",
  },
  {
    tagId: "GREEN_TEA",
    name: "绿茶",
    category: "HIDDEN",
    rarity: "SSR",
    traitMods: {},
    skillMods: {},
    description: "\"耿直人设\"热搜必翻车。",
  },
  {
    tagId: "SECRET_TALENT",
    name: "隐藏才华",
    category: "HIDDEN",
    rarity: "SSR",
    traitMods: {},
    skillMods: {},
    description: "特定事件后某项技能突然觉醒 +30。",
  },
  {
    tagId: "JINX",
    name: "扫把星",
    category: "HIDDEN",
    rarity: "RARE",
    traitMods: {},
    skillMods: {},
    description: "队友事件中更容易引发冲突。",
  },
];

const scheduleActivityConfigs = [
  {
    activity: "VOCAL_TRAINING",
    name: "声乐训练",
    durationHours: 2,
    baseRewards: { vocal: 3 },
    baseCosts: { energy: -15 },
    isTraining: true,
  },
  {
    activity: "DANCE_TRAINING",
    name: "舞蹈训练",
    durationHours: 2,
    baseRewards: { dance: 3 },
    baseCosts: { energy: -20 },
    isTraining: true,
  },
  {
    activity: "RAP_TRAINING",
    name: "说唱训练",
    durationHours: 2,
    baseRewards: { rap: 3 },
    baseCosts: { energy: -15 },
    isTraining: true,
  },
  {
    activity: "BEAUTY_CARE",
    name: "形象维护",
    durationHours: 1.5,
    baseRewards: { visual: 2 },
    baseCosts: { energy: -5, sanity: 10 },
    isTraining: false,
  },
  {
    activity: "VARIETY_PRACTICE",
    name: "综艺练习",
    durationHours: 2,
    baseRewards: { variety: 3 },
    baseCosts: { energy: -10 },
    isTraining: true,
  },
  {
    activity: "REST",
    name: "休息",
    durationHours: 2,
    baseRewards: {},
    baseCosts: { energy: 30, sanity: 15 },
    isTraining: false,
  },
  {
    activity: "SLEEP",
    name: "睡眠",
    durationHours: 8,
    baseRewards: {},
    baseCosts: { energy: 60, sanity: 20 },
    isTraining: false,
  },
  {
    activity: "LUNCH_BREAK",
    name: "午休",
    durationHours: 1,
    baseRewards: {},
    baseCosts: { energy: 10 },
    isTraining: false,
  },
  {
    activity: "REHEARSAL",
    name: "联排",
    durationHours: 3,
    baseRewards: { vocal: 1, dance: 1 },
    baseCosts: { energy: -25 },
    isTraining: true,
  },
  {
    activity: "FREE_TIME",
    name: "自由活动",
    durationHours: 1.5,
    baseRewards: {},
    baseCosts: { sanity: 10 },
    isTraining: false,
  },
];

const marketActionTemplates = [
  {
    actionId: "ACT_HOT_SEARCH_VOCAL",
    name: "购买热搜：神仙Vocal现场",
    costFunds: 5000,
    checkRule: { target_skill: "vocal", threshold: 80 },
    successOutcome: {
      effects: { popularity: 15000, sanity: 10, trust: 5 },
      trigger_ai_event: "EVT_MARKET_VOCAL_WIN",
    },
    failureOutcome: {
      effects: { popularity: 2000, sanity: -40, trust: -15 },
      trigger_ai_event: "EVT_MARKET_VOCAL_FAIL",
    },
    isActive: true,
  },
  {
    actionId: "ACT_HOT_SEARCH_DANCE",
    name: "购买热搜：刀群舞台直拍",
    costFunds: 4500,
    checkRule: { target_skill: "dance", threshold: 75 },
    successOutcome: {
      effects: { popularity: 12000, sanity: 8, trust: 3 },
      trigger_ai_event: "EVT_MARKET_DANCE_WIN",
    },
    failureOutcome: {
      effects: { popularity: 1500, sanity: -30, trust: -10 },
      trigger_ai_event: "EVT_MARKET_DANCE_FAIL",
    },
    isActive: true,
  },
  {
    actionId: "ACT_HIRE_WATER_ARMY",
    name: "雇佣水军控评",
    costFunds: 3000,
    checkRule: { target_stat: "trust", threshold: 40 },
    successOutcome: {
      effects: { popularity: 6000, sanity: -5, trust: -3 },
      trigger_ai_event: "EVT_MARKET_PR_CONTROL",
    },
    failureOutcome: {
      effects: { popularity: -3000, sanity: -20, trust: -8 },
      trigger_ai_event: "EVT_MARKET_PR_BACKFIRE",
    },
    isActive: true,
  },
  {
    actionId: "ACT_SHORT_VIDEO_CHALLENGE",
    name: "发起短视频挑战赛",
    costFunds: 3800,
    checkRule: { target_skill: "variety", threshold: 65 },
    successOutcome: {
      effects: { popularity: 9000, sanity: 6, trust: 2 },
      trigger_ai_event: "EVT_MARKET_SHORT_VIDEO_WIN",
    },
    failureOutcome: {
      effects: { popularity: 500, sanity: -18, trust: -6 },
      trigger_ai_event: "EVT_MARKET_SHORT_VIDEO_FAIL",
    },
    isActive: true,
  },
  {
    actionId: "ACT_COLLAB_STAGE",
    name: "跨团合作舞台联动",
    costFunds: 6200,
    checkRule: { target_skill: "rap", threshold: 70 },
    successOutcome: {
      effects: { popularity: 18000, sanity: 8, trust: 4 },
      trigger_ai_event: "EVT_MARKET_COLLAB_WIN",
    },
    failureOutcome: {
      effects: { popularity: -2000, sanity: -25, trust: -10 },
      trigger_ai_event: "EVT_MARKET_COLLAB_FAIL",
    },
    isActive: true,
  },
  {
    actionId: "ACT_FAN_MEET_FLASH",
    name: "限时粉丝见面会",
    costFunds: 4200,
    checkRule: { target_stat: "trust", threshold: 50 },
    successOutcome: {
      effects: { popularity: 11000, sanity: 10, trust: 6 },
      trigger_ai_event: "EVT_MARKET_FAN_MEET_WIN",
    },
    failureOutcome: {
      effects: { popularity: 1000, sanity: -12, trust: -4 },
      trigger_ai_event: "EVT_MARKET_FAN_MEET_FAIL",
    },
    isActive: true,
  },
];

const storylineTemplates = [
  {
    triggerDay: 1,
    triggerCond: Prisma.JsonNull,
    source: "MANUAL",
    isActive: true,
    content: {
      title: "开营仪式",
      scene_text: "练习生首次集结入营，节目组宣布 30 天赛程与淘汰规则。",
      video_url: null,
      type: "OPENING",
      has_decision: false,
      fixed_effects: { popularity: 500 },
      follow_up_event: "EVT_MENTOR_MEET",
    },
  },
  {
    triggerDay: 3,
    triggerCond: Prisma.JsonNull,
    source: "MANUAL",
    isActive: true,
    content: {
      title: "导师初见面",
      scene_text: "导师团公布初印象评价，要求 48 小时内准备小考。",
      video_url: null,
      type: "MENTOR_MEETING",
      has_decision: true,
      decision: {
        prompt: "导师提问：你希望冲击什么定位？",
        options: [
          { key: "A", label: "主唱位", effects: { trust: 5, sanity: -5 } },
          { key: "B", label: "舞担位", effects: { dance: 2, energy: -10 } },
        ],
      },
      fixed_effects: { popularity: 800 },
      follow_up_event: "EVT_FIRST_PERFORMANCE",
    },
  },
  {
    triggerDay: 7,
    triggerCond: Prisma.JsonNull,
    source: "MANUAL",
    isActive: true,
    content: {
      title: "第一次公演评级",
      scene_text: "所有练习生完成第一次公演，导师将给出 S/A/B/F 评级。",
      video_url: null,
      type: "PERFORMANCE",
      performance_config: {
        evaluated_skills: ["vocal", "dance"],
        weight: { vocal: 0.6, dance: 0.4 },
        thresholds: { S: 85, A: 70, B: 50, F: 0 },
        trait_modifiers: {
          stressResistance: {
            low: { penalty: -15 },
            high: { bonus: 10 },
          },
        },
      },
      has_decision: true,
      decision: {
        prompt: "上台前她紧张地看向你。",
        options: [
          { key: "A", label: "鼓励她稳住呼吸", effects: { sanity: 10, trust: 5 } },
          { key: "B", label: "强调必须拿高分", effects: { sanity: -8, trust: 10 } },
        ],
      },
      fixed_effects: { popularity: 1200 },
      follow_up_event: "EVT_GROUP_ASSIGNMENT",
    },
  },
  {
    triggerDay: 10,
    triggerCond: Prisma.JsonNull,
    source: "AI_GENERATED",
    isActive: true,
    content: {
      title: "小组分配",
      scene_text: "节目组按风格分组，新的队友关系和矛盾开始浮现。",
      video_url: null,
      type: "GROUP_ASSIGNMENT",
      has_decision: false,
      fixed_effects: { trust: -2 },
      follow_up_event: "EVT_ELIMINATION",
    },
  },
  {
    triggerDay: 15,
    triggerCond: Prisma.JsonNull,
    source: "MANUAL",
    isActive: true,
    content: {
      title: "淘汰赛",
      scene_text: "第一次淘汰公布，排名末位选手离场，气氛压抑。",
      video_url: null,
      type: "ELIMINATION",
      has_decision: true,
      decision: {
        prompt: "她情绪低落，问你还要不要继续拼命练。",
        options: [
          { key: "A", label: "继续冲刺", effects: { vocal: 2, energy: -20 } },
          { key: "B", label: "先休整状态", effects: { energy: 25, sanity: 10 } },
        ],
      },
      fixed_effects: { popularity: 900 },
      follow_up_event: "EVT_FAN_MEETING",
    },
  },
  {
    triggerDay: 20,
    triggerCond: Prisma.JsonNull,
    source: "AI_GENERATED",
    isActive: true,
    content: {
      title: "粉丝见面会",
      scene_text: "首次线下见面会开启，路人反馈和粉丝热度集中爆发。",
      video_url: null,
      type: "FAN_MEETING",
      has_decision: false,
      fixed_effects: { popularity: 2000, trust: 3 },
      follow_up_event: "EVT_SEMIFINAL",
    },
  },
  {
    triggerDay: 25,
    triggerCond: Prisma.JsonNull,
    source: "MANUAL",
    isActive: true,
    content: {
      title: "半决赛",
      scene_text: "半决赛舞台直播，现场与网络评分将共同决定晋级概率。",
      video_url: null,
      type: "SEMIFINAL",
      has_decision: true,
      decision: {
        prompt: "赛前最后 3 小时，你选择临时加练还是保状态？",
        options: [
          { key: "A", label: "加练", effects: { dance: 2, energy: -18 } },
          { key: "B", label: "保状态", effects: { sanity: 12, trust: 4 } },
        ],
      },
      fixed_effects: { popularity: 2500 },
      follow_up_event: "EVT_FINAL",
    },
  },
  {
    triggerDay: 30,
    triggerCond: Prisma.JsonNull,
    source: "MANUAL",
    isActive: true,
    content: {
      title: "总决赛",
      scene_text: "总决赛直播夜，最终排名即将揭晓。",
      video_url: null,
      type: "FINAL",
      has_decision: false,
      fixed_effects: { popularity: 3000 },
      follow_up_event: null,
    },
  },
];

async function main() {
  for (const tag of personaTags) {
    await prisma.personaTag.upsert({
      where: { tagId: tag.tagId },
      update: {
        name: tag.name,
        category: tag.category,
        rarity: tag.rarity,
        traitMods: tag.traitMods,
        skillMods: tag.skillMods,
        description: tag.description,
        isActive: true,
      },
      create: tag,
    });
  }

  for (const config of scheduleActivityConfigs) {
    await prisma.scheduleActivityConfig.upsert({
      where: { activity: config.activity },
      update: config,
      create: config,
    });
  }

  for (const action of marketActionTemplates) {
    await prisma.marketActionTemplate.upsert({
      where: { actionId: action.actionId },
      update: action,
      create: action,
    });
  }

  for (const template of storylineTemplates) {
    await prisma.storylineTemplate.upsert({
      where: {
        triggerDay_source: {
          triggerDay: template.triggerDay,
          source: template.source,
        },
      },
      update: {
        triggerCond: template.triggerCond,
        content: template.content,
        isActive: template.isActive,
      },
      create: template,
    });
  }

  console.log("Seed completed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
