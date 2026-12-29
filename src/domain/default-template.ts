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
      name: text('陈屿'),
      target: text('求职意向：后端研发 / 分布式存储 / 云原生架构'),
      contacts: [
        {
          id: 'contact-1',
          content: [
            { type: 'text', text: '联系方式', bold: true },
            { type: 'text', text: '：上海 ｜ 139****6842 ｜ chen.yu@example.com' },
          ],
        },
        {
          id: 'contact-2',
          content: [
            { type: 'text', text: 'GitHub', bold: true },
            { type: 'text', text: '：' },
            {
              type: 'link',
              href: 'https://github.com/chenyu-dev',
              children: [{ type: 'text', text: 'https://github.com/chenyu-dev' }],
            },
            { type: 'text', text: ' ｜ ' },
            { type: 'text', text: '技术博客', bold: true },
            { type: 'text', text: '：' },
            {
              type: 'link',
              href: 'https://chenyu.dev',
              children: [{ type: 'text', text: 'https://chenyu.dev' }],
            },
          ],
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
            school: text('江城大学'),
            badge: text('985 / 双一流'),
            major: text('计算机科学与技术 ｜ 硕士'),
            date: text('2020.09 — 2023.06'),
            detail: text(
              'GPA：3.8 / 4.0（专业前 10%）；主修分布式系统、操作系统内核、数据库实现；ICPC 区域赛银牌、研究生国家奖学金。',
            ),
          },
        ],
      },
      skills: {
        title: text('专业技能'),
        items: [
          {
            id: 'skill-1',
            content: [
              { type: 'text', text: '语言与基础：', bold: true },
              { type: 'text', text: '熟悉 ' },
              { type: 'text', text: 'Go / Rust / C++', bold: true },
              {
                type: 'text',
                text: '，深入理解并发调度、内存模型、Linux 网络编程（epoll / io_uring）与性能火焰图调优。',
              },
            ],
          },
          {
            id: 'skill-2',
            content: [
              { type: 'text', text: '存储与中间件：', bold: true },
              { type: 'text', text: '熟悉 ' },
              { type: 'text', text: 'MySQL / PostgreSQL / TiKV / Redis / Kafka', bold: true },
              {
                type: 'text',
                text: ' 底层原理，具备 LSM-Tree 与 Raft 工程实践经验。',
              },
            ],
          },
          {
            id: 'skill-3',
            content: [
              { type: 'text', text: '云原生与可观测性：', bold: true },
              { type: 'text', text: '熟悉 ' },
              { type: 'text', text: 'Kubernetes / Docker / Envoy / eBPF', bold: true },
              {
                type: 'text',
                text: '，具备集群调度、微服务治理与 OpenTelemetry 落地经验。',
              },
            ],
          },
          {
            id: 'skill-4',
            content: [
              { type: 'text', text: '工程与架构能力：', bold: true },
              {
                type: 'text',
                text: '扎实的数据结构与分布式系统基础，擅长高并发容量规划、混沌工程压测与线上根因定位。',
              },
            ],
          },
        ],
      },
      internships: {
        title: text('工作经历'),
        items: [
          {
            id: 'work-meituan',
            company: text('美团'),
            role: text('基础研发平台 · 高级后端研发工程师'),
            date: text('2024.03 — 2026.10'),
            logo: { type: 'builtin', key: 'meituan', name: '美团' },
            projects: [
              {
                id: 'meituan-log-engine',
                title: text('高吞吐实时日志与指标检索引擎'),
                scope: text('存储与查询架构'),
                date: text('2025.02 — 2026.10'),
                background: [
                  { type: 'text', text: '项目背景：', bold: true },
                  { type: 'text', text: '承载全站微服务日志与时序指标写入，日均写入量超 ' },
                  { type: 'text', text: '120 TB', bold: true },
                  {
                    type: 'text',
                    text: '；负责自研列式存储引擎与分布式查询链路重构，解决大促峰值写入抖动与长尾聚合超时问题。',
                  },
                ],
                bullets: [
                  {
                    id: 'meituan-log-engine-b1',
                    content: [
                      { type: 'text', text: '存储引擎重构：', bold: true },
                      { type: 'text', text: '基于 ' },
                      { type: 'text', text: 'Go + mmap', bold: true },
                      {
                        type: 'text',
                        text: ' 重写索引段合并策略，引入自适应布隆过滤器与 Zstd 列压缩，单节点写入吞吐提升 ',
                      },
                      { type: 'text', text: '2.4 倍', bold: true },
                      { type: 'text', text: '，冷热分层后存储成本降低 ' },
                      { type: 'text', text: '38%', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                  {
                    id: 'meituan-log-engine-b2',
                    content: [
                      { type: 'text', text: '分布式查询优化：', bold: true },
                      {
                        type: 'text',
                        text: '设计下推过滤与流式聚合算子，结合基于代价的动态分片路由，P99 复杂聚合查询延迟由 ',
                      },
                      { type: 'text', text: '3.2s 降至 420ms', bold: true },
                      { type: 'text', text: '，高峰期集群零 OOM。' },
                    ],
                  },
                  {
                    id: 'meituan-log-engine-b3',
                    content: [
                      { type: 'text', text: '稳定性治理：', bold: true },
                      {
                        type: 'text',
                        text: '建设多租户限流隔离与慢查询熔断机制，补齐端到端混沌演练体系，核心集群年度可用性达 ',
                      },
                      { type: 'text', text: '99.995%', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                ],
              },
              {
                id: 'meituan-config-center',
                title: text('多机房配置中心与灰度发布平台'),
                scope: text('核心开发'),
                date: text('2024.03 — 2025.01'),
                background: [
                  { type: 'text', text: '项目背景：', bold: true },
                  { type: 'text', text: '支撑 ' },
                  { type: 'text', text: '4000+', bold: true },
                  {
                    type: 'text',
                    text: ' 在线服务的动态配置推送与按比例灰度放量，解决跨机房弱网同步延迟与误变更难快速止损的痛点。',
                  },
                ],
                bullets: [
                  {
                    id: 'meituan-config-center-b1',
                    content: [
                      { type: 'text', text: '增量长连接推送：', bold: true },
                      { type: 'text', text: '基于 ' },
                      { type: 'text', text: 'gRPC Stream', bold: true },
                      {
                        type: 'text',
                        text: ' 与版本号差量同步替代轮询拉取，全量配置下发耗时由 ',
                      },
                      { type: 'text', text: '15s 缩短至 800ms', bold: true },
                      { type: 'text', text: '，服务端 CPU 负载下降 ' },
                      { type: 'text', text: '52%', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                  {
                    id: 'meituan-config-center-b2',
                    content: [
                      { type: 'text', text: '变更安全防线：', bold: true },
                      {
                        type: 'text',
                        text: '落地配置 Schema 校验、多级审批与一键秒级回滚，配合异常指标自动止损，线上配置类故障同比减少 ',
                      },
                      { type: 'text', text: '70%', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'work-huawei',
            company: text('华为'),
            role: text('云原生计算部 · 后端开发工程师'),
            date: text('2023.07 — 2024.02'),
            logo: { type: 'builtin', key: 'huawei', name: '华为' },
            projects: [
              {
                id: 'huawei-k8s-scheduler',
                title: text('大规模 Kubernetes 弹性调度器优化'),
                scope: text('后端开发'),
                date: text('2023.07 — 2024.02'),
                background: [
                  { type: 'text', text: '项目背景：', bold: true },
                  {
                    type: 'text',
                    text: '面向公有云容器集群的在线 / 离线混部场景，优化万级节点规模下的 Pod 调度吞吐与集群资源装箱率。',
                  },
                ],
                bullets: [
                  {
                    id: 'huawei-k8s-scheduler-b1',
                    content: [
                      { type: 'text', text: '调度管线提速：', bold: true },
                      {
                        type: 'text',
                        text: '重构调度器 Filter / Score 阶段并发模型并引入节点拓扑缓存，单集群调度吞吐由 ',
                      },
                      { type: 'text', text: '120 Pod/s 提升至 460 Pod/s', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                  {
                    id: 'huawei-k8s-scheduler-b2',
                    content: [
                      { type: 'text', text: '混部资源隔离：', bold: true },
                      { type: 'text', text: '结合 ' },
                      { type: 'text', text: 'eBPF', bold: true },
                      {
                        type: 'text',
                        text: ' 采集内核态 CPU 争抢与内存压力指标，动态压制低优先级离线作业，集群整体 CPU 利用率提升 ',
                      },
                      { type: 'text', text: '18%', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                  {
                    id: 'huawei-k8s-scheduler-b3',
                    content: [
                      { type: 'text', text: '仿真压测平台：', bold: true },
                      {
                        type: 'text',
                        text: '搭建万节点虚拟集群回放工具，将调度策略回归验证周期由 ',
                      },
                      { type: 'text', text: '2 天缩短至 30 分钟', bold: true },
                      { type: 'text', text: '，提前拦截 12 类死锁与饥饿缺陷。' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      personal: {
        title: text('个人作品'),
        items: [
          {
            id: 'personal-literaftkv',
            title: text('LiteRaftKV — 嵌入式分布式键值存储'),
            role: [
              { type: 'text', text: 'GitHub：', bold: true },
              {
                type: 'link',
                href: 'https://github.com/chenyu-dev/literaft-kv',
                children: [
                  {
                    type: 'text',
                    text: 'https://github.com/chenyu-dev/literaft-kv',
                    bold: true,
                  },
                ],
              },
            ],
            date: text('2025.08 — 2026.06'),
            logo: { type: 'builtin', key: 'github', name: 'GitHub' },
            projects: [
              {
                id: 'literaftkv-core',
                title: text('项目详情'),
                scope: text('独立作者 / 开源维护'),
                date: text('2025.08 — 2026.06'),
                background: [
                  { type: 'text', text: '项目背景：', bold: true },
                  {
                    type: 'text',
                    text: '面向边缘节点与分布式系统实践的嵌入式 KV 存储，单二进制零依赖，支持强一致读写、成员变更与快照压缩。',
                  },
                  { type: 'break' },
                  { type: 'text', text: '技术栈：', bold: true },
                  {
                    type: 'text',
                    text: 'Rust / Tokio / Raft / LSM-Tree / gRPC / OpenTelemetry',
                    bold: true,
                  },
                ],
                bullets: [
                  {
                    id: 'literaftkv-core-b1',
                    content: [
                      { type: 'text', text: '共识与容错：', bold: true },
                      { type: 'text', text: '实现 ' },
                      { type: 'text', text: 'Raft', bold: true },
                      {
                        type: 'text',
                        text: ' 领导人选举、日志复制、Pre-Vote 防分区抖动与联合共识变更，通过故障注入模糊测试验证线性一致性。',
                      },
                    ],
                  },
                  {
                    id: 'literaftkv-core-b2',
                    content: [
                      { type: 'text', text: '存储与性能：', bold: true },
                      {
                        type: 'text',
                        text: '实现基于 WAL + MemTable + 分层 SSTable 的 ',
                      },
                      { type: 'text', text: 'LSM-Tree', bold: true },
                      {
                        type: 'text',
                        text: ' 引擎，支持批量 Group Commit 与异步 Compaction，单机 NVMe 写入吞吐达 ',
                      },
                      { type: 'text', text: '18 万 ops/s', bold: true },
                      { type: 'text', text: '。' },
                    ],
                  },
                  {
                    id: 'literaftkv-core-b3',
                    content: [
                      { type: 'text', text: '可观测与工具链：', bold: true },
                      {
                        type: 'text',
                        text: '内置 Prometheus 指标、状态机可视化 CLI 与网络分区测试套件，项目开源已获 ',
                      },
                      { type: 'text', text: '1.2k+ Stars', bold: true },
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
    draft: {
      document: createDefaultResumeDocument(),
      settings: createDefaultLayoutSettings(),
      updatedAt: now,
    },
  })
}
