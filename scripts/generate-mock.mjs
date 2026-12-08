#!/usr/bin/env node
// 生成 800 段虚构访谈 mock 数据（60 分钟，3 位虚构说话人）。
// 输出: src/mocks/transcript-800.json —— 固定种子，重复运行结果一致。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src', 'mocks', 'transcript-800.json');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261208);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

const subjects = [
  '我们', '会员企业', '园区运营团队', '招商同事', '内容团队', '客户成功团队',
  '做智能硬件的那家会员企业', '做跨境电商的会员企业', '刚入驻三个月的团队',
  '负责空间运营的同事', '几位常来的企业负责人', '一家做工业软件的公司',
];
const actions = [
  '最开始其实没想清楚', '真正跑起来以后才发现', '这两年在反复验证', '内部讨论了很多次',
  '上周复盘的时候提到', '在会员走访里感受特别明显', '从数据上看', '跟企业聊下来',
  '我们内部有个判断', '落到具体执行上', '这次调整之后', '回头看第一阶段',
];
const objects = [
  '场地只是入口，企业之间的连接才是长期价值',
  '会员真正需要的是能落地的资源，不是一张会员卡',
  '招商不能只看签约数量，还要看后续的活跃度',
  '内容这件事要长期做，短期很难看到回报',
  '企业之间的信任是靠一次次小合作积累出来的',
  '空间方更像是组织者，把需求和人凑到一起',
  '很多合作不是谈出来的，是在活动里自然发生的',
  '服务要能被感知，不然会员续费的时候没有理由',
  '把流程沉淀成 SOP 之后，新人上手快了很多',
  '资源对接最难的是判断谁真的能帮到谁',
  '活动频率不是越高越好，质量比数量重要',
  '私域运营要克制，过度打扰反而伤关系',
  '会员分层之后，投入产出比清楚多了',
  '把企业画像做准，推荐才有意义',
];
const tails = [
  '这一点我们交了学费才明白',
  '所以今年把重心挪了过来',
  '这也是我们做工作台的初衷',
  '后面会按季度去看效果',
  '目前看方向是对的',
  '但具体怎么做还在试',
  '团队内部已经达成共识',
  '客户反馈比我们预想的好',
  '这件事急不得',
  '先把最小闭环跑通',
  '',
];
const connectors = ['对，', '是，', '嗯，', '其实', '所以', '然后', '我补充一点，', '说白了，', ''];
const numbers = ['三成', '四成', '一半', '六成', '四十多起', '两百多家', '九十多个', '三十场', '十几家', '两倍'];

function sentence() {
  const s = pick(subjects) + pick(actions) + '，' + pick(objects);
  return s + '，' + pick(tails) + '。';
}
function turnSentence() {
  const roll = rand();
  if (roll < 0.1) return pick(connectors) + '去年我们统计过，' + pick(numbers) + '的合作是这样促成的。';
  if (roll < 0.16) return pick(connectors) + '你刚才说的这点我特别认同。';
  if (roll < 0.22) return pick(connectors) + '这个我们内部也吵过，最后还是回到会员价值上。';
  return pick(connectors) + sentence();
}

const SPEAKERS = [
  { id: 'spk-lin', label: '林澈（主持人）', short: '林澈', color: '#0052d9' },
  { id: 'spk-zhou', label: '周岚（嘉宾）', short: '周岚', color: '#0594fa' },
  { id: 'spk-zheng', label: '郑一鸣（嘉宾）', short: '郑一鸣', color: '#00a870' },
];

const TOTAL_MS = 60 * 60 * 1000;
const COUNT = 800;
const weights = [];
for (let i = 0; i < COUNT; i++) weights.push(0.55 + rand() * 1.1);
const sumW = weights.reduce((a, b) => a + b, 0);
let t = 0;
const segments = [];
let speakerIdx = 0;
let runLeft = 0;
for (let i = 0; i < COUNT; i++) {
  const dur = Math.max(2200, Math.round((weights[i] / sumW) * TOTAL_MS));
  const start = t;
  const end = i === COUNT - 1 ? TOTAL_MS : t + dur;
  t = end;
  if (runLeft <= 0) { speakerIdx = Math.floor(rand() * SPEAKERS.length); runLeft = 1 + Math.floor(rand() * 4); }
  runLeft -= 1;
  const spk = SPEAKERS[speakerIdx];
  const text = turnSentence();
  const autoModified = rand() < 0.055;
  const conf = rand() < 0.085 ? Math.round((0.34 + rand() * 0.25) * 100) / 100 : Math.round((0.72 + rand() * 0.27) * 100) / 100;
  const seg = {
    id: 'seg-' + String(i + 1).padStart(4, '0'),
    index: i,
    start_ms: start,
    end_ms: end,
    text,
    speaker_id: spk.id,
    confidence: conf,
    auto_modified: autoModified,
    original_text: autoModified ? '呃，' + text.replace('，', '，那个，').replace('。', '。') : null,
    updated_at: '2026-12-05T10:00:00Z',
  };
  segments.push(seg);
}

const doc = {
  project: {
    id: 'p-1001',
    org_id: 'org-fictional-001',
    site_id: 'site-fictional-001',
    title: '会员空间三周年对谈（虚构样片）',
    duration_ms: TOTAL_MS,
    recorded_at: '2026-11-28T02:00:00Z',
    transcript_version: 7,
    audio: {
      url: '/media/interview-60min.ogg',
      duration_ms: TOTAL_MS,
      retention_expired: false,
      deleted_at: null,
    },
  },
  speakers: SPEAKERS.map(({ id, label, short, color }) => ({ id, label, short, color })),
  segments,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(doc, null, 2), 'utf8');
console.log('[mock] wrote', path.relative(ROOT, OUT), '-', segments.length, 'segments,', (TOTAL_MS / 60000).toFixed(0), 'min');
console.log('[mock] auto_modified:', segments.filter(s => s.auto_modified).length, 'low_confidence:', segments.filter(s => s.confidence < 0.6).length);
console.log('[mock] bytes:', fs.statSync(OUT).size);
