#!/usr/bin/env node
/**
 * 把 game/data/<id>.json 里的 trial.status 同步成主表的 beta:1 开关位。
 *
 * 为什么需要这个：
 *   main_game_data.json 做过瘦身（21KB → 12KB），不存完整 trial 对象。
 *   但首页卡片要显示 🧪 角标、详情页相似推荐要排除公测游戏，二者都只读主表，
 *   所以主表至少需要一个极轻的布尔位。完整数据（percent / start / daysLeft）
 *   仍以 game/data/<id>.json 为唯一真相，由详情页读取。
 *
 * 用法：node scripts/sync-beta-field.mjs
 * 无变化时不写文件，可安全重复执行。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const listPath = path.join(root, 'main_game_data.json');
const dataDir = path.join(root, 'game', 'data');

const list = JSON.parse(fs.readFileSync(listPath, 'utf8'));
let changed = 0;
const betaIds = [];
const updIds = [];

// 只有最近 30 天内的更新才写进主表，更早的没意义，避免主表变胖
const KEEP_DAYS = 30;

for (const item of list) {
    const p = path.join(dataDir, `${item.id}.json`);
    let isBeta = false;
    let upd = null;
    if (fs.existsSync(p)) {
        try {
            const g = JSON.parse(fs.readFileSync(p, 'utf8'));
            isBeta = !!(g.trial && g.trial.status === 'trial');
            // 取更新日志里最新的日期作为“本体最近更新时间”
            const logs = [].concat(g.updateLog_zh || [], g.updateLog_en || []);
            for (const lg of logs) {
                const d = lg && lg.date;
                if (d && (!upd || d > upd)) upd = d;
            }
        } catch (e) {
            console.warn(`[sync-beta] 跳过无法解析的 ${p}: ${e.message}`);
        }
    }
    const has = Object.prototype.hasOwnProperty.call(item, 'beta');
    if (isBeta) betaIds.push(item.id);
    if (isBeta && !has) {
        item.beta = 1;
        changed++;
    } else if (!isBeta && has) {
        delete item.beta;
        changed++;
    }

    // upd：最近 30 天内更新过的才写
    let keepUpd = null;
    if (upd) {
        const t = new Date(`${upd}T00:00:00Z`);
        if (!isNaN(t.getTime()) && (Date.now() - t.getTime()) / 86400000 <= KEEP_DAYS) keepUpd = upd;
    }
    const hasUpd = Object.prototype.hasOwnProperty.call(item, 'upd');
    if (keepUpd) updIds.push(`${item.id}:${keepUpd}`);
    if (keepUpd && item.upd !== keepUpd) {
        item.upd = keepUpd;
        changed++;
    } else if (!keepUpd && hasUpd) {
        delete item.upd;
        changed++;
    }
}

if (changed) {
    // 保持仓库既有格式：每行一个紧凑对象，外层 2 空格缩进
    const out = '[\n' + list.map(o => '  ' + JSON.stringify(o)).join(',\n') + '\n]\n';
    fs.writeFileSync(listPath, out, 'utf8');
    console.log(`[sync-beta] 已更新 ${changed} 条`);
} else {
    console.log('[sync-beta] 无需变更');
}
console.log(`[sync-beta] 公测中：${betaIds.join(', ') || '无'}`);
console.log(`[sync-beta] 近 30 天有更新：${updIds.join(', ') || '无'}`);