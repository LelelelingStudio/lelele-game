#!/usr/bin/env node
/**
 * 把 game/data/<id>.json 里的轻量布尔位同步成主表收录记录的字段。
 *
 * 为什么需要这个：
 *   main_game_data.json 做过瘦身（21KB → 12KB），不存完整 trial 对象。
 *   但首页卡片要显示 🧪 角标、详情页相似推荐要排除公测游戏，二者都只读主表，
 *   所以主表至少需要一个极轻的布尔位。完整数据（percent / start / daysLeft）
 *   仍以 game/data/<id>.json 为唯一真相，由详情页读取。
 *
 * 同步的轻量位：
 *   - beta：详情 trial.status === 'trial' → 主表 beta:1
 *   - mobileReady：详情 mobileReady === true → 主表 mobileReady: true
 *     （OR 语义：主表自身声明的 true 不会被详情缺省删掉；详情为真才向上镜像）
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
const touchIds = [];

// 只有最近 30 天内的更新才写进主表，更早的没意义，避免主表变胖
const KEEP_DAYS = 30;

for (const item of list) {
    const p = path.join(dataDir, `${item.id}.json`);
    let isBeta = false;
    let upd = null;
    let detailTouch = false;
    if (fs.existsSync(p)) {
        try {
            const g = JSON.parse(fs.readFileSync(p, 'utf8'));
            isBeta = !!(g.trial && g.trial.status === 'trial');
            detailTouch = g.mobileReady === true;
            // 取更新日志里最新的日期作为“本体最近更新时间”
            const logs = [].concat(g.updateLog_zh || [], g.updateLog_en || []);
            for (const lg of logs) {
                const d = lg && lg.date;
                if (d && (!upd || d > upd)) upd = d;
            }
        } catch (e) {
            console.warn(`[sync] 跳过无法解析的 ${p}: ${e.message}`);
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

    // mobileReady：详情声明为真才镜像到主表；主表自身声明的 true 保留（OR 语义，不删）
    if (detailTouch) {
        touchIds.push(item.id);
        if (item.mobileReady !== true) {
            item.mobileReady = true;
            changed++;
        }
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
    // 保持仓库既有格式：JSON 两空格缩进的多行对象
    const out = JSON.stringify(list, null, 2) + '\n';
    fs.writeFileSync(listPath, out, 'utf8');
    console.log(`[sync] 已更新 ${changed} 条`);
} else {
    console.log('[sync] 无需变更');
}
console.log(`公测中：${betaIds.join(', ') || '无'}`);
console.log(`近 30 天有更新：${updIds.join(', ') || '无'}`);
console.log(`触屏可玩：${touchIds.join(', ') || '无'}`);