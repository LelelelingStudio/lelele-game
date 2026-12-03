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

for (const item of list) {
    const p = path.join(dataDir, `${item.id}.json`);
    let isBeta = false;
    if (fs.existsSync(p)) {
        try {
            const g = JSON.parse(fs.readFileSync(p, 'utf8'));
            isBeta = !!(g.trial && g.trial.status === 'trial');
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
}

if (changed) {
    fs.writeFileSync(listPath, JSON.stringify(list, null, 2) + '\n', 'utf8');
    console.log(`[sync-beta] 已更新 ${changed} 条，当前公测游戏：${betaIds.join(', ') || '无'}`);
} else {
    console.log(`[sync-beta] 无需变更，当前公测游戏：${betaIds.join(', ') || '无'}`);
}