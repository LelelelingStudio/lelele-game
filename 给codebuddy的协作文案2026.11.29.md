# 给 CodeBuddy 的协作文案（2026-11-29）

> 这段直接转给 CodeBuddy。核心是三件事：**从哪开分支、谁改哪些文件、接口怎么约定**。规则定死了就并行开工，不用再来回对。

---

## 一、背景（一句话版）

站长拍板要做两件事：① 一批纯前端小功能（倍速/截图/本地最近打开/复制链接/减弱动画/清理向导/离线包备份等）；② 一套开发者侧新规则——**三种提交形态 + 试用期（普通 3 天、带后端 7 天）+ 守则升 5.2.0 + SDK 与开发者文档同步**。

两人并行，**各自开分支，都从本地 `main` 开**，不要从 `origin/main` 开。

## 二、起点状态（务必按这个来，别按远端）

- 本地 `main` **领先 `origin/main` 9 个提交且尚未 push**：其中含 `feat/all-frontend-todo` 全部内容、SW `v1.53`、`391fe62`（体检 4 项修复）。
- 远端 `origin/main` 还停在 `4ea8529`（`v1.45`）。**从 `origin/main` 开分支会丢掉 9 个提交的全部内容**，所以必须 `git switch main` 之后再 `git switch -c`。
- 工作区当前干净。
- 不改的底线：不合并 main、不 push main（push 由站长安排；分支可以 push）、`common.css` 不压缩、不引入任何构建步骤、交接文档旧内容一个字不删。

## 三、分支与分工（文件归属表，谁改谁的，不许跨界）

### CodeBuddy 分支：`feat/trial-rules-docs`

负责「规则与文档」侧，**独占以下文件**：

| 文件 | 要做什么 |
|---|---|
| `game_rules.html` | 守则 **5.1.0 → 5.2.0**，新增四块：提交与运行形态（外链/前端包/带后端）、带后端接入要求（CORS 两来源 + 专属域名）、测试期条款（3 天 / 7 天、标注义务、到期自动转正式、测试期内不得收费与超范围收集数据）、违规处理 |
| `rules-history.html` | 现行卡换成 5.2.0，5.1.0 转归档 |
| `developer_docs.html` | 第三章重写：三种形态流程图（纯 CSS 方块+箭头，不引图表库）、带后端小节（CORS 两来源、专属域名怎么拿、`LG.backend.checkCors()` 自查、握手最小示例 Express + Cloudflare Worker 两段伪代码）、测试期时间线小节、FAQ 加三条（本地跨域不通属预期 / 后端域名能否更换 / 测试期能否提前结束） |
| `sdk-docs.html` | 新增一节「带后端的游戏」：`LG.trial.isActive()`、`LG.trial.daysLeft()`、`LG.env.siteOrigin/deployOrigin/isTrial`、`LG.handshake()`、`LG.backend.checkCors()`；附 CORS 规则族的正则与可直接复制的 Worker 校验代码 |
| `sw.js` | **版本号只有你改**（最后统一升到 v1.54 之类，具体按你做完的批次定），我这边不碰 |
| `changelog.json` | **只有你加条目**（建议 `4.8.0`：试用期体系与守则 5.2.0） |
| `llms.txt` | 版本基准同步 |

### 豆包分支：`feat/player-tools`

负责「前端功能」侧，**独占以下文件**：

| 文件 | 要做什么 |
|---|---|
| `play.html` | F1 倍速胶囊（0.5/1/1.5/2×，仅同源 `/game/` 游戏，注入 rAF 补丁，检测 `__lgRateApplied` 无效就不显示）、F2 截图按钮（同源 canvas → PNG，`SecurityError` 友好提示） |
| `profile.html` | F4 本地最近打开（12 条、30 天过期、清除按钮）、F10 本地数据导出/导入（`lelele_` 前缀，含 rollback） |
| `mycollection.html` | F4 的同步块（同一份存储，不重复造轮子） |
| `common.js` | F9 讨论区直达链接复制、F11 减弱动画的三档设置项 + `html.reduced-motion` 应用、F12 清理向导三分组 |
| `common.css` | F11 的 `reduced-motion` 规则、F12/角标等新增样式（**末尾追加，不压缩**） |
| `game.html` | 详情页「🧪 测试中 · 剩 N 天」窄横幅（可关闭，24h 不重复）+ 讨论区顶部「回到顶部/继续上次阅读」双链接 |
| `index.js` | 游戏卡片左上角「🧪 测试中」小胶囊（**照常参与显示与排名，不置灰**） |
| `lgstore.js` / `lgstore.html` | 后续 B 批：F6 导入校验（魔数+版本+完整性+体积上限）、F7 全量备份/恢复（`.lelele-backup.json`，base64，不用 zip 库）、F8 阅读位置记忆 |

**豆包不碰**：`sw.js`、`changelog.json`、`llms.txt`、`game_rules*.html`、`developer_docs.html`、`sdk-docs.html`、`rules-history.html`。

## 四、冻结的接口约定（两边都按这个写，谁也别自己发明）

### 4.1 数据字段（`lelegame_data.json` 新增，向后兼容）

```json
"kind": "external" | "bundle" | "backend",
"backend": { "origin": "https://api.example.com", "corsVerifiedAt": "2026-11-29" },
"deploy":  { "origin": "https://slug-game.leleleling.site" },
"trial":   { "start": "2026-11-29", "days": 7, "status": "trial" | "active" | "expired" }
```

- 缺省字段一律按老游戏处理（无角标）；
- `status === "trial"` 才有角标/横幅；`active` 无痕；`expired` 才显示「已结束测试」；
- **前端永不跨日期自行判定**（改系统时间能骗过），只信 `status`。

### 4.2 CORS 规则族（不是死名单）

允许来源 = `https://game.leleleling.site`，加上：

```
https://(pages?|page|games?|game)-<slug>.leleleling.site
https://<slug>-(pages?|page|games?|game).leleleling.site
```

`<slug>` = `[a-z0-9-]+`。文档里给的正则写成 `^https:\/\/(?:(?:pages?|games?)-[a-z0-9-]+|[a-z0-9-]+-(?:pages?|games?))\.leleleling\.site$`（注意 `page|pages`、`game|games` 合并写法），另加 `game.leleleling.site` 单列。**不要列 8 条固定域名**。

### 4.3 本地存储键（豆包侧，CodeBuddy 若需读取按此名）

`lelele_play_rate_<id>` / `lelele_recent_opens` / `lelele_forum_scroll_<id>` / `lelele_motion` / `lelele_share`(链) / `lelele_rollback`。

### 4.4 视觉口径（避免两边各画一套）

- 角标：「🧪 测试中 · 剩 4 天」，小号胶囊，**只放封面左上角，不改卡片尺寸**；
- 横幅：单行窄条，浅色底 + 强调色左边框，可关闭；
- Beta 不降权、不置灰、不影响排序（站长明确要求）。

## 五、验收标准（两边都跑同一套）

```bash
node --check <所有改动过的 js>
node scripts/check-precache.mjs      # 必须 OK 且条数不变（除 sw 里明确增删）
node scripts/check-i18n.mjs          # 必须 0 问题
```

外加：390px 无横向溢出、控制台无报错、深色模式下新增 UI 不发白。

## 六、交付与合并顺序

1. 各自在自己分支 commit（**不 push main、不合并**；分支可 push 到 origin）；
2. 每批改动追加到 `豆包都改了什么2026.11.28-1.md` 末尾（**不删旧内容**），你写你那批、我写我那批，各自加一节，节号接着排；
3. 合并顺序建议：**先合 `feat/trial-rules-docs`**（规则先立住）→ 我在 `feat/player-tools` 上 rebase → 再合。这样 `sw.js`/`changelog.json` 的版本号只有你一个人动，不会打架；
4. 冲突处理原则：`common.css` 冲突取「两边都保留」（各在自己的功能块里），`common.js` 同理按功能块分离，谁也别删对方的代码块。

## 七、明确不做 / 已确认取消

- 标签多选筛选：**已实现**（`index.js` 里 `selectedTags` + `every()` 求交集），不用做；
- 已玩完标记：取消；
- 业务后端（CORS 真放行、专属域名下发、试用期权威记录、到期任务）：**服务端/运维范围，两边都不写代码**，只写文档与自检工具；
- 泛子域部署承载（`*.leleleling.site` 泛解析 + 泛证书）：**先不碰**，C 形态首批走过渡形态，等运维就位。

---

**执行确认项**：CodeBuddy 看到这段后，回一句「分支名 + 认领哪些文件」即可开工。豆包这边我同步认领 `feat/player-tools`。
