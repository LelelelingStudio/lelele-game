/* ==========================================================================
 * lelele-game i18n 中文包（全局）
 * 键按命名空间前缀分组：brand. / common. / nav. / footer. / ui.（见 manifest.js）
 * 长文法律/规则文案不进字典（q6）；游戏名/简介等数据双语仍在 data JSON（q10）。
 * Phase A 仅种子公共框架词；逐页迁移时补充页面私有词。
 * ========================================================================== */
window.LELELE_I18N_ZH = {
  // brand 品牌专有词
  "brand.name": "了了了游",

  // common 通用大词
  "common.close": "关闭",
  "common.favorites": "收藏",
  "common.play": "游玩",
  "common.retry": "重试",
  "common.loading": "加载中…",
  "common.networkError": "加载失败，请检查网络后重试",

  // nav 顶部导航
  "nav.home": "返回首页",
  "nav.search": "搜索",
  "nav.submit": "投稿",
  "nav.dashboard": "开发者面板",
  "nav.about": "关于",
  "nav.docs": "文档",
  "nav.support": "支持我们",
  "nav.studio": "工作室",

  // 通用筛选范围
  "scope.all": "全部",
  "scope.game": "游戏",
  "scope.author": "作者",

  // home 首页
  "home.refreshHint": "网太卡？点这里刷新",
  "home.recommend": "推荐游戏",
  "home.random": "随机游玩",
  "home.settings": "设置",
  "home.typeAll": "全部",
  "home.typeLocal": "本站游戏",
  "home.typeExternal": "外网游戏",
  "home.typeTouch": "触屏可玩",
  "home.favList": "收藏",
  "home.lucky": "手气不错",
  "home.rankTitle": "游戏排名",
  "home.rankSubtitle": "近 30 天 · 月度热度榜",
  "home.rankMore": "查看更多",
  "home.announcements": "最新公告",
  "home.weekly": "本周新游与更新",
  "home.forYou": "猜你喜欢",
  "home.continue": "继续玩",
  "home.watchlist": "想玩清单",
  "home.manageGroups": "管理分组 →",
  "home.gems": "冷门宝藏",
  "home.gemsSub": "玩过的人少，但评价很高",
  "home.library": "游戏库",
  "home.libraryHint": "点击卡片即可开始游戏",
  "home.rankModalTitle": "前 25 名排行 · 近 30 天",
  "home.rankTabTotal": "总榜",
  "home.rankTabFav": "收藏榜",
  "home.rankTabPlay": "游玩榜",
  "home.myFavs": "我的收藏",
  "home.recommendTitle": "推荐一款游戏",

  // submit 投稿流程弹窗
  "submit.guide": "投稿须知",
  "submit.stepNext": "下一步：确认授权 →",
  "submit.authTitle": "授权确认",
  "submit.authAgree": "同意授权，开始填写表单 →",

  // forum 全站论坛
  "forum.title": "全站论坛",

  // detail 游戏详情页
  "detail.loading": "正在加载游戏详情",
  "detail.share": "分享",
  "detail.play": "开始游戏",
  "detail.desc": "游戏简介",
  "detail.screenshots": "游戏截图",
  "detail.similar": "更多类似游戏",
  "detail.updateLog": "更新日志",
  "detail.forumTitle": "游戏讨论区",
  "detail.copyLink": "复制链接",
  "detail.copy": "复制",
  "detail.email": "邮箱",
  "detail.more": "更多分享",

  // legal 协议入口
  "legal.eula": "用户协议",
  "legal.privacy": "隐私政策",
  "legal.terms": "服务条款",

  // share 分享弹窗补充
  "share.title": "分享游戏",
  "share.linkLabel": "游戏链接",

  // play 播放器页
  "play.newTab": "新标签",
  "play.reload": "重载",
  "play.details": "查看详情",
  "play.vcTitle": "虚拟按键",
  "play.dpad": "方向键",
  "play.joystick": "摇杆",
  "play.vcSettings": "按键设置",
  "play.size": "大小",
  "play.sizeSm": "小",
  "play.sizeMd": "中",
  "play.sizeLg": "大",
  "play.order": "排序",
  "play.reorder": "调整顺序",
  "play.backToGame": "回到游戏",
  "play.rules": "游戏守则",
  "play.userAgreement": "用户协议",
  "play.copyright": "版权投诉",
  "play.studio": "了了了岭工作室",
  "play.boardTitle": "全服高分榜",
  "play.boardToggle": "高分榜",
  "play.mobileTitle": "移动端体验提示",
  "play.mobileOk": "知道了，继续游玩",

  // footer 页脚
  "footer.copyright": "© 2026 了了了岭工作室 · 了了了游",

  // share 分享卡页
  "share.detail": "进入游戏详情",
  "share.challenge": "我也来挑战",
  "share.qrCaption": "扫码在手机上打开这款游戏",
  "share.boardTitle": "该游戏全服榜",
  "share.invalidTitle": "这个分享链接不完整",
  "share.qrToggle": "显示二维码",

  // fav 收藏榜页
  "fav.title": "游戏收藏榜",
  "fav.timeRange": "时间范围",
  "fav.limit": "显示数量",
  "fav.top": "最受欢迎",
  "fav.bottom": "冷门收藏",
  "fav.rank": "排名",
  "fav.name": "游戏名称",
  "fav.count": "净收藏数",
  "fav.share": "占比",
  "fav.linkPlays": "查看游玩榜",

  // stats 开发者数据大屏页
  "stats.title": "开发者数据大屏",
  "stats.docs": "开发者文档",
  "stats.favLink": "收藏榜",
  "stats.query": "查询",
  "stats.totalPlays": "总游玩",
  "stats.totalFavs": "净收藏",
  "stats.rankPoints": "排行点",
  "stats.rankFormula": "收藏 ×5 + 游玩",
  "stats.trend": "每日趋势",
  "stats.howTo": "如何在自己的项目里接入",

  // about 关于我们页
  "about.tagline": "发现独立游戏的魅力",
  "about.aboutTitle": "关于「了了了游」",
  "about.videoTitle": "宣传视频",
  "about.devTitle": "致独立开发者",
  "about.applyBtn": "申请官方认证",
  "about.studioTitle": "关于「了了了岭工作室」",
  "about.changelogTitle": "更新日志",

  // tag 标签专题页
  "tag.back": "返回游戏库",
  "tag.emptyTitle": "这里还没有游戏",
  "tag.emptyDesc": "这个标签暂时没有收录游戏，换个标签试试？",

  // submit 投稿跳转桩页
  "submit.redirecting": "正在前往投稿编辑器…",
  "submit.redirectHint": "如果页面没有自动跳转，请点击下面的按钮。",
  "submit.openEditor": "✏️ 打开投稿编辑器",

  // mc 我的收藏页
  "mc.title": "🔖 我的收藏",
  "mc.newGroup": "+ 新建分组",
  "mc.recent": "⏱️ 最近打开",
  "mc.clear": "清除",
  "mc.badges": "🏅 成就徽章",

  // lgstore 离线游戏页
  "lg.title": "📦 我的离线游戏",
  "lg.import": "导入 .lgstore",
  "lg.backup": "⬇ 备份全部",
  "lg.restore": "⬆ 恢复备份",

  // al 认证等级说明页
  "al.requirements": "晋升要求",
  "al.benefits": "你将获得",
  "al.apply": "🏅 申请此等级认证",
  "al.allLevels": "查看全部等级：",
  "al.certRules": "认证规则",
  "al.applyCert": "申请认证",

  // au 作者主页
  "au.avatarFail": "头像加载失败",
  "au.unregistered": "该作者还未在这里填写自己的资料。",
  "au.contrib": "作者贡献榜",
  "au.games": "🎮 TA 的游戏",
  "au.notFound": "找不到该作者的信息或作品。",

  // gk 游玩榜
  "gk.title": "🎮 游戏游玩榜",
  "gk.top": "🔥 热门排行",
  "gk.bottom": "🧊 冷门排行",
  "gk.plays": "访问次数",
  "gk.error": "加载失败，请确保后端接口已部署并允许跨域",
  "gk.linkFav": "查看收藏榜",
  "gk.templates": "协议模板中心",

  // ap 认证申请页
  "ap.title": "了了了游 · 开发者官方认证申请",
  "ap.allDocs": "所有页面文档",

  // pf 个人中心
  "pf.statsTitle": "📊 我的游玩数据",
  "pf.played": "玩过款数",
  "pf.watch": "想玩",
  "pf.week": "本周游玩",
  "pf.statsNote": "仅统计此浏览器本地记录，不上传服务器",
  "pf.devPanel": "💻 进入开发者后台",
  "pf.logout": "退出登录",
  "pf.recent": "最近打开",
  "pf.clear": "清除",
  "pf.favTitle": "我的收藏",
  "pf.favEmpty": "还没有收藏任何游戏，去首页逛逛吧～",
  "pf.resetTitle": "🔑 重置密码",
  "pf.resetHint": "请输入新密码（至少 6 位）。",
  "pf.newPwd": "新密码",
  "pf.confirmPwd": "确认新密码",
  "pf.saveReset": "确认修改",

  // dv 开发者入驻
  "dv.title": "开发者入驻",
  "dv.steps": "三步搞定",
  "dv.step1Title": "注册开发者账号",
  "dv.signUp": "去注册 →",
  "dv.step2Title": "提交游戏",
  "dv.openSubmit": "打开投稿 →",
  "dv.editor": "用编辑器",
  "dv.step3Title": "等审核结果",
  "dv.requirements": "投稿要求",
  "dv.materialsTitle": "素材与协议：最常被退回的几处",
  "dv.badgeTitle": "认证与徽章",
  "dv.levelDetails": "看等级说明",
  "dv.applyCert": "申请认证",
  "dv.devDocs": "开发者文档",
  "dv.sdkDocs": "SDK 文档",
  "dv.recommend": "推荐游戏"
};
