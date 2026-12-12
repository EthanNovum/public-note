window.FORM_CONFIG = {
  id: 'ideas-1213',
  title: '你想做一个什么 Web App / 小程序？',
  subtitle: '北京 AI 营 · Day 2 · 想法收集',
  intro: '不用想得很完整。先写下你最想做的一个小产品，以及你是怎么发现这个需求的。',
  submitText: '提 交',
  successMessage: '✅ 已提交！明天上课我们会一起看这些想法',
  adminPassword: '1234',
  pollMs: 3000,

  // 姓名单独存到 student_name 列；其余字段存进 answers jsonb
  studentNameField: 'student_name',

  fields: [
    {
      key: 'student_name',
      label: '你的姓名',
      type: 'text',
      required: true,
      maxLength: 30,
      placeholder: '请输入你的姓名',
      autocomplete: 'off'
    },
    {
      key: 'idea',
      label: '想做一个什么 Web App / 小程序？先给它起个名字，再用一句话说明它是做什么的。',
      type: 'textarea',
      required: true,
      maxLength: 120,
      rows: 3,
      placeholder: '例如：猫猫狗狗 —— 一个记录宠物喂药时间的小应用',
      card: true,
      cardTitle: true,
      exportLabel: '想法'
    },
    {
      key: 'audience',
      label: '这个 App 主要给谁用？',
      type: 'text',
      required: true,
      maxLength: 60,
      placeholder: '写具体一点，例如：我自己、养猫的同学、经常出差的家长',
      card: true,
      cardLabel: '👥 用户',
      exportLabel: '给谁用'
    },
    {
      key: 'source',
      label: '你是在什么场景下发现这个需求的？',
      type: 'textarea',
      required: false,
      maxLength: 200,
      rows: 3,
      placeholder: '例如：我自己养猫，每次喂药都记不住时间，经常漏掉',
      card: true,
      cardLabel: '📍 场景',
      exportLabel: '需求场景'
    }
  ],

  displayTitle: 'Web App / 小程序想法',
  displaySubtitle: '北京 AI 营 · Day 2 — 实时更新',
  emptyText: '等待同学们提交想法…',

  export: {
    title: 'Web App / 小程序想法收集'
  }
};
