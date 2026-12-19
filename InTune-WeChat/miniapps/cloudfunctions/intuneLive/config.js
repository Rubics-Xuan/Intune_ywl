const events = {
  off26: {
    id: 'off26', title: '下班快乐', feeFen: 14900, capacity: 30,
    start: Date.parse('2026-12-25T18:00:00+08:00'), end: Date.parse('2026-12-25T21:00:00+08:00'),
    tables: ['窗边 01 桌', '唱片 02 桌', '长廊 03 桌', '吧台 04 桌'],
    perks: [
      { kind: 'welcome', name: '到店礼', item: '指定饮品一杯' },
      { kind: 'bingo', name: 'Bingo 礼', item: '第二杯指定饮品' },
      { kind: 'plus', name: 'Plus 大奖', item: 'Plus 大奖 · 双人同行券' }
    ]
  },
  tea26: {
    id: 'tea26', title: '茶间漫游', feeFen: 19900, capacity: 12,
    start: Date.parse('2026-12-26T15:00:00+08:00'), end: Date.parse('2026-12-26T18:00:00+08:00'),
    tables: ['听雨 01 桌', '临窗 02 桌', '望湖 03 桌'],
    perks: [
      { kind: 'welcome', name: '到店礼', item: '当季茶点一碟' },
      { kind: 'bingo', name: 'Bingo 礼', item: '随行茶包一份' },
      { kind: 'plus', name: 'Plus 大奖', item: 'Plus 茶礼一份' }
    ]
  },
  bar26: {
    id: 'bar26', title: '年末下班酒局', feeFen: 1990, capacity: 30,
    start: Date.parse('2026-12-25T19:30:00+08:00'), end: Date.parse('2026-12-25T23:00:00+08:00'),
    tables: ['唱片架 A 区', '吧台 B 区'], perks: []
  },
  spa26: {
    id: 'spa26', title: '泡汤放空局', feeFen: 39900, capacity: 14,
    start: Date.parse('2026-12-26T15:00:00+08:00'), end: Date.parse('2026-12-26T21:00:00+08:00'),
    tables: ['休息区茶桌'], perks: []
  }
}
const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
const enums = {
  intent: ['', 'serious', 'spark', 'friend'],
  energy: ['', 'go', 'vibe', 'home'],
  pace: ['', 'direct', 'slow', 'flow', 'banter', 'deep', 'action'],
  follow: ['', 'direct2', 'warm', 'offline', 'daily', 'humor', 'listen', 'plan', 'host', 'hype'],
  gender: ['', '女', '男', '其他'],
  mbti: ' INFP ENFP INTJ ENTP INFJ ENFJ ISTJ ESTJ ISFJ ESFJ ISTP ESTP ISFP ESFP'.split(' '),
  sign: ' 白羊 金牛 双子 巨蟹 狮子 处女 天秤 天蝎 射手 摩羯 水瓶 双鱼'.split(' '),
  want: ' 看展 徒步 探店 换歌单 聊AI 约咖啡'.split(' '),
  topics: ['摄影', '科技', '音乐', '旅行', '阅读', '散步', '咖啡', '创作']
}
function winning(marks) { return lines.findIndex(l => l.every(i => marks.includes(i))) }
function codeOf(seed) {
  let h = 0
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) % 9000
  return String(1000 + h)
}
module.exports = { events, lines, enums, winning, codeOf }
