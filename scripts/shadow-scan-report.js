// Compares our food classifier with Gemini on real scans, using the food each user
// saved as the answer. Only reads the database.
//
//   node scripts/shadow-scan-report.js             the last 30 days
//   node scripts/shadow-scan-report.js --days 7
//
// How the test works and how to read the numbers: docs/shadow-scan.md
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { summarizeShadowScans } = require('../server/shadowScan');
const { summarizeTeam } = require('../server/scanTeam');

const MIN_PHOTOS = 100; // below this one photo moves the score by more than a point
const LABEL_MAP = path.join(__dirname, '..', 'ml', 'label-map.json');

function knownFoodIds(file = LABEL_MAP) {
  const { labels } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return new Set(Object.values(labels).flatMap((label) => label.foods)
    .filter((food) => food.match === 'exact').map((food) => String(food.foodId)));
}

async function loadScans(db, since) {
  const scans = await db.collection('scanLogs')
    .find({ createdAt: { $gte: since }, $or: [{ shadow: { $exists: true } }, { team: { $exists: true } }] })
    .project({ userId: 1, items: 1, shadow: 1, team: 1 }).toArray();
  const logs = await db.collection('logs')
    .find({ 'entry.aiPredictions.scanLogId': { $in: scans.map((scan) => String(scan._id)) } })
    .project({ userId: 1, 'entry.items.foodId': 1, 'entry.items.name': 1, 'entry.aiPredictions.scanLogId': 1 }).toArray();
  return { scans, logs };
}

function formatReport(result, days) {
  const share = (n, of) => (of ? `${n}/${of} (${Math.round((n / of) * 100)}%)` : '-');
  const row = (name, s) => `| ${name} | ${s.photos} | ${share(s.model, s.photos)} | ${share(s.modelTop5, s.photos)} | ${share(s.gemini, s.photos)} |`;
  const { left, all, trusted, unknownDishes: unknown } = result;
  return [
    `# ผลทดสอบเบื้องหลัง ${days} วันล่าสุด`,
    '',
    `สแกนที่ส่งให้โมเดลเรา ${result.scans} ครั้ง: ตอบได้ ${result.answered}, ผิดพลาด ${result.errors}, ข้ามเพราะงานเต็ม ${result.skipped}`,
    `รุ่นโมเดล: ${result.models.join(', ') || '-'} | เวลาตอบ (ค่ากลาง): ${result.medianLatencyMs ?? '-'} ms`,
    `ใช้เทียบไม่ได้: ไม่ได้บันทึกอาหาร ${left.notSaved}, หลายรายการในรูป ${left.severalDishes}, ไม่ได้เลือกจากฐานข้อมูล ${left.noDatabaseFood}`,
    '',
    '| กลุ่ม | รูป | โมเดลเรา | โมเดลเรา 5 อันดับ | Gemini |',
    '| --- | ---: | ---: | ---: | ---: |',
    row('ทั้งหมด', all),
    row('เฉพาะที่โมเดลเรามั่นใจ', trusted),
    '',
    `ถูกเฉพาะโมเดลเรา ${all.onlyModel} รูป, ถูกเฉพาะ Gemini ${all.onlyGemini} รูป`,
    `เมนูที่โมเดลเราไม่ได้เรียน: ${unknown.photos} รูป และตอบแบบมั่นใจทั้งที่ไม่รู้จัก ${share(unknown.trusted, unknown.photos)}`,
    '',
    ...(all.photos < MIN_PHOTOS ? [`**ยังสรุปไม่ได้:** มีแค่ ${all.photos} รูป ควรมีอย่างน้อย ${MIN_PHOTOS} รูป`] : []),
    '**ข้อควรระวัง:** ผู้ใช้เห็นคำตอบของ Gemini ก่อนเลือก ตัวเลขของ Gemini จึงมีแนวโน้มสูงเกินจริง',
    ...(result.disagreements.length ? [
      '',
      '## รูปที่ตอบไม่ตรงกันหรือโมเดลเรามั่นใจผิด',
      '',
      '| ผู้ใช้เลือก | โมเดลเรา | Gemini |',
      '| --- | --- | --- |',
      ...result.disagreements.slice(0, 30).map((c) =>
        `| ${c.food.name} | ${c.modelRight ? '✓' : '✗'} ${c.model.nameTh || c.model.label} (${Math.round(c.model.confidence * 100)}%${c.trusted ? '' : ' ไม่มั่นใจ'}) | ${c.geminiRight ? '✓' : '✗'} ${c.geminiName} |`),
    ] : []),
  ].join('\n');
}

const SOURCE_NAMES = { gemini: 'Gemini', own: 'โมเดลเรา', vote: '**ผลโหวตรวม**' };
const CASE_NAMES = {
  agree: 'Gemini ตรงกับโมเดลเรา', disagree: 'Gemini ขัดกับโมเดลเรา', unsure: 'Gemini ไม่มั่นใจ',
  'no-food-match': 'ชื่อไม่ตรงกับฐานข้อมูล', 'gemini-only': 'โมเดลเราไม่รู้จัก แต่ Gemini มั่นใจ', 'several-dishes': 'หลายจานในรูป',
};

/** The part about several models working together; empty when that test wasn't on. */
function formatTeam(team) {
  if (!team.photos) return '';
  const share = (n, of) => (of ? `${n}/${of} (${Math.round((n / of) * 100)}%)` : '-');
  const median = (list) => (list.length ? `${(list.sort((a, b) => a - b)[Math.floor(list.length / 2)] / 1000).toFixed(1)} วินาที` : '-');
  const order = ['vote', 'gemini', 'own'];
  const names = [...order.filter((name) => team.sources[name]), ...Object.keys(team.sources).filter((name) => !order.includes(name))];
  return [
    '', '## ทุกโมเดลทำงานร่วมกัน', '',
    '| โมเดล | ตอบถูก | เวลา (ค่ากลาง) | เรียกไม่สำเร็จ |', '| --- | ---: | ---: | ---: |',
    ...names.map((name) => {
      const row = team.sources[name];
      return `| ${SOURCE_NAMES[name] || name} | ${share(row.right, row.answers)} | ${median(row.latencies)} | ${team.failures[name] || 0} |`;
    }),
    '', '| เคส | รูป | Gemini ถูก | โหวตรวมถูก |', '| --- | ---: | ---: | ---: |',
    ...Object.entries(team.cases).map(([name, row]) => `| ${CASE_NAMES[name] || name} | ${row.photos} | ${share(row.gemini, row.photos)} | ${share(row.vote, row.photos)} |`),
    ...(team.auto.photos ? ['', `ถ้าใช้โหมด auto กับรูปเดียวกัน: ถูก ${share(team.auto.right, team.auto.photos)} และเรียก API เสริม ${team.auto.calls} ครั้ง แทน ${team.auto.allCalls} ครั้ง`] : []),
  ].join('\n');
}

async function main(argv = process.argv.slice(2)) {
  const flag = argv.indexOf('--days');
  const days = flag === -1 ? 30 : Number(argv[flag + 1]);
  if (!Number.isInteger(days) || days < 1) throw new Error('--days needs a whole number of 1 or more');
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: process.env.MONGODB_DB_NAME || 'caltrack',
    serverSelectionTimeoutMS: 10000,
  });
  try {
    const { scans, logs } = await loadScans(mongoose.connection.db, new Date(Date.now() - days * 24 * 60 * 60 * 1000));
    if (!scans.length) return console.log('ยังไม่มีผลทดสอบเบื้องหลัง ตรวจว่าเปิด ml/serve.py และตั้ง SHADOW_SCAN_URL แล้ว');
    console.log(formatReport(summarizeShadowScans(scans, logs, knownFoodIds()), days));
    return console.log(formatTeam(summarizeTeam(scans, logs)));
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Report failed:', error.message);
    process.exit(1);
  });
}

module.exports = { formatReport, formatTeam, knownFoodIds, loadScans };
