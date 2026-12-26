export interface NavItem {
  label: string;
  href: string;
  group: 'primary' | 'utility';
  description?: string;
}

export const SITE_INFO = {
  name: '机场选2027',
  subtitle: 'AERO ATLAS 2027',
  domain: 'jichangxuan2027.click',
  siteUrl: 'https://jichangxuan2027.click/',
  telegramHandle: '@swbl1100',
  telegramUrl: 'https://t.me/swbl1100',
  description: '面向中文用户的机场选型与套餐比对年鉴，收录 20 家服务商档案、78 档归档参考资费、独立文章目录及全站问答中心。',
  disclosureSummary: '本站部分服务商链接带有推广参数，访客经链接注册可能带来佣金。推广合作不替代公开的计费规则说明，实际成交金额及条款以服务商结算页为准。',
  publishedDate: '2026-12-24',
  modifiedDate: '2026-12-24',
};

/**
 * Primary navigation — completely original naming, NO single-brand topic nav,
 * NO top stats strip. Article Directory & FAQ Center are two distinct, top-level
 * entries visible on BOTH desktop left rail and mobile drawer.
 */
export const NAV_ITEMS: NavItem[] = [
  { label: '选型首页', href: '/', group: 'primary' },
  { label: '综合排行', href: '/rankings/', group: 'primary' },
  { label: '套餐账单', href: '/plans/', group: 'primary' },
  { label: '文章目录', href: '/articles/', group: 'primary' },
  { label: '问答中心', href: '/faq/', group: 'primary' },
  { label: '选型工具', href: '/tools/', group: 'utility' },
  { label: '方法与披露', href: '/methodology/', group: 'utility' },
];

export const FOOTER_SECTIONS = [
  {
    key: 'about',
    title: '年鉴简介',
    wide: true,
    type: 'brand' as const,
  },
  {
    key: 'rankings',
    title: '排位与档案',
    wide: false,
    type: 'rankings' as const,
  },
  {
    key: 'pricing',
    title: '资费与周期',
    wide: false,
    links: [
      { label: '全部 78 档套餐账单', href: '/plans/' },
      { label: '月付弹性方案筛选', href: '/plans/?cycle=monthly' },
      { label: '年付月均折算对照', href: '/plans/?cycle=annual' },
      { label: '不限时买断流量包', href: '/plans/?cycle=onetime' },
      { label: '服务商综合名录', href: '/brands/' },
    ],
  },
  {
    key: 'tools',
    title: '决策工具集',
    wide: false,
    links: [
      { label: '预算与流量测算器', href: '/tools/' },
      { label: '双品牌横向比对', href: '/compare/' },
      { label: '全站关键词搜索', href: '/search/' },
    ],
  },
  {
    key: 'topics',
    title: '选购专题索引',
    wide: false,
    links: [
      { label: '客户端与系统选型', href: '/articles/?topic=clients' },
      { label: '线路协议与计费机制', href: '/articles/?topic=network' },
      { label: '流媒体与 AI 场景', href: '/articles/?topic=scenarios' },
      { label: '风险排查与故障处理', href: '/articles/?topic=troubleshoot' },
    ],
  },
  {
    key: 'library',
    title: '内容服务中心',
    wide: false,
    links: [
      { label: '正式文章总目录', href: '/articles/' },
      { label: '全站问答中心', href: '/faq/' },
      { label: '选型方法论', href: '/methodology/' },
      { label: '关于机场选2027', href: '/about/' },
    ],
  },
  {
    key: 'legal',
    title: '披露、政策与联系',
    wide: false,
    links: [
      { label: '商业推广披露', href: '/disclosure/' },
      { label: '隐私说明', href: '/privacy/' },
      { label: '免责声明', href: '/disclaimer/' },
    ],
  },
];
