import {
  type LayoutSettings,
  type ResumeDocument,
  type RichTextValue,
  type WorkspaceStoreData,
  layoutSettingsSchema,
  workspaceStoreSchema,
} from './resume-schema'

function text(value: string): RichTextValue {
  return value ? [{ type: 'text', text: value }] : []
}

function boldLead(lead: string, rest: string): RichTextValue {
  const nodes: RichTextValue = [{ type: 'text', text: lead, bold: true }]
  if (rest) {
    nodes.push({ type: 'text', text: rest })
  }
  return nodes
}

export function createDefaultLayoutSettings(): LayoutSettings {
  return layoutSettingsSchema.parse({
    fontSize: 9.2,
    lineHeight: 1.23,
    paraGap: 1.3,
    marginX: 9,
    marginY: 6,
    brandColor: '#183e59',
    accentColor: '#a8442f',
    showPhoto: false,
  })
}

export function createDefaultResumeDocument(): ResumeDocument {
  return {
    header: {
      name: text('林沐'),
      target: text('求职意向：产品运营 / 用户增长 / 策略运营'),
      contacts: [
        {
          id: 'contact-1',
          content: text('杭州 ｜ 138****2608 ｜ lin.mu@example.com'),
        },
        {
          id: 'contact-2',
          content: text('2027 届本科生 ｜ 可实习 4 个月，每周到岗 5 天'),
        },
      ],
      photoDataUrl: null,
    },
    sections: {
      education: {
        title: text('教育背景'),
        items: [
          {
            id: 'edu-1',
            school: text('示例大学'),
            badge: text('211 / 双一流'),
            major: text('市场营销 ｜ 本科'),
            date: text('2023.09 — 2027.06'),
            detail: text(
              'GPA：3.7 / 4.0，专业前 15%；主修统计学、市场营销、消费者行为学、管理学。',
            ),
          },
        ],
      },
      skills: {
        title: text('技能与工具'),
        items: [
          {
            id: 'skill-1',
            content: boldLead(
              '运营与数据：',
              '用户反馈分析、活动执行、商家跟进、基础指标复盘；Excel 透视表、SUMIFS、XLOOKUP、基础图表。',
            ),
          },
          {
            id: 'skill-2',
            content: boldLead(
              '内容与协作：',
              '飞书文档与多维表格、PowerPoint、剪映；英语 CET-6，可阅读英文业务资料并整理基础文案。',
            ),
          },
        ],
      },
      internships: {
        title: text('实习经历'),
        items: [
          {
            id: 'intern-tencent',
            company: text('腾讯'),
            role: text('内容社区 · 用户运营实习生'),
            date: text('2026.03 — 2026.08'),
            logo: { type: 'builtin', key: 'tencent', name: '腾讯' },
            projects: [
              {
                id: 'tencent-new-user',
                title: text('新用户内容发现与收藏引导优化'),
                scope: text('反馈分析 / 引导文案 / 效果跟进'),
                date: text('2026.03 — 2026.06'),
                background: boldLead(
                  '项目背景：',
                  '内容社区新用户进入后存在选题难找、收藏入口不清等问题；作为用户运营实习生，协助负责人梳理首周阅读路径，推进内容推荐与收藏引导优化。',
                ),
                bullets: [
                  {
                    id: 'tencent-new-user-b1',
                    content: [
                      { type: 'text', text: '问题定位：', bold: true },
                      {
                        type: 'text',
                        text: '按团队口径整理曝光、点击和收藏数据，结合评论、问卷及访谈记录，区分内容不匹配、入口难找和规则不清等问题；输出',
                      },
                      { type: 'text', text: '用户路径图与问题清单', bold: true },
                      { type: 'text', text: '，标注发生场景和处理优先级。' },
                    ],
                  },
                  {
                    id: 'tencent-new-user-b2',
                    content: boldLead(
                      '方案推进：',
                      '针对高频卡点，整理主题卡片示例、推荐理由及收藏提示文案，写清展示位置、适用人群和预期动作；与运营、产品、设计同事确认修改范围，跟进上线检查并回收异常反馈。',
                    ),
                  },
                  {
                    id: 'tencent-new-user-b3',
                    content: [
                      { type: 'text', text: '跟踪复盘：', bold: true },
                      {
                        type: 'text',
                        text: '对比上线前后同渠道的新用户批次，以“进入专区后首周至少收藏一次”的用户占比统计，观察到',
                      },
                      { type: 'text', text: '收藏率由 18.4% 至 22.1%', bold: true },
                      { type: 'text', text: '；在复盘中同步注明内容供给差异，作为后续迭代参考。' },
                    ],
                  },
                ],
              },
              {
                id: 'tencent-feedback',
                title: text('用户反馈台账与问题闭环'),
                scope: text('分类整理 / 跨团队跟进'),
                date: text('2026.06 — 2026.08'),
                background: boldLead(
                  '项目背景：',
                  '用户意见分散在评论、问卷和客服记录中，重复问题难追踪；负责维护统一台账，帮助团队明确问题状态与跟进对象。',
                ),
                bullets: [
                  {
                    id: 'tencent-feedback-b1',
                    content: [
                      { type: 'text', text: '台账搭建：', bold: true },
                      {
                        type: 'text',
                        text: '将脱敏反馈按内容质量、规则理解、功能体验分类，合并重复记录；补充问题描述、复现截图、负责人和处理状态，形成',
                      },
                      { type: 'text', text: '周度待办清单与常见问题答复库', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                  {
                    id: 'tencent-feedback-b2',
                    content: boldLead(
                      '闭环跟进：',
                      '依据负责人确认的优先级对接相关同事，补齐用户诉求和场景信息；对延期事项记录原因，更新答复口径，上线后核对问题是否解决，将共性问题与建议汇入周报。',
                    ),
                  },
                ],
              },
            ],
          },
          {
            id: 'intern-alibaba',
            company: text('阿里巴巴'),
            role: text('国际站 · 商家运营实习生'),
            date: text('2025.08 — 2025.12'),
            logo: { type: 'builtin', key: 'alibabadotcom', name: '阿里巴巴 Alibaba.com' },
            projects: [
              {
                id: 'alibaba-onboarding',
                title: text('新商家入驻与首月经营跟进'),
                scope: text('商家分层 / 任务提醒 / 答疑整理'),
                date: text('2025.08 — 2025.10'),
                background: boldLead(
                  '项目背景：',
                  '跨境 B2B 平台的新服饰商家容易卡在商品信息完善和活动准备环节；配合行业运营梳理上手流程，负责经营数据整理、商家答疑和任务跟进。',
                ),
                bullets: [
                  {
                    id: 'alibaba-onboarding-b1',
                    content: [
                      { type: 'text', text: '分层诊断：', bold: true },
                      { type: 'text', text: '根据团队提供的经营数据，整理' },
                      { type: 'text', text: '80 家新商家', bold: true },
                      {
                        type: 'text',
                        text: '的上架状态、信息完整度和咨询记录，区分资料缺失、规则理解不足与商品说明不完整等原因，建立分层跟进台账。',
                      },
                    ],
                  },
                  {
                    id: 'alibaba-onboarding-b2',
                    content: [
                      { type: 'text', text: '执行落地：', bold: true },
                      { type: 'text', text: '将高频问题沉淀为' },
                      { type: 'text', text: '商品上架检查表与报名 FAQ', bold: true },
                      {
                        type: 'text',
                        text: '，覆盖图片、规格、起订量及交期等信息；按节点提醒商家补充材料，将复杂问题整理后转交相关同事，并回填处理结果。',
                      },
                    ],
                  },
                  {
                    id: 'alibaba-onboarding-b3',
                    content: [
                      { type: 'text', text: '结果沉淀：', bold: true },
                      { type: 'text', text: '跟进同一批商家四周，观察到商品信息完整率由' },
                      { type: 'text', text: '76% 至 89%', bold: true },
                      {
                        type: 'text',
                        text: '；将未完成事项回收至下周待办，按问题类型更新答疑材料，便于后续批次复用。',
                      },
                    ],
                  },
                ],
              },
              {
                id: 'alibaba-campaign',
                title: text('采购季活动报名与素材协同'),
                scope: text('活动执行 / 材料核对 / 数据复盘'),
                date: text('2025.10 — 2025.12'),
                background: boldLead(
                  '项目背景：',
                  '采购季活动需要商家按时完成报名、商品自检和素材提报；负责进度台账与材料核对，协助行业运营减少活动前的重复沟通。',
                ),
                bullets: [
                  {
                    id: 'alibaba-campaign-b1',
                    content: boldLead(
                      '活动推进：',
                      '依据规则整理时间表与提报清单，按待报名、审核中、待补充和已确认跟进；核对主图尺寸、活动表达与商品链接，将异常项回传商家，跟进修订和确认，保留沟通记录。',
                    ),
                  },
                  {
                    id: 'alibaba-campaign-b2',
                    content: [
                      { type: 'text', text: '复盘输出：', bold: true },
                      {
                        type: 'text',
                        text: '汇总曝光、点击和询盘表现，与前一周期对照并记录商品、资源位等变化；区分流量不足与详情页承接问题，输出',
                      },
                      { type: 'text', text: '活动复盘表与下轮商家沟通建议', bold: true },
                      { type: 'text', text: '，供负责人判断推进方向。' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      personal: {
        title: text('项目经历'),
        items: [
          {
            id: 'personal-douyin',
            title: text('抖音「校园效率笔记」'),
            role: text('独立内容运营'),
            date: text('2025.03 — 2025.07'),
            logo: { type: 'builtin', key: 'douyin', name: '抖音' },
            projects: [
              {
                id: 'douyin-content',
                title: text('校园效率内容账号从 0 到 1'),
                scope: text('选题 / 制作 / 复盘'),
                date: text('2025.03 — 2025.07'),
                background: boldLead(
                  '项目背景：',
                  '面向大学生分享信息整理与学习方法，独立完成账号定位、选题、制作、发布和复盘，验证不同内容表达的反馈。',
                ),
                bullets: [
                  {
                    id: 'douyin-content-b1',
                    content: [
                      { type: 'text', text: '内容搭建：', bold: true },
                      { type: 'text', text: '围绕资料整理、任务管理建立选题库，按固定脚本发布' },
                      { type: 'text', text: '24 条视频', bold: true },
                      { type: 'text', text: '；将评论中的高频提问转为后续选题。' },
                    ],
                  },
                  {
                    id: 'douyin-content-b2',
                    content: [
                      { type: 'text', text: '迭代方法：', bold: true },
                      {
                        type: 'text',
                        text: '按周记录播放、完播、收藏与新增关注，对照同主题视频的开头和封面表现，沉淀',
                      },
                      { type: 'text', text: '选题表、脚本模板和复盘记录', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  }
}

export function createDefaultWorkspaceData(now = new Date().toISOString()): WorkspaceStoreData {
  return workspaceStoreSchema.parse({
    schemaVersion: 1,
    activeSlot: null,
    draft: {
      document: createDefaultResumeDocument(),
      settings: createDefaultLayoutSettings(),
      updatedAt: now,
    },
    slots: [null, null, null],
  })
}
