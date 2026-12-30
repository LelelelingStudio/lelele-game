/* ==========================================================================
 * lelele-game Service Worker
 *
 * ★ v2.85 —— 去掉 Banner/彩蛋图的 loading=lazy：隐藏元素上懒加载可能不触发下载，图一直卡在占位态；改为正常加载、仅保留 fetchPriority=low 低优先级。改了 common.js，预缓存清单内，故升 CACHE_NAME。
 * ★ v2.84 —— 修正 Banner 容器布局：容器原 flex 横排，占位框与 Banner 图各占一半宽；改为纵向堆叠，占位与图各占整宽。改了 common.css，预缓存清单内，故升 CACHE_NAME。
 * ★ v2.83 —— 修复 Banner 懒加载死锁：初版给 Banner 图设 display:none，浏览器对隐藏图不发起请求、onload 永不触发，导致一直卡在占位态；改为 visibility:hidden（保留布局且仍下载），加载成功后再显示。改了 common.js，预缓存清单内，故升 CACHE_NAME。
 * ★ v2.82 —— 冬季主题修复与氛围加重：① 修复活动 Banner 挂载选择器失配（控制条改版后 .controls → .controls-inline，兼容新旧类名），Banner 恢复挂到首页控制条下方；② Banner/彩蛋图懒加载 + fetchpriority=low，不阻塞首屏；③ 图加载失败/缓慢时不显示裂图，占位显示双语提示「您的地区有点偏远，冬日气氛正在赶来的路上」，onload 后替换；④ 减轻背景白遮罩让冰蓝雪花底更显，飘雪 24/48 片、尺寸加大，雪人/圣诞树窄屏缩小保留。改了 common.js / common.css，均在预缓存清单，故升 CACHE_NAME。
 * ★ v2.81 —— 投稿判重哈希 + lgpkg 入口提示：新增 tools/code_hash.py（仅算源码 .html/.js/.css，SHA-256 前 16 位判重指纹，外链留空）；game/data 条目与台账加 code_hash 字段，check_data 加格式告警；首页投稿须知弹窗中英去掉旧「前端包打包上传」口径，加醒目横幅强调仅 .lgpkg、不收 .zip/.rar/.7z 改名包。首页在预缓存清单，故升 CACHE_NAME。
 * ★ v2.80 —— 新游戏 id 55《魔法捕宠记 · 捕宠球大作战 / Magic Pet Catch · Ball Battle》（作者 limoonhaha，内部人员代发）：工作室通过 LelelePages 托管部署，已接入平台 SDK（成绩上报），3 天发布公测、全年龄休闲。改了 main_game_data.json / game/data/55.json / zh|en/g/55.html / sitemap，升 CACHE_NAME 清旧快照缓存。
 * ★ v2.79 —— 新手投稿体验检测热修：sdk-lab 页头加「返回投稿引导」入口（本页在预缓存清单，故升版）；dev/update.html 去掉「.zip 仍可交」的旧提示、改为 .lgpkg 引导并标注 12-29 生效与缓冲期，修正更新弹窗英文判断（window.lelele_lang → data-lang）；dev-guide.html 移除「上线前替换截图」占位文案，向导末步由重置改为滚动到对应投稿步骤。dev/ 与 dev-guide 不预缓存。
 * ★ v2.78 —— 投稿链路收口为编辑器导出 .lgpkg：新增投稿流程引导页 dev-guide.html 与作者 AI prompt（submission-agent-prompt.txt，运行时按需取，不预缓存）；dashboard / developer_docs / game_rules 投稿口径与入口更新；开发者编辑器 core.js 加 SDK Lab 自测入口（dev/ 不预缓存）；新增玩家公告与开发者定向告示。升 CACHE_NAME 刷新预缓存的 dashboard / developer_docs / game_rules。
 * ★ v2.77 —— 走廊余影 id54 更新包 v1.1.0：玩法翻新为三车道跑酷（换道/跳/滑铲躲黑雾），目录版本号、描述、摘要、标签按新玩法订正，分级维持 12+ 冒险；重建中英快照与 sitemap，升 CACHE_NAME 清旧快照缓存。改了 main_game_data.json / game/data/54.json / zh|en/g/54.html / sitemap / sw.js。
 * ★ v2.76 —— 新游戏 id 54《走廊余影 / Hallway Echoes》（作者 limoonhaha，内部人员代发）：工作室通过 LelelePages 托管部署，已接入平台 SDK（成绩上报/分享），3 天发布公测。改了 main_game_data.json / game/data/54.json / changelog.json / zh|en/g/54.html / sitemap，升 CACHE_NAME 清旧快照缓存。
 * ★ v2.75 —— 新增 SDK Lab 联调自检台 sdk-lab.html（线上链接 / 本地 HTML 载入，静态扫描 SDK 引用与调用，监听 postMessage 上报事件，生成检测报告）；sdk-docs 快速开始挂入口。加入预缓存清单。改了 sdk-lab.html / sdk-docs.html / sw.js。
 * ★ v2.74 —— 安全头仓库层兜底：全站静态页与派生快照/合集页补 Referrer-Policy（strict-origin-when-cross-origin）与 X-Content-Type-Options: nosniff 的 meta 兜底；完整 CSP / HSTS / X-Frame-Options 等真实响应头留待迁 Cloudflare 后在边缘配置。改了各根 *.html / build_game_pages.py / build_collections.py / 派生快照与合集页 / sw.js。
 * ★ v2.73 —— 首页 SEO/GEO：title/description/keywords 补「免下载/免登录/手机电脑即玩」关键词，og/twitter 描述数量更新为 50+；favicon 补 192/512 PNG 声明；页脚挂三个专题合集入口（中英独立文件）。改了 index.html / common.js / sw.js。
 * ★ v2.72 —— 秘法幸存者（id 51）v1.2.0 上架：目录版本号 v1.2.0、公测 trial 置 expired（前端不再显公测角标）、中英更新日志前置 v1.2.0 条目，重建 52 对中英快照页与 sitemap；升 CACHE_NAME 清旧快照缓存。改了 main_game_data.json / game/data/51.json / zh|en/g/*.html / sitemap.xml / sw.js。
 * ★ v2.71 —— 回退 v2.69/v2.70 的背景图方案：分享卡恢复原纯渐变设计（不铺游戏截图、移除 lsfp-adapter 引入与封面背景逻辑、撤销 51/52/53 的 coverFallback）。真正修复底部分数被裁：hero 补 min-height 下限（clamp 320px/64vw/420px）+ box-sizing，卡片矮也能完整放下分数/玩家名/品牌条。改了 share.html / main_game_data.json / sw.js。
 * ★ v2.70 —— 分享卡遮罩加深：v2.69 背景图上的大分数（1,064）压在游戏亮画面上被吃掉下半截，顶部→底部渐变压到 .55/.78/.85，保证分数与玩家名在浅背景上仍清晰；文字阴影同步加强。改了 share.html / sw.js。
 * ★ v2.69 —— 分享卡 share.html 补接 lsfp-adapter：原来该页未引适配层，封面/截图从不解码，大图只透出渐变加 emoji 小框（图被图标框挡住的观感）。现把封面/截图作为 hero 背景（暗色遮罩保文字可读），LSFP 解码失败回退静态旧图；id 51/52/53 补 coverFallback 兜底。改了 share.html / main_game_data.json / sw.js。
 * ★ v2.68 —— M19/M20：删除空作者 id=12（LelelelingStudio2），9 个第三方原作作者（Unept/Gabriele Cirulli/wwwtyro/Paper Minecraft 社区/Ellison Leão/zouariste/Team Snowman/牛さん/BMQB, Inc）登记为作者表 id 15–23 并同步主表与详情 JSON；清理 8 张零引用旧 PNG/截图入废纸篓。
 * ★ v2.67 —— i18n Phase B 批次 G：devs.html 开发者入驻（标题/三步标题/步骤按钮/区块标题/认证入口/页脚导航）短标签迁入字典；带 strong/code 的说明段落与注意点列表按 q6 保留双语内联。
 * ★ v2.66 —— i18n Phase B 批次 F：profile.html 个人中心（返回/加载态/游玩数据/统计标签/后台入口/退出/最近打开/清除/收藏空态/重置密码表单）短标签迁入字典；开发者徽章、JS 动态提示与占位符保留内联。
 * ★ v2.65 —— i18n Phase B 批次 E：apply-certification.html（返回首页/申请标题/规则与协议页脚/版权/全部文档）短标签迁入字典；含链接的申请说明段按 q6 保留双语内联。
 * ★ v2.64 —— i18n Phase B 批次 D：gamecheck.html 游玩榜（标题/时间范围/数量/热门/冷门/表头/收藏榜入口/页脚协议与模板）短标签迁入字典；下拉选项双语与 JS 动态计数/报错文案保留内联。
 * ★ v2.63 —— i18n Phase B 批次 C：authorlevel.html（晋升要求/权益/申请等级/等级链接与规则页脚）、author.html（返回/品牌/头像失败/未注册提示/贡献榜/TA 的游戏/未找到）短标签迁入字典；作者页 JS 动态计数与收藏数文案保留内联。
 * ★ v2.62 —— i18n Phase B 批次 B：mycollection.html（我的收藏/新建分组/最近打开/清除/成就徽章）、lgstore.html（离线游戏/导入/备份/恢复/关闭）短标签迁入字典；两页本地说明段落与 JS 动态文案保留内联。checkurl 倒计时按钮被 JS 直接读取内联节点，按规则保留原体系未迁。
 * ★ v2.61 —— i18n Phase B 批次 A：tag.html 标签专题页（返回游戏库/空态标题与提示/返回首页）、submit.html 投稿跳转桩页（跳转提示/打开编辑器）短标签迁入字典；投稿页含链接的富文本说明按 q6 保留双语内联。
 * ★ v2.60 —— M19 数据修复：商场大富翁3D（id=52）主表封面原空缺，复用已上线的详情截图作为封面，消除空封面告警。作者归属类告警（无游戏作者、第三方自由文本作者）待逐条确认，本轮未改动。
 * ★ v2.59 —— V6 控件显隐开关对齐：播放页虚拟按键显隐行改为「默认键 ∪ 当前生效键」，预设/启发式独有键也有开关；方向键归属方向键区，不在显隐体系内并排除出开关行。
 * ★ v2.58 —— C3 暗色奖牌台对比：暗色下银牌/铜牌排行榜卡片换深银/深铜底，名称与作者翻浅色、图标跟随卡片底；金牌台保留原金色渐变设计。解决暗色下银牌/铜牌次级浅字压浅底对比不足。
 * ★ v2.57 —— i18n Phase B · 播放页 play.html：接入 i18n 核心并在 applyLang 补派发 langChanged；新标签/重载/详情/虚拟按键/布局/大小/排序/回到游戏/协议入口/页脚链接/高分榜/移动端提示等短标签迁外置字典（play/legal/share/nav 命名空间）；收藏态与全屏态按钮由 JS 切换、语言反显按钮、操作提示句、移动端说明与 JS 动态文案保留旧内联双语。
 * ★ v2.56 —— i18n Phase B · 详情页 game.html：接入 i18n 核心，返回首页/品牌名/加载/分享/开始游戏/简介/截图/类似/更新日志/讨论区/复制链接/协议入口/分享弹窗标题与链接标签等短标签迁外置字典（detail/legal/share 命名空间）；试用横幅富文本、论坛提示句、Instagram 备注、JS 动态按钮与收藏态保留旧内联双语。
 * ★ v2.55 —— i18n Phase B · 首页：index.html 接入 i18n 核心，导航/类型/筛选/排行榜/推荐条/弹窗标题等可复用短标签迁到外置字典（home/nav/scope/submit/forum 命名空间）；长段落、论坛提示句、条款链接句、SEO 静态索引与 JS 动态文案保留旧内联双语。
 * ★ v2.54 —— QA 复盘触屏口径 T1-T7：① T1 详情 mobileReady 经同步脚本镜像到主表（对齐 beta 先例），check_data 加一致性告警；② T7/T2 触屏筛选空态给专属双语文案，搜索兜底推荐先过触屏；③ T3 作者搜索在触屏筛选下只留有触屏作品的作者；④ T4 清理永不匹配的 [data-theme="dark"] 死选择器，缺失的暗色对照补成 html.dark-mode；⑤ T5 随机游玩/猜你推荐/周更轮播跟随触屏筛选（继续玩/想玩清单为个人收藏，不跟随）；⑥ T6 语言切换后重渲染各推荐条与周更卡片文案。
 * ★ v2.53 —— M16b 补：类型导航按钮 hover 的浅白叠加迁到 --card-bg，避免暗色下 hover 闪白；排行榜奖牌渐变卡保留原有获奖台设计。
 * ★ v2.52 —— M16b 补：排行榜弹窗行 .rank-modal-row 的浅灰背景/边框迁到 --card-bg/--card-border，暗色自动翻转；前三名奖牌渐变卡与 rank-empty 保留既有设计。
 * ★ v2.51 —— QA 复盘 #66 虚拟控件：① 拖拽排序 drop 索引修正（from<to 时目标下标前移一位，避免 off-by-one）；② 跑酷/冒险类预设不再重复方向键（方向键已由方向面板/摇杆承载，辅助键只留 Space）；③ 按键显隐补全局 lelele_vc_keys 回退，与布局/大小一致；④ 按压/松开同步 aria-pressed；⑤ 布局切换按钮补中英双语。
 * ★ v2.50 —— M16b 补充：btn-fav-list 基底、分类按钮 hover、随机范围下拉三处无暗色覆盖的半透明白表面背景/边框迁到 --card-bg/--card-border，避免暗色下hover 闪白。
 * ★ v2.49 —— M16b 背景裸白变量化：common.css 中表面背景 #fff/#f1f5f9/#f8fafc 与浅灰边框迁到 --card-bg/--card-border/--modal-bg/--modal-border，暗色自动翻转；已有暗色覆盖的规则不重复改。品牌色、按钮/渐变、飘雪白、二维码白底与第三方投稿游戏原样保留。
 * ★ v2.48 —— F8 控件排序与自动识别：辅助按键进入「调整顺序」编辑态后可用两侧 ‹ › 或 HTML5 拖拽重排，顺序按游戏持久化；编辑态与按压态分离，不误触按键。无 SDK 声明且未自定义时，按分类/标题/标签关键词启发式给默认按键组合。跨域按键监听内省仍不做。
 * ★ v2.47 —— M16 暗色硬编码色低风险替换：common.css 中文字色 slate 裸值（#1e293b/#64748b/#475569/#334155）迁到 --text-main/--text-muted 变量，暗色自动翻转；变量定义自引用、暗色渐变、按钮/海报渐变、琥珀色按钮文字与飘雪白保留原样。背景裸白与各页内联色待逐屏双态核对。
 * ★ v2.46 —— F8 控件配置中心（安全增量）：虚拟按键面板加「按键设置」折叠区，支持按键大小小/中/大三档与辅助按键（WASD/空格/Shift/Enter）显隐，按本游戏保存、回退全局偏好；游戏 SDK 已指定按键时显隐项锁定。
 * ★ v2.45 —— F4 触屏可玩筛选：首页类型导航加「📱 触屏可玩」开关，列表/搜索/手气不错跟随筛选；卡片在 mobileReady 声明时挂蓝色触屏角标。数据口径仍以主表 mobileReady 为准，未真机实测不置 true。
 * ★ v2.44 —— 分享二维码体验：详情页分享弹窗修复居中（全局重置清掉了 dialog margin:auto）并接入离线二维码；分享卡片加「显示二维码」开关，切换带二维码的布局，支持 ?qr=0 隐藏。
 * ★ v2.43 —— i18n Phase B 关于我们页 about.html：新增 about 命名空间 7 个标题/按钮短词；长段落、产品矩阵、视频按钮与动态日志文案保留内联。
 * ★ v2.42 —— i18n Phase B 开发者数据大屏 stats.html：新增 stats 命名空间 10 词；卡片/趋势/接入短标签迁包，说明长文与代码块保留内联。
 * ★ v2.41 —— i18n Phase B 收藏榜 favgames.html：新增 fav 命名空间 10 词；switchLang 派发 langChanged 供核心重刷；选项内双语保留内联。
 * ★ v2.40 —— i18n Phase B 分享卡页 share.html：5 个 share.* 短词入包，导航/加载词复用公共包；免责声明与缺参长文保留内联。
 * ★ v2.39 —— 详情页「触屏可玩」角标：mobileReady 声明后在 game.html 标注；sdk-docs 补该字段说明。
 * ★ v2.38 —— i18n Phase B 参考页：404.html 接入 i18n 核心，搜索按钮短标签迁到 i18n 包（长文块保留内联）。
 * ★ v2.37 —— i18n 语言包外置 Phase A：新增 i18n/ 核心 + manifest + 中英公共包骨架（休眠，旧页面不受影响），
 *   预缓存四个 i18n 文件。逐页迁移为后续批次。
 * ★ v2.36 —— 公开文案脱敏：about 页去掉内部文件名/仓库路径/localStorage/CORS 等实现措辞，
 *   favgames 与 dashboard 失败提示改为不暴露后端/跨域/JSON 文件。改了 about.html / favgames.html / dashboard.html / sw.js。
 * ★ v2.35 —— 播放页宿主侧错误降级上报（M15）：捕获宿主 JS 错误/未处理 Promise/框架件加载失败，
 *   经现有匿名分析打点，不带跨域源码细节；跨域 iframe 内部错误浏览器天然脱敏属正常边界。
 * ★ v2.34 —— 分享卡片离线二维码（自研 qr.js，零依赖）；标签同义归一；法律协议变更缓冲期改为公布后满 5 天生效；
 *   虚拟按键布局按游戏分别保存。改了 share.html / qr.js / common.js / index.js / tag.html / play.html / 三个法律协议页 / sw.js。
 * ★ v2.33 —— 第二批小项 + SDK：分类图标补齐、文档版本对齐、SDK 调试开关、dashboard 无数据显示「—」、
 *   进游玩返回保留滚动位置、播放页静音偏好预留位、SDK 新增本地最高分/成就接口与文档。
 * ★ v2.32 —— 详情页标签去重：与分类重复的题材标签不再重复出 chip。改了 game.html / sw.js。
 * ★ v2.31 —— 路线图前端小项：空搜索结果给热门推荐兜底、404 页加搜索入口、详情页分类/题材标签
 *   可点跳标签聚合页、dashboard 复制失败给明确提示。改了 index.js / 404.html / game.html / dashboard.html / sw.js。
 * ★ v2.30 —— 下线 dashboard 的全站流量分布面板与上架状态时间线面板（含对应 JS/CSS）。
 *   改了 dashboard.html / sw.js。
 * ★ v2.29 —— dashboard 开发者面板：直达链接/复制/嵌入、卡片迷你统计、时间范围环比、
 *   配置自查、收藏转化、全站百分位。改了 dashboard.html / sw.js。
 * ★ v2.28 —— 修复 dashboard 游玩趋势看不见：埋点按 id 记录（play-game_<id>），
 *   排行/趋势改按 id + 中/英文名 + 旧名别名集合归一，改名/换语言不丢历史数据。
 *   改了 dashboard.html / sw.js，升 CACHE_NAME。
 * ★ v2.27 —— SDK 扩充 ready / toast / declareMobile / share / screenshot / on·off，
 *   宿主向游戏广播 pause/resume/fullscreenchange；修复 SDK 回话清理与回复目标。
 *   改了 play.html / lelele-sdk.js / sdk-docs.html / game/trexrunner/index.html，升 CACHE_NAME。
 * ★ v2.26 —— 触屏虚拟键盘/摇杆（play.html）、SDK setControls 接口（lelele-sdk.js）、
 *   预缓存双语离线页 /offline.html，导航离线兜底改读该页；加载器补浮动/流光动画。
 *   改了 play.html / lelele-sdk.js / loader.css / sw.js，新增 offline.html，升 CACHE_NAME。
 * ★ v2.25 —— 上门保洁（id 22）从不可直连的 surge.sh 迁入自有 LelelePages：
 *   新地址 https://upclean.pages.leleleling.site/ ，目录主表/详情/快照与特效跳过
 *   名单同步换域名。改了 main_game_data.json / game/data/22.json / special_common.json
 *   与 zh|en/g/22.html，升 CACHE_NAME 清旧缓存。
 * ★ v2.24 —— 新增 id 52《商场大富翁3D》（Kevin Liao）、id 53《逃离雪崩》（Wheat）：
 *   均由工作室通过 LelelePages 托管并代接平台 SDK（成绩上报/分享），3 天发布公测。
 *   改了 main_game_data.json / game/data/52.json / game/data/53.json 与快照页，升 CACHE_NAME。
 * ★ v2.23 —— 秘法幸存者（id 51）更新到 v1.1.0：新增「代打模式」（局内积分解锁的
 *   自动施法，可按钮/T 开关）。公测期内更新并入当前发布公测，不另挂更新角标、不顺延
 *   trial。改了 main_game_data.json / game/data/51.json 字节，升 CACHE_NAME 清旧缓存。
 * ★ v2.22 —— 秘法幸存者（id 51）接入发布公测 trial；修复首发被误标「更新测试中」：
 *   公测期内不挂更新公测角标/横幅，首发单条日志不算本体更新。改了 game.html / index.js /
 *   main_game_data.json / game/data/51.json 字节，升 CACHE_NAME 清旧缓存。
 * ★ v2.21 —— 方格生存（id 45）替换为作者投稿的 v1.1.0 游戏包，升 CACHE_NAME 让旧缓存失效。
 * ★ v2.20 —— 撤掉上一版多余的「复制 UUID」UI（开发者嫌麻烦）。账号标识改为纯后台
 *   自动嵌入：导出包的 manifest/README 自带 UUID、投稿表单链接自带 author_uuid，
 *   用户不需要看见也不需要复制；提示条只说清「投稿后自动开通」。
 * ★ v2.19 —— 未绑定账号自助取 UUID：编辑器提示条显示并一键复制账号 UUID，
 *   玩家个人中心资料卡也加「复制账号 UUID」，方便发给站方开开发者身份。
 * ★ v2.18 —— 编辑器解除「未绑定开发者 ID」的硬拦截：所有人都能进 dev/new.html
 *   编辑并导出投稿包，未绑定时顶部给提示、导出包内写 Account UUID 供审核对上账号；
 *   只有「编辑别人的游戏」仍然拒绝。
 * ★ v2.17 —— 播放页补键盘焦点桥：同源游戏跑在 iframe 里，点画面不保证焦点进 iframe，
 *   出现「鼠标能挖方块、键盘走不动人」。改成点画面主动 contentWindow.focus()，
 *   焦点还在外壳时把 keydown/keyup 原样转发进游戏 document。改了 play.html 字节，升 CACHE_NAME。
 *
 * ★ v2.14 —— 站内对外联系邮箱统一换成 team@game.leleleling.site：about / copyright /
 *   credits / terms / user_agreement / privacy / developer_docs / game_rules(5.3.1) /
 *   legal_generic.js 等页面里的 leleleling@2980.com 全部替换。改了这批 HTML 与 JS 字节，
 *   升 CACHE_NAME。
 *
 * ★ v2.13 —— 兜底页修数字被盖住：圆环内层白圈（::after）没有 z-index，把倒计时数字
 *   整个盖住了，线上截到的是个空圆环。补层级并改文案。改了 common.js / common.css /
 *   play.html 字节，升 CACHE_NAME。
 * ★ v2.12 —— 兜底页去剧透 + 加动画：倒计时改成圆环，骰子会晃、卡片有入场和呼吸光；
 *   文字不再写「即将前往《某某》」，只说随机去一款。改了 common.js / common.css /
 *   play.html 字节，升 CACHE_NAME。
 * ★ v2.11 —— 播放页兜底补齐：play.html 不引 common.js，拿不到 LeleleNotFound，
 *   所以在页内自带一份 nfRedirect（提示 + 7 秒倒计时 → 随机游戏的详情页）。
 *   改了 play.html 字节，升 CACHE_NAME。
 * ★ v2.10 —— 无效 id 兜底页收尾：兜底时把底部的游戏讨论区一并收起（游戏都不存在，
 *   留个讨论区没意义）。改了 game.html 字节，升 CACHE_NAME。
 * ★ v2.09 —— 无效 id 兜底（4.11.3）：game.html 在 id 不存在/已下架时不再停在一张
 *   静态错误文案，改成 common.js 新增的 LeleleNotFound：提示 + 7 秒倒计时 + 随机跳转。
 *   顺手补上 play.html 里一个悬空的 `.catch`（只有属性访问、没有处理函数），
 *   原来播放器加载失败时是整页空白、连报错都没有。改了 common.js / common.css /
 *   game.html / play.html 字节，升 CACHE_NAME。
 * ★ v2.07 —— 补 v2.06 的漏：详情页读 game/data/<id>.json，那份数据里根本没有 cover
 *   字段（封面只在主表），所以 bannerSrc 还是空。现在加载详情后从主表把 cover 补进对象。
 * ★ v2.06 —— 详情页横幅空缺时用封面兜底（bannerSrc = banner || cover），
 *   原来没有 banner 的游戏顶部只有一大块渐变色加一个 emoji。改了 game.html 字节，升 CACHE_NAME。
 * ★ v2.05 —— 修首页封面大面积不显示：lsfp-adapter 的封面水合并发上限只有 2、
 *   超时 2.5s，49 张卡一次性排队 → 除前几张外全部超时退回 emoji（实测 68 个 img
 *   里 49 个 hidden）。改为 IntersectionObserver 只水合视口附近 + 并发 4 + 超时 8s。
 *   改了 lsfp-adapter.js 字节，升 CACHE_NAME。
 * ★ v2.03 —— 封面补全 + 修 lsfp 死链：24 个空 cover 里补了 20 个（lsfp 格式，
 *   放在 gamepic.surge.sh），并修掉数据里 30 处写成「xxx.png.lsfp」的坏地址
 *   （gamepic 上的真实文件名没有 .png，导致 12/14/15/16/18/19/20/21/24/25/28/29
 *   这些游戏的截图和横幅全部 404）。另补 32、42 的短描述。
 *   还修了纸片我的世界（id 35）打不开：.gitignore 曾忽略 assets/project.json，
 *   线上 404 返回 HTML 让游戏 JSON 解析失败，现已纳入版本控制。
 *   改了 main_game_data.json、game/data/*.json、zh|en/g/*.html 字节，升 CACHE_NAME。
 * ★ v2.16 —— 规则文案与实现对齐：1.9 测试期、3.6 测试期时间线、SDK 的 trial.daysLeft
 *   说明原写「只认平台下发的 status / daysLeft，前端不得按本地日期推断」，但静态站没有后端
 *   去更新这些字段（v2.15 已改为按 trial.until / beta_until 自行过期）。现改成：展示层按
 *   声明的截止日自动判断，抽签与开放范围仍以平台记录的状态与比例为准。改了
 *   game_rules.html / developer_docs.html / sdk-docs.html，升 CACHE_NAME。
 * ★ v2.15 —— 试用期过期改由前端按 trial.until / beta_until 自己算（静态站没有后端
 *   会去更新 status，导致 Ant Games 五款到期 4~6 天仍挂「公测中」角标、分享图仍打码、
 *   仍进不了相似推荐）；雪花从整屏 canvas 每帧重绘改为 CSS 合成层动画，修掉低端机
 *   上整页持续微闪。改了 index.js / game.html / play.html / share.html / sharecard.js /
 *   beta.js / common.js / common.css / main_game_data.json，升 CACHE_NAME。
 * ★ v1.99 —— 首页卡片加悬浮 ▶：点它一步进 play.html，点卡片本身仍是预览弹窗。
 *   改了 index.js / common.css，升 CACHE_NAME。
 * ★ v1.98 —— 补 v1.97 的漏洞：tag-chip 只有 39px 宽，「#休闲」被挤成竖排两行。
 *   现在标签/按钮统一 white-space: nowrap，宽度由内容决定，靠横向滚动浏览。
 * ★ v1.97 —— 移动端工具栏紧凑化：窄屏下顶部工具栏原本折成 6 行（实测 434px 宽占 505px 高），
 *   .tag-nav 折 4 行占 144px，按钮宽度参差；现 ≤480px 改为横向单行滚动 + 字号下调，
 *   并让 .game-card 等高（消除单双行名字造成的一高一矮）。
 *   改了 common.css 字节，升 CACHE_NAME。
 * ★ v1.96 —— 接入 GEO（生成式引擎优化）：新增 /zh/g、/en/g 共 98 个静态快照页
 *   （由 tools/build_game_pages.py 从 game/data 生成，canonical 指回详情页，head 内 JS
 *   即跳详情页）；新增 llms.txt、llms-zh.txt、credits.html；robots.txt 显式放行 AI 爬虫；
 *   首页补 WebSite/Organization 结构化数据与静态游戏索引；详情页补静态 description；
 *   首页卡片加真实 <a href>。
 *   改了 index.html、index.js、game.html、common.css 字节，升 CACHE_NAME。
 * ★ v1.95 —— SEO 清理：sitemap.xml 瘦身重建（剔除 robots 已屏蔽页、无 id 空壳模板、旧版规则、
 *   generic 模板、游戏容器页；补 hreflang），站内 sitemap.html 加 noindex 并去掉写死的 URL 总数。
 *   改了 sitemap.xml、sitemap.html 字节，升 CACHE_NAME。
 * ★ v1.94 —— 分享图面板补回「复制图片」：中文分组（cn）原先只排了 保存/系统分享/复制链接/微博/QQ空间，
 *   复制图片按钮一并消失了。现在 cn 组固定带「📋 复制图片」，主区变 6 格并新增 data-n 列数适配。
 *   改了 sharecard.js 字节，升 CACHE_NAME。
 * ★ v1.93 —— 投稿编辑器加 LelelePages 推广：顶部提示条 + 「存储形态」下的外链说明，
 *   讲清用 Pages 部署仍是「外链」收录、存档自管；《游戏守则》1.12 同步补一条中英条款。
 *   改了 dev/core.js、dev/studio.css、game_rules.html 字节，升 CACHE_NAME。
 * ★ v1.92 —— 视频灯箱改用 YouTube 官方嵌入地址（www.youtube.com/embed/<id>），
 *   不再走 youtube-nocookie；iframe 补 title，尺寸锁 16:9，allow 补全。
 *   改前详情页点视频播不出来。改了 game.html 字节，升 CACHE_NAME。
 * ★ v1.79 —— 更新游戏改走「选择台」：dashboard 侧栏「游戏编辑器」更名「更新游戏」；
 *   /dev/update.html 点卡片先弹选择台（可视化编辑 / 直接投稿），直接投稿的 Tally 链接
 *   带上 mode / game_id / author_id / author_name / version；编辑器必填项收窄（英文名、
 *   英文简介、截图改为可留空，详情页回退中文或封面）。改了 dashboard.html 字节，升 CACHE_NAME。
 * ★ v1.78 —— common.css 补 .trial-banner[hidden]{display:none}：作者样式里的 display:flex
 *   盖掉了 [hidden] 的默认隐藏，结果所有游戏详情页都挂着「🧪 这款游戏处于试用阶段」横幅，
 *   连非试用游戏也挂。改了 common.css 字节，升 CACHE_NAME。
 * ★ v1.77 —— 详情页「3 天内刚更新，正在更新测试中」只给本站游戏：外部收录游戏（type=external）
 *   不是我们发布的版本，那条提示会误导，和下面的试用横幅也重复堆叠。改了 game.html 字节，升 CACHE_NAME。
 * ★ v1.76 —— 播放页外链体验：去掉压住画面的橙色「可能无法正常显示」横幅，改为地址栏
 *   右侧常驻「↗ 新标签」入口；作者名查不到时不再把内部数字 id（如「作者：11」）显示给
 *   玩家，改用 game/data 详情里的 authorName 兜底，仍无则显示「—」。改了 play.html 字节，升 CACHE_NAME。
 * ★ v1.75 —— 修开发者编辑器登录回跳：login.html 支持 ?next=（仅站内相对路径，
 *   挡开放重定向），此前 new/update 两页「去登录」点完会落到 dashboard；
 *   dev/update.html 区分「未登录」与「已登录但无作者身份」，列表卡片改用 upd
 *   而不是主表里不存在的 version；改了 login.html 字节，升 CACHE_NAME。
 * ★ v1.74 —— 收录 Ant Games 四款外部游戏（46–49）：新增 /game/antgames/ 封面、
 *   首页「猜你喜欢」固定位（FORYOU_PINNED，一周后自动失效）、详情页原开发方回链
 *   （origin_url）与 trial.until 到期自动收起横幅；改了 index.js / game.html 字节，升 CACHE_NAME。
 * ★ v1.73 —— 投稿路径收口：新增 /devs.html（开发者入驻页：注册→投稿→认证三步）与
 *   /submit.html（历史邮件里的「重新提交」按钮兜底跳转 /dev/new.html）；
 *   index.html 投稿须知补编辑器入口、login.html 支持 ?mode=register 直达注册、
 *   index.js 补 ?submitted=1 成功提示、game.html 支持 containsAds 徽标、
 *   dev/core.js 导出后直连投稿表单；改了上述 html/js 字节，升 CACHE_NAME。
 * ★ v1.72 —— 开发者编辑器收口：/dev/lgpkg.html 加登录 + 作者 ID 1 权限门（仅工作室自用），
 *   /dev/lsfp.html 改为跳转工作室独立站点 lsfp.leleleling.site；sw 补上 /dev/ network-first 分支。
 *
 * ★ v1.71 —— 开发者编辑器（/dev/）：新建、更新两页编辑器。
 *   /dev/ 全部走 network-first（编辑器改完刷新必须立刻看到新版本，不能被旧缓存顶住）；
 *   改了 dashboard.html 字节、新增 /dev/ 路径，升 CACHE_NAME。
 *
 * ★ v1.59 —— 守则 5.3.0 公测抽签条款（中英 1.10）+ 开发者/SDK 文档补 beta.percent；
 *   5.2.0 守则原样归档为 game_rules5-2-0.html；改了预缓存内
 *   game_rules/rules-history/developer_docs/sdk-docs 字节，升 CACHE_NAME。
 *   （v1.58 已由豆包用于公测抽签+分享体系上线，此处接续升版避免打架。）
 *
 * ★ v1.61 —— 分享面板补回 X/Twitter；弹窗遮罩统一弱高斯模糊（blur 6px 约定）。
 * ★ v1.62 —— 分享链接统一 /share.html?id=，删除 s/<id>.html 与 og/<id>.jpg 静态产物及 CI；share.html 支持无分数「纯游戏卡」。
 * ★ v1.66 —— 修灵动岛搜索：回车不再整页跳转（首页内直接筛选），并让 index 支持 ?q= 回填；
 *   改了 index.js / common.js 字节，升 CACHE_NAME。
 * ★ v1.65 —— 修复 beta.js 缺失 percentOf 定义导致 window.LgBeta 未挂载、详情页卡「加载中」并只剩论坛区（看起来像自动跳到论坛）的致命错误；
 *   改了 beta.js 字节，升 CACHE_NAME。
 * ★ v1.64 —— 详情页彻底取消「阅读位置记忆」自动恢复（不带 to=forum 也跳论坛的根因）；
 * ★ v1.60 —— 灵动岛渐进 morph（越滚越透明/越糊/越小，回顶无条件复位）+ 修复详情页无 to=forum 却自动跳到论坛；
 *   改了 common.js/common.css/game.html 字节，升 CACHE_NAME。
 * ★ v1.58 —— 公测抽签（beta.js）+ 分享体系重做（sharecard.js 文案/角标/5+更多渠道、share.html 大图版、
 *   s/<id>.html + og/<id>.jpg 静态预览）；新增 /beta.js 进预缓存，改了 game.html/play.html/common.css/
 *   share.html/sharecard.js 字节，升 CACHE_NAME。
 * ★ v1.57 —— 浮动灵动岛（固定定位，不再顶动内容）+ 排行榜 30 天标注与刷新按钮 + 主表瘦身 21KB→13KB；
 *   改了 common.css / common.js / index.js / index.html 字节，升 CACHE_NAME。
 * ★ v1.56 —— 数据文件更名 main_game_data.json（旧名 lelegame_data.json 暂留兼容副本，待 SW 全面接管后删除）；
 * ★ v1.55 —— 试用期收尾：规则 1.9 补 expired 出处与 daysLeft 口径；changelog 4.8.0 补 daysLeft；
 *   合并 feat/player-tools（倍速/截图/减弱动画/清理向导/lgstore 备份/试用角标）与
 *   feat/trial-rules-docs。无新增预缓存文件（仍 71 项），改了预缓存内 html/js 字节，升 CACHE_NAME。
 *
 * ★ v1.54 —— 守则 5.2.0 与开发者文档：三形态（外链/前端包/带后端）+ 测试期（3/7 天）+ 带后端
 *   CORS 两来源/专属域名；game_rules.html 中英改写、rules-history 现行卡换 5.2.0 并把 5.1.0
 *   原样导出为 game_rules5-1-0.html 归档（已进预缓存）；developer_docs 第三章重写、sdk-docs
 *   新增带后端一节。预缓存 +1 存档页、改了预缓存内多个 html 字节，升 CACHE_NAME。
 *
 * ★ v1.53 —— 全站体检4个小毛病：① 删除 1.6MB 零引用残留 winter-banner.png（WebP 版本仍在，可回滚）；
 *   ② play.html 标题跟随语言（data-title-zh/en + applyLang 同步 document.title）；
 *   ③ sitemap.html 「了了了游戏」→「了了了游」两处错字；④ 本地 CORS 属白名单预期行为，未改代码。
 *   预缓存内 play.html/sitemap.html 字节变化，升 CACHE_NAME。
 *
 * ★ v1.52 —— 分享卡：水印小图标改用站点 logo（/lelelegame.svg，纯图形无文字，异步到达重绘预览、
 *   未就绪用「了」字兜底）；面板新增「复制图片」（Clipboard API image/png）与「发布到 X」
 *   （同步开窗避免拦截 + 复制图 + intent 带文案链接，复制失败退化为下载）。预缓存内 sharecard.js
 *   字节变化，升 CACHE_NAME。
 *
 * ★ v1.40 —— 统一加载动画模块：新增 loader.css/loader.js（window.LeleleLoader：show/progress/
 *   finish/fail/hide + 自动接管 [data-loader]）。全站所有裸加载态迁移到统一动画（logo+🎮沿进度条
 *   跑、走过的路涂色、百分比）；失败态统一为「🎮转圈后摔下去 + 文案 + 重新加载按钮」。
 *   覆盖 game/favgames/gamecheck/profile/index/stats/docs/about/generic×3/play。
 *   新增两个文件进预缓存，升 CACHE_NAME。
 *
 * ★ v1.39 —— game.html 加载态升级：进 init 即显示 URL 传参诊断（完整链接+query+解析到的 id，
 *   id/ID 大小写兼容、60ms 重试一帧），并加 logo + 🎮 沿进度条跑的加载动画（走过的路涂色、
 *   百分比、prefers-reduced-motion 降级）；解决"有参数却报缺参数"难排查的问题。
 *   预缓存内 game.html 字节变化，升 CACHE_NAME 清旧缓存。
 *
 * ★ v1.38 (论坛深链) —— ?to=forum / #forum 直达首页全站论坛，game.html?id=<id>&to=forum
 *   直达该游戏讨论区（无 id 时不新增板块）；同步 4.7.0 更新日志与论坛上线公告。
 *   forum.js 字节变故升 CACHE_NAME 清旧缓存。
 *
 * ★ v1.37 (社区讨论区) —— 新增 forum.js / forum.css：首页底部「全站论坛」，
 *   game.html 底部「游戏讨论区」（按游戏 id 划分独立话题）。两处都由 IntersectionObserver
 *   在滚动到附近时才挂 iframe，不拖慢首屏；提示全部改为面向普通玩家。
 *   index.html / game.html 字节变故升版本清旧缓存。
 *
 * ★ v1.36 —— 新增 id=45《方格生存》（本地单文件 WebGL 游戏 + banner）+ 作者3计数；
 *   play.html iframe allow 加 pointer-lock（第一人称游戏需指针锁定）。预缓存内 play.html 字节变化，升版。
 *
 * ★ v1.35 —— play.html 外链游戏回退到播放器根节点全屏时隐藏工具栏与页脚，让游戏画面铺满屏幕。
 *   预缓存内 play.html 字节变化，升版本清除旧缓存。
 *
 * ★ v1.34 —— 4.6.0 / 规则 5.1.0：标题移到三按钮下方独立自适应框（≤10字单行缩放、>10字每6字换行）；
 *   全屏去掉消耗手势的 confirm（外链直接整窗全屏）；规则升级 5.1.0（11/28 起新投稿须接入 SDK）；
 *   changelog 4.6.0 + 玩家公告 + 开发者告示 v16。改了预缓存内 game.html/play.html/game_rules.html 字节。
 *
 * ★ v1.33 —— 详情页修复与分享：① 修复「更多类似游戏」推荐区不显示（loadSimilarGames 从 onReady
 *   的空跑 IIFE 改为 renderGamePage 就绪后调用）；② 游戏标题防挤压换行、作者栏徽章 flex-wrap；
 *   ③ 新增统一分享弹窗（复制/X/Instagram/Facebook/邮箱/系统分享）；④ 11 款工作室游戏写入
 *   gamepic.surge.sh 封面（lsfp→png→emoji 三级回退）。改了预缓存内 game.html 字节，故升版。
 *
 * ★ v1.32 —— 图标位升级：id=1/2 共用 happyfarmer.lsfp 封面（coverFallback 特例允许回退 png）；
 *   lsfp-adapter.js 新增 hydrateGameCovers()，统一封面解码：成功显示、太慢(2.5s)/失败露 emoji、
 *   仅 coverFallback 接受旧图回退。三个页面封面渲染改走该入口；admin-apply 保留 coverFallback。
 *
 * ★ v1.31 —— 游戏封面：主数据/详情新增可选 cover 字段，首页游戏卡与四条横排、tag.html、
 *   game.html 类似游戏卡片均支持封面（PNG/JPG/WEBP 直显，LSFP 解码失败露 emoji 不回退旧图）。
 *   admin 控制台 / admin-apply.mjs / GAME_ENTRY_TEMPLATE.md 同步 cover；预缓存内 index.js/
 *   common.css/game.html 字节已改，故升版清旧缓存。
 *
 * ★ v1.30 (4.5.0) —— 新增本地功能（继续玩/想玩清单/手气不错/个人统计/标签专题页 tag.html）、
 *   冷门宝藏榜与作者贡献榜、SDK 扩展（submitRating/getLeaderboard/getPlayerName/isInPlatform/
 *   nextGame/shareScore/openDetail）+ play.html 分发、成绩分享页 share.html、SDK 文档 sdk-docs.html。
 *   文档脱敏（README/llms/developer_docs）、LICENSE 删除、内部手册移出仓库。
 *   三张新页加入预缓存；因上一批推荐系统改动了预缓存内文件字节却未升版本，本次一并升级清旧缓存。
 *
 * ★ v1.29 (爱种地农民 v1.0.10) —— id=1 游戏链接迁至 https://happyfarmer.game.leleleling.site；
 *   三类协议改为中英双语直链 {zh,en}（doc=1 用户协议 / doc=2 隐私 / doc=3 条款），
 *   game.html 与 play.html 的 safeLegalUrl() 支持 {zh,en} 对象按当前语言取值；详情加
 *   v1.0.10 更新日志。字节变升版本清缓存。
 *
 * ★ v1.28 (排行榜事件改 id + 兼容旧名) —— 游玩埋点从 play-game_<名称> 改为
 *   play-game_<id>（common.js/index.js/game.html 三处），改名不再切断历史统计。
 *   index.js 归集查找表注册 main_game_data.json 的 previousNames 旧名别名，旧名事件
 *   与新 id 事件合并到同一游戏 id，展示名从 json 读当前名；id32 加 previousNames
 *   ["打僵尸"]，其历史 52 次旧名游玩重新归位。本地 gamecheck.html + analytics 仓库
 *   gamecheck.html 同步改为按 id 聚合、兼容旧名事件、展示读 json。字节变升版本清缓存。
 *
 * ★ v1.27 (改名) —— id=32 中文名「打僵尸」→「集装箱特区」（英文 3D Warehouse District
 *   不变）：main_game_data.json / game/data/32.json 的 name_zh、noticetodeveloper.json 一条
 *   历史告示标题与正文的《打僵尸》、站点地图（脚本重建）同步；详情 updateLog 里「让僵尸
 *   死的更快」是玩法描述非游戏名，保留。数据 json 走 network-first 运行时缓存，升版本号
 *   清旧缓存确保改名即时生效。
 *
 * ★ v1.26 (新增 8 款本站游戏) —— 收录 2048 / Astray / Paper Minecraft / Clumsy Bird /
 *   Corona Runner / Hextris / T-Rex Runner / Tower Game（id 33-40，type=local）。本体放
 *   game/<目录>/，URL /game/<目录>/index.html；作者为外部开源作者（字符串名，无 uuid，
 *   不进 authors.json），原作者/许可/来源写进 game/data/<id>.json；有 LICENSE 的提取
 *   Copyright 作者，无 LICENSE 的只注明来源。游戏详情页/首页排行榜对字符串作者不生成
 *   死链，改显示纯文本（game.html/index.js/common.css）。站点地图重新生成（171 URL）。
 *   上述代码文件字节变故升 CACHE_NAME 清 v1.25 旧缓存。
 *
 * ★ v1.25 (4.4.0 高分榜 SDK) —— 新增 lelele-sdk.js（window.LeleleSDK.submitScore(score,
 *   {name}) 通过 postMessage 上报分数）；play.html 引入 Supabase 客户端，监听 message
 *   （校验 e.source === 游戏 iframe），写 game_scores 表并在「全服高分榜 Top10」卡片展示；
 *   允许匿名（本地随机昵称），读写失败静默降级不影响游戏。开发者文档 3.4 与 llms.txt
 *   加接入说明，并隐藏底层 JSON 文件名/路径。预缓存加 /lelele-sdk.js，升 CACHE_NAME 清旧缓存。
 *
 * ★ v1.24 (关注连点/重复绑定修复) —— 根因：mount() 是 async，addEventListener 在多个
 *   await 之后才执行；页面重绘（占位→数据→langChanged）多次调用 mount 导致同一按钮
 *   被绑 N 个 handler：早点是「点了没反应」，晚点是「一次点击 N 个并发 toggle 把
 *   day_op_count 推满、连弹 N 次上限、弹完状态才变」。修复：用 WeakMap 保证同一容器
 *   同一作者只挂一次；handler 同步注册（闭包持有 btn/uuid/uid，不依赖 await 闭包变量）；
 *   加 loading/busy 双守卫防加载中点击与连点。实测 3×mount→1 handler、连点2次→1 upsert、
 *   零弹窗、状态正确。
 *
 * ★ v1.23 (关注去重+告示修复) —— follow.js 改用 upsert(onConflict: follower_id,author_id,op_date)
 *   修复同日重复关注撞唯一约束 duplicate key；关注状态按当天最新行判定；id 永远新生成防主键冲突。
 *   notice.js：告示一展示即 markSeen（点操作按钮跳走也会标记）+ 一次登录只弹优先级最高一条，
 *   不再连播整个队列；noticetodeveloper.json 禁用 7 条过期告示（version 12）。
 *
 * ★ v1.22 (作者关注) —— 新增 follow.js（纯前端关注模块，走 Supabase follows 表 +
 *   现有 RLS，不改后端）：按 authors/index.json 把作者数字 id 换成 uuid，关注=INSERT
 *   /取关=UPDATE is_following（软删除），粉丝数=count(is_following=true)，每日上限 3 次
 *   （day_op_count/op_date）。作者页作者卡与游戏详情页作者栏各挂一个关注组件。
 *   预缓存清单加 /follow.js，字节变故升 CACHE_NAME 清 v1.21 旧缓存。
 *
 * ★ v1.21 (登录/安全修复) —— profile.html 补玩家密码重置落地（?type=recovery 与
 *   PASSWORD_RECOVERY 事件，弹窗 updateUser 改密）；dashboard.html 全部外部数据
 *   （OAuth 昵称/头像 URL/作者名/游戏名）加 escHtml+safeUrl 防 stored XSS；作者清单
 *   拉取失败不再放行后台；common.js 首页身份判断统一走 authors uuid（弃用 profiles
 *   authorlevel/is_author）；login 已登录分支按身份分流、user-login 不再写跨页残留标记；
 *   recaptcha.js 收紧 fail-open（仅真 5xx/熔断/15s 超时放行，本地错误不再误放行），
 *   loadGoogle 超时清空 promise 修永久 fail-open。上述文件字节变故升缓存版本清旧脚本。
 *
 * ★ v1.20 (验证码超时放行) —— recaptcha.js：连不上 Google / 验证服务故障或 15s
 *   无响应时自动跳过验证继续登录注册，不再卡死；空 ticket 不再请求后端 consume。
 *
 * ★ v1.19 (玩家登录与个人中心) —— 新增 /user-login.html 玩家登录注册、
 *   /profile.html 个人中心；common.js 顶部按身份分流（作者进后台、玩家进个人中心）；
 *   dashboard 非作者闸门。补预缓存清单，common.js / sw.js 字节变故升版本。
 *
 * ★ v1.16 (后台双语 + 主动复验) —— dashboard 头像/资料/注销等提示补齐英文，
 *   apply-certification.html / stats.html 补早期语言脚本修复 ?lang=en；
 *   设置面板新增低调的主动 reCAPTCHA 复验入口，通过后刷新 7 天倒计时。
 *   common.js / recaptcha.js / dashboard.html 字节已变故升缓存版本。
 *
 * ★ v1.15 (榜单双语与参数) —— favgames.html / gamecheck.html 补齐中英双语
 *   UI 并支持 ?lang / ?range / ?limit 参数；about.html 将「了了了读」改为已上线
 *   链接。两页字节已变故升 CACHE_NAME 清 v1.14 旧缓存；三分支 fetch 策略、
 *   cacheKeyFor() 与预缓存清单未改动。
 *
 * ★ v1.14 (文档/站点地图一致性) —— authorlevel.html 补 head 早期语言脚本（修
 *   ?lang=en 不生效）、sitemap.xml / sitemap.html 由 scripts/gen-sitemap.py 全量重建
 *   （补齐 id 23–32、作者 8–10、play/stats/favgames 等页面）。预缓存清单同时补上
 *   之前漏掉的 /play.html、/stats.html、/favgames.html（50 → 53 项，均真实存在）。
 *   字节已变故升 CACHE_NAME 清 v1.13 旧缓存；三分支 fetch 策略与 cacheKeyFor() 未改动。
 *
 * ★ v1.13 (排行榜修正) —— index.js 修复收藏事件（fav-game_<id>，按游戏 id）
 *   与游玩事件（play-game_<name>，按游戏名）命名空间不一致导致总榜未加权的问题：
 *   现先统一归一到游戏 id 再合并，总榜 = 收藏×5 + 游玩；弹窗总榜量词改「排行点」。
 *   升 CACHE_NAME 清 v1.12 旧缓存，确保用户拿到新 index.js。三分支 fetch 策略、预缓存清单未改动。
 *
 * ★ v1.12 (admin 富媒体) —— common.js 公告消毒白名单新增 IMG/alt，支持公告正文
 *   插入图片链接；.lsfp 图片经 promoteLsfpImages 抬升后由适配层水合。本文件仅因
 *   common.js 字节变化触发重新 install/activate、清理 v1.11 旧缓存；三分支 fetch
 *   策略、cacheKeyFor() 与预缓存清单（50 项）未改动，admin 页（github/admin.html）不进玩家预缓存。
 *
 * ★ v1.11 (循环导航) —— 新增 /pager-nav.js（详情页/作者页上一个·下一个），
 *   加入预缓存并升 CACHE_NAME 清 v1.10 旧缓存。三分支 fetch 策略、
 *   cacheKeyFor() 与其余预缓存清单均未改动。
 *
 * ★ v1.10 (LSFP 图片) —— 内置 /lsfp.js 解码库与 /lsfp-adapter.js 适配层，
 *   两者加入预缓存，保证离线与首访即可解码；升 CACHE_NAME 清 v1.9 旧缓存。
 *   fetch 三分支策略（静态 SWR / 数据超时回退 / 外部域直通）一字未改；
 *   gamepic.surge.sh 的 .lsfp 跨域请求仍走外部域直通，不新增缓存分支。
 *
 * ★ v1.9 (bugfix) —— 修复缓存键与离线链路：规范化 ?t= 时间戳缓存键、
 *   用 URL.origin 判断同源、await cache.put、带参导航不再返回首页 HTML、
 *   数据策略补 game/data/*.json。缓存结构变化，必须升 CACHE_NAME 清旧缓存。
 *
 * ★ v1.8 (4.1.0 / 规则 5.0.0) —— 本文件改动字节内容，触发浏览器重新 install/activate，
 *   清理 v1.7 及更早缓存。原因：4.1.0 合规升级新增 7 个页面/文件（用户协议、协议模板中心、
 *   三份万能协议、万能协议公共常量、游戏守则 4.0.2 历史快照），必须让新页面
 *   立即进入预缓存，保证清缓存首访与离线状态下协议内容可读。
 *   fetch 策略三个分支（静态 SWR / 数据超时回退 / 外部域直通）完全未改动。
 *   不重新引入自动 reload（历史上曾导致反复刷新）。
 *
 * ★ v1.7 (4.0.16) —— 本文件再次改动字节内容，触发浏览器重新 install/activate，
 *   清理 v1.6 及更早缓存。原因：4.0.16 新增了 dashboard 的「更新游戏」表单链路、
 *   游戏守则 4.0.2 归类条款与两类公告数据；静态资源走 stale-while-revalidate，
 *   部署后首次访问仍可能返回旧缓存，必须让新代码立即到达。
 *   fetch 策略三个分支（静态 SWR / 数据超时回退 / 外部域直通）完全未改动。
 *   说明：本版本不含任何缓存策略调整（用户决定暂缓国内外加速方案）。
 *
 * ★ v1.6 (4.0.15) —— 本文件再次改动字节内容，触发浏览器重新 install/activate，
 *   清理 v1.5 及更早缓存。原因：4.0.15 批量修复了 plan.md 的 170 项审计清单，
 *   涉及 boot.js（统一 fetch 超时 / 内联事件提升器 / 可调日志）、common.js、
 *   以及 20+ 个 HTML 页面；静态资源走 stale-while-revalidate，部署后首次访问
 *   仍可能返回旧缓存，必须让新代码立即到达。同时补齐了预缓存清单遗漏的 5 个页面。
 *   fetch 策略三个分支（静态 SWR / 数据超时回退 / 外部域直通）完全未改动。
 *
 * ★ v1.5 (4.0.14) —— 本文件再次改动字节内容，触发浏览器重新 install/activate，
 *   清理 v1.4 及更早缓存。原因：4.0.14 修改了 boot.js（Tally 表单挂载能力）、
 *   index.js / index.html / apply-certification.html（表单显示链路）与 11 个游戏页，
 *   而静态资源走 stale-while-revalidate，部署后首次访问仍可能返回旧缓存。
 *   fetch 策略三个分支（静态 SWR / 数据超时回退 / 外部域直通）完全未改动。
 *
 * ★ v1.4 (4.0.13) —— 本文件再次改动字节内容，触发浏览器重新 install/activate，
 *   清理 v1.3 及更早缓存。原因：v1.3 对静态资源使用 stale-while-revalidate，
 *   部署后首次访问仍会返回缓存中的旧 boot.js / common.js / dashboard.html；
 *   本次修复了 dashboard 游戏列表与 leleleOnReady 递归 bug，必须让新代码立即到达。
 *   fetch 策略（静态 SWR + 数据超时回退）与 v1.3 完全相同，未作改动。
 *
 * ★ v1.3 (4.0.12) —— 本文件加了这段注释、字节内容已改变，浏览器检测到 sw.js
 *   变化会重新 install/activate，清理掉 v1.0~v1.2 的旧缓存。这是用户要求的
 *   "给需要重新安装的文件加上注释"。
 *
 * 旧版问题（v1.0~v1.2）：所有请求一律 network-first，缓存只在断网时兜底，
 *   平时完全不加速 —— 等于缓存没用；且易变数据曾被预缓存造成新旧混合。
 *
 * v1.3 策略（目标是国内外都快）：
 *   1) 页面 / 自有 JS、CSS / 图标 / 自托管 vendor：stale-while-revalidate
 *      —— 命中缓存立即返回（秒开），后台再拉新版本更新缓存，下次访问即最新。
 *   2) 数据 JSON（main_game_data.json / authors/* / 公告等）：network-first
 *      但带 1.5s 超时；网络慢/挂起时立刻回退缓存，绝不把页面拖住。
 *   3) 外部域名一律直通（supabase / analytics / tally / fonts 等）。
 *   4) 不再自动 location.reload()（见 common.js），避免升版时反复刷新。
 * ========================================================================== */
// v1.85：公告弹窗重构（右上角小提示条 + 当前/历史 双标签大弹窗），common.js / common.css 字节变化
// v1.88：新增外链安全检查中转页 checkurl.html；play.html 接入守卫（顶栏新标签 / 同源游戏内链接与 window.open）
// v1.89：play.html 增加跨域游戏「内部翻页」提示条（回到游戏），可选 blockInner 自动拉回一次
const CACHE_NAME = 'lelele-pwa-v2.85';

// 仅预缓存轻量核心资源。重型第三方库（vendor/*.js）改为运行时按需缓存，
// 避免 install 阶段一次性下载 1.5MB 拖慢首访。
const ASSETS_TO_CACHE = [
    '/',
    '/index.html',
    '/offline.html',
    '/about.html',
    '/docs.html',
    '/game.html',
    '/play.html',
    '/checkurl.html',
    '/author.html',
    '/dashboard.html',
    '/login.html',
    '/user-login.html',
    '/profile.html',
    '/404.html',
    '/apply-certification.html',
    '/devs.html',
    '/submit.html',
    '/authorlevel.html',
    '/gamecheck.html',
    '/sdk-lab.html',
    '/stats.html',
    '/favgames.html',
    '/sitemap.html',
    '/tag.html',
    '/share.html',
    '/sdk-docs.html',
    '/game_rules4-0-0.html',
    '/game_rules4-0-1.html',
    '/game_rules4-0-2.html',
    '/game_rules5-1-0.html',
    '/game_rules5-2-0.html',
    '/user_agreement.html',
    '/legal_templates.html',
    '/generic_eula.html',
    '/generic_privacy.html',
    '/generic_tos.html',
    '/legal_generic.js',
    '/privacy.html',
    '/terms.html',
    '/copyright.html',
    '/game_rules.html',
    '/developer_docs.html',
    '/common.css',
    '/loader.css',
    '/loader.js',
    '/forum.css',
    '/forum.js',
    '/lgstore.js',
    '/sharecard.js',
    '/qr.js',
    '/beta.js',
    '/apple-touch-icon.png',
    '/winter-tree.webp',
    '/rules-history.html',
    '/theme-init.js',
    '/lgstore.html',
    '/mycollection.html',
    '/effects.css',
    '/common.js',
    '/i18n/manifest.js',
    '/i18n/zh.js',
    '/i18n/en.js',
    '/i18n/core.js',
    '/index.js',
    '/search.js',
    '/rank-loader.js',
    '/notice.js',
    '/boot.js',
    '/lsfp.js',
    '/lsfp-adapter.js',
    '/pager-nav.js',
    '/supabase-client.js',
    '/lelele-sdk.js',
    '/follow.js',
    '/recaptcha.js',
    '/recaptcha.css',
    '/recaptcha-config.js',
    '/manifest-zh.json',
    '/manifest-en.json',
    '/lelelegame.svg',
    '/favicon.ico',
    '/favicon-winter.ico',
    '/icon-192.png',
    '/icon-512.png'
];

// 易变数据：必须尽快拿到新版本，但网络慢时要快速回退缓存
const DATA_PATH_RE = /(?:\/|^)((?:main_game_data|lelegame_data)\.json|authors\/index\.json|authors\/data\/\d+\.json|game\/data\/\d+\.json|announcements\.json|noticetodeveloper\.json|activity_whole\.json|special_common\.json|changelog\.json|manifest-(?:zh|en)\.json)$/;

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then(async (cache) => {
            // 单个资源失败不影响安装
            await Promise.allSettled(
                ASSETS_TO_CACHE.map((u) => cache.add(u).catch(() => {}))
            );
        }).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((names) => Promise.all(
            names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
        )).then(() => self.clients.claim())
    );
});

function isBasicOk(res) {
    return res && res.status === 200 && res.type === 'basic';
}

// 规范化缓存键。common.js / notice.js 用 ?t=Date.now() 击穿 CDN，若直接拿原始
// Request 当键，每次都是新 key：缓存无限膨胀，且 1.5s 超时/离线回退永远 match 不到。
// HTML 导航的 ?lang= / ?id= 只是运行时参数，同一 pathname 复用同一份 HTML 缓存。
function cacheKeyFor(req) {
    try {
        const u = new URL(req.url);
        if (req.mode === 'navigate' || u.pathname === '/' || /\.html?$/i.test(u.pathname)) {
            return u.origin + u.pathname;
        }
        if (u.search) {
            ['t', '_', 'ts', 'cb', 'nocache', 'cacheBust'].forEach((k) => u.searchParams.delete(k));
        }
        return u.origin + u.pathname + (u.search || '');
    } catch (e) { return req.url; }
}

// 静态资源：缓存优先 + 后台更新（SWR）
async function staleWhileRevalidate(e) {
    const req = e.request;
    const cache = await caches.open(CACHE_NAME);
    const key = cacheKeyFor(req);
    const cached = await cache.match(key);

    // 必须 await 缓存写入：否则 waitUntil(network) 在 fetch 一完成就 resolve，
    // SW 被浏览器回收后「后台更新」静默丢失。
    const network = fetch(req).then(async (res) => {
        if (isBasicOk(res)) await cache.put(key, res.clone()).catch(() => {});
        return res;
    }).catch(() => null);

    if (cached) {
        e.waitUntil(network);
        return cached;
    }
    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') {
        // 不能把 /index.html 的 HTML 返回给 /game.html?id=N：URL 与内容不符，
        // 用户会在详情页地址下看到首页。仅首页自身回退首页缓存。
        let path = '';
        try { path = new URL(req.url).pathname; } catch (err) {}
        if (path === '/' || path === '/index.html') {
            const home = await cache.match(self.location.origin + '/index.html');
            if (home) return home;
        }
        // 离线兜底：优先用预缓存的双语离线页；拿不到再退回极简文案
        const offline = await cache.match(self.location.origin + '/offline.html');
        if (offline) return offline.clone();
        return new Response(
            '<!doctype html><meta charset="utf-8"><title>Offline</title>' +
            '<p style="font:16px/1.7 system-ui;padding:24px">Network unavailable. Please retry.</p>',
            { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
    }
    return Response.error();
}

// 数据 JSON：网络优先 + 1.5s 超时快速回退缓存
async function networkFirstWithTimeout(req, ms) {
    const cache = await caches.open(CACHE_NAME);
    const ctrl = new AbortController();
    let timer;
    try {
        const timed = new Promise((_, reject) => {
            timer = setTimeout(() => { ctrl.abort(); reject(new Error('sw timeout')); }, ms);
        });
        const res = await Promise.race([fetch(req, { signal: ctrl.signal }), timed]);
        clearTimeout(timer);
        if (isBasicOk(res)) await cache.put(cacheKeyFor(req), res.clone()).catch(() => {});
        return res;
    } catch (err) {
        clearTimeout(timer);
        const cached = await cache.match(cacheKeyFor(req));
        // 无缓存时返回不可用的响应：前端各处都用 r.ok 判断并降级，不会抛错/白屏
        return cached || Response.error();
    }
}

self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return;
    // startsWith(origin) 会把 https://origin.evil.com / https://origin@evil.com
    // 误判为同源；必须用 URL.origin 精确比较。
    let pathname;
    try {
        const u = new URL(e.request.url);
        if (u.origin !== self.location.origin) return; // 外部直通
        pathname = u.pathname;
    } catch (err) { return; }

    if (pathname.startsWith('/dev/')) {
        // 开发者编辑器改完刷新必须立刻拿到新版本：给更长的网络等待，别被旧缓存顶住
        e.respondWith(networkFirstWithTimeout(e.request, 6000));
    } else if (DATA_PATH_RE.test(pathname)) {
        // 数据 JSON：3 秒内没回来才回退缓存（1.5s 太紧，慢网会拿到上一版 authors 列表）
        e.respondWith(networkFirstWithTimeout(e.request, 3000));
    } else {
        e.respondWith(staleWhileRevalidate(e));
    }
});
