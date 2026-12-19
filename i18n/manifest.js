/* ==========================================================================
 * lelele-game i18n 注册表（manifest）
 *
 * 口径见 obsidian 设计文档 2026-12-19-roadmap-survey.md §6.11（问卷回收定稿）：
 *  - 现只填 zh/en，结构预留第三语言（q3 manifest 注册表驱动）；
 *  - 回退链：当前语言 → en → zh（q8）；
 *  - 命名空间分层（q1）：
 *      brand  工作室/品牌专有词
 *      common 通用大词（按钮、提示、状态）
 *      nav    顶部导航
 *      footer 页脚
 *      ui     面板/弹窗/表单等分类界面词
 *  - 包为 JS 全局（q2），不走本地 fetch；由各迁移页按 <script> 顺序引入。
 * ========================================================================== */
window.LELELE_I18N_MANIFEST = {
  langs: ['zh', 'en'],
  // 缺译回退顺序：先英语，再中文（q8：其他语言回退英语，英语也缺再落中文）
  fallback: ['en', 'zh'],
  namespaces: ['brand', 'common', 'nav', 'footer', 'ui', 'share', 'fav', 'stats', 'about'],
  packs: {
    zh: ['/i18n/zh.js'],
    en: ['/i18n/en.js']
  }
};
