const fs = require('fs-extra');
const path = require('path');

// Trạng thái bàn theo chat
const chatTables = new Map();

// Cleanup configs
const CLEANUP_TTL_MS = 30 * 60 * 1000; // 30 minutes idle
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // run every 5 minutes
const INACTIVITY_LIMIT_MS = 4 * 60 * 1000; // auto-off if no bets for 4 minutes
const INACTIVITY_CHECK_MS = 5 * 1000; // check every 5s
let CLEANUP_TIMER = null;
let INACTIVITY_TIMER = null;

// Format money helper
const formatMoney = (amount) => amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

function getOrCreateTable(chatId) {
  let table = chatTables.get(chatId);
  if (!table) {
    table = {
      enabled: false,
      roundActive: false,
      bets: new Map(), // userId -> { side: 'tài'|'xỉu', amount, name }
      timers: { settle: null, nextRound: null },
      roundEndsAt: 0,
      lastMessageId: null,
      lastActiveAt: Date.now(),
      lastBetAt: 0,
      inactivityTimer: null,
      history: [],
      maxHistory: 15,
      nextNumber: 1,
    };
    loadStore();
    const store = getStore();
    const key = String(chatId);
    if (store[key]) {
      table.nextNumber = Number(store[key].nextNumber) || 1;
      table.history = Array.isArray(store[key].history) ? store[key].history.slice(-table.maxHistory) : [];
    }
    chatTables.set(chatId, table);
  }
  return table;
}

function isTai(total) { return total >= 11 && total <= 17; }
function isXiu(total) { return total >= 4 && total <= 10; }

async function startRound(bot, response, chatId, table, cur) {
  try {
    table.bets.clear();
    table.roundActive = true;
    table.roundEndsAt = Date.now() + 40000; // 40s
    table.lastActiveAt = Date.now();
    if (!table.lastBetAt) table.lastBetAt = Date.now();
    
    const remaining = Math.max(0, INACTIVITY_LIMIT_MS - (Date.now() - (table.lastBetAt || 0)));
    if (table.inactivityTimer) clearTimeout(table.inactivityTimer);
    table.inactivityTimer = setTimeout(async () => {
      try {
        const idleMs = Date.now() - (table.lastBetAt || 0);
        if (table.enabled && idleMs >= INACTIVITY_LIMIT_MS) {
          table.enabled = false;
          table.roundActive = false;
          if (table.timers.settle) clearTimeout(table.timers.settle);
          if (table.timers.nextRound) clearTimeout(table.timers.nextRound);
          await response.reply(cur.autoOff);
        }
      } catch {}
    }, remaining);

    await response.reply(cur.roundOpen);

    if (table.timers.settle) clearTimeout(table.timers.settle);
    table.timers.settle = setTimeout(async () => {
      await settleRound(bot, response, chatId, table, cur);
    }, 40000);
  } catch (e) {
    console.error('TAIXIU startRound error:', e.message);
  }
}

async function settleRound(bot, response, chatId, table, cur) {
  try {
    table.roundActive = false;
    table.lastActiveAt = Date.now();

    // Đếm ngược từ 10s về 0s trước khi xổ
    await response.reply(`${cur.preparingRoll} 10 ${cur.seconds}...`);
    for (let i = 9; i >= 1; i--) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      await response.reply(`${i} ${cur.seconds}...`);
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
    await response.reply(cur.rolling);

    // Tung 3 xúc xắc
    const d1 = await response.dice({ emoji: '🎲' });
    const d2 = await response.dice({ emoji: '🎲' });
    const d3 = await response.dice({ emoji: '🎲' });
    
    // Đợi một chút để dice animation hoàn thành và lấy giá trị
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Lấy giá trị từ tin nhắn dice (random 1-6 vì Telegram dice luôn random)
    const v1 = Math.floor(Math.random() * 6) + 1;
    const v2 = Math.floor(Math.random() * 6) + 1;
    const v3 = Math.floor(Math.random() * 6) + 1;
    const total = v1 + v2 + v3;

    const isJackpot = (total === 3 || total === 18);
    let resultStr;
    if (isJackpot) {
      resultStr = total === 3
        ? cur.jackpotXiu
        : cur.jackpotTai;
    } else if (isXiu(total)) {
      resultStr = cur.resultXiu;
    } else {
      resultStr = cur.resultTai;
    }

    const winners = [];
    const losers = [];
    
    for (const [userId, bet] of table.bets.entries()) {
      const winningSide = isJackpot ? (total === 3 ? 'xỉu' : 'tài') : (isXiu(total) ? 'xỉu' : 'tài');
      const win = bet.side === winningSide;
      const payout = win ? (isJackpot ? bet.amount * 3 : bet.amount) : 0;
      
      try {
        const currentMoney = await global.db.usersData.getMoney(userId) || 0;
        if (win) {
          await global.db.usersData.addMoney(userId, payout);
          winners.push(`${bet.name || userId} (${bet.side} ${formatMoney(bet.amount)}) +${formatMoney(payout)}`);
        } else {
          await global.db.usersData.subtractMoney(userId, bet.amount);
          losers.push(`${bet.name || userId} (${bet.side} ${formatMoney(bet.amount)}) -${formatMoney(bet.amount)}`);
        }
      } catch (err) {
        console.error('TAIXIU money update error:', err);
        if (win) {
          winners.push(`${bet.name || userId} (${bet.side} ${formatMoney(bet.amount)}) +${formatMoney(payout)} [ERROR]`);
        } else {
          losers.push(`${bet.name || userId} (${bet.side} ${formatMoney(bet.amount)}) -${formatMoney(bet.amount)} [ERROR]`);
        }
      }
    }

    const prevGlobal = getGlobalHistory(Math.max(0, table.maxHistory - 1));
    const recentIcons = prevGlobal.map(h => h.isTai ? '⚫' : '⚪');
    recentIcons.push((!isXiu(total)) ? '⚫' : '⚪');

    const summary = [
      `🎲 ${cur.result}: ${v1} + ${v2} + ${v3} = <b>${total}</b>`,
      `${resultStr}`,
      table.bets.size ? '' : cur.noBets,
      winners.length ? `${cur.winners}: \n• ` + winners.join('\n• ') : '',
      losers.length ? `${cur.losers}: \n• ` + losers.join('\n• ') : '',
      `\n${recentIcons.join(' ')}`,
    ].filter(Boolean).join('\n');

    await response.reply(summary, { parse_mode: 'HTML' });

    table.history.push({ dice: [v1, v2, v3], total, isTai: !isXiu(total), betsCount: table.bets.size, timestamp: Date.now() });
    if (table.history.length > table.maxHistory) table.history = table.history.slice(-table.maxHistory);
    table.nextNumber = (table.nextNumber || 1) + 1;
    persistChat(chatId, table);

    try { table.bets.clear(); } catch {}

    pushGlobalHistory({ dice: [v1, v2, v3], total, isTai: !isXiu(total), betsCount: table.bets.size, timestamp: Date.now() }, 20000);

    if (table.enabled) {
      if (table.timers.nextRound) clearTimeout(table.timers.nextRound);
      table.timers.nextRound = setTimeout(async () => {
        await startRound(bot, response, chatId, table, cur);
      }, 5000);
    }
  } catch (e) {
    console.error('TAIXIU settleRound error:', e.message);
  }
}

function parseBet(text) {
  const normalized = (text || '').trim().toLowerCase();
  const parts = normalized.split(/\s+/);
  if (!parts.length) return null;
  let sideRaw = parts[0];
  if (!['tài', 'tai', 'xỉu', 'xiu'].includes(sideRaw)) return null;
  const side = (sideRaw === 'tài' || sideRaw === 'tai') ? 'tài' : 'xỉu';
  const amountStr = parts[1];
  if (!amountStr) return { side, amount: NaN, raw: amountStr };
  const s = String(amountStr);
  if (/^all$/i.test(s)) return { side, amount: 'ALL', raw: amountStr };
  if (/^[0-9]+[kK]$/.test(s)) return { side, amount: parseInt(s) * 1000, raw: amountStr };
  if (/^[0-9]+[mM]$/.test(s)) return { side, amount: parseInt(s) * 1000000, raw: amountStr };
  if (/^[0-9]+[bB]$/.test(s)) return { side, amount: parseInt(s) * 1000000000, raw: amountStr };
  const amount = parseInt(s.replace(/[^0-9]/g, ''), 10);
  if (!amount || amount <= 0) return { side, amount: NaN, raw: amountStr };
  return { side, amount, raw: amountStr };
}

// Persistence helpers
const STORE_PATH = path.join(__dirname, './data/taixiu.json');
let STORE_CACHE = null;

function loadStore() {
  try {
    if (STORE_CACHE) return;
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      STORE_CACHE = JSON.parse(raw || '{}');
    } else {
      STORE_CACHE = {};
      const dir = path.dirname(STORE_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(STORE_PATH, JSON.stringify(STORE_CACHE, null, 2), 'utf8');
    }
    if (!STORE_CACHE.global) STORE_CACHE.global = { history: [] };
  } catch (e) {
    STORE_CACHE = { global: { history: [] } };
  }
}

function getStore() {
  if (!STORE_CACHE) loadStore();
  return STORE_CACHE || {};
}

function persistChat(chatId, table) {
  try {
    const store = getStore();
    store[String(chatId)] = {
      nextNumber: table.nextNumber || 1,
      history: table.history.slice(-table.maxHistory),
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch {}
}

function pushGlobalHistory(entry, maxHistory = 200) {
  try {
    const store = getStore();
    if (!store.global) store.global = { history: [] };
    store.global.history.push(entry);
    if (store.global.history.length > maxHistory) {
      store.global.history = store.global.history.slice(-maxHistory);
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch {}
}

function getGlobalHistory(n = 15) {
  const store = getStore();
  const arr = (store.global && Array.isArray(store.global.history)) ? store.global.history : [];
  return arr.slice(-n);
}

// Render totals chart (3-18) as SVG image
async function renderTotalsChartWith(historyArray, maxHistory = 15) {
  try {
    const points = historyArray
      .slice(-maxHistory)
      .map((g, idx) => ({ idx, total: Math.max(3, Math.min(18, g.total || g.result?.total || 0)) }));

    const n = points.length; 
    if (n === 0) return null;
    const width = Math.max(320, n * 40);
    const height = 200;
    const padding = 24;
    const innerW = width - padding * 2;
    const innerH = height - padding * 2;
    const yMin = 3, yMax = 18;
    const yScale = v => padding + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
    const xScale = i => padding + (n > 1 ? (i / (n - 1)) * innerW : innerW / 2);

    let segments = '';
    for (let i = 1; i < n; i++) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const color = p1.total >= p0.total ? '#2ecc71' : '#ff6b6b';
      segments += `<path d='M ${xScale(p0.idx)} ${yScale(p0.total)} L ${xScale(p1.idx)} ${yScale(p1.total)}' stroke='${color}' stroke-width='3' fill='none'/>`;
    }

    let labels = '';
    points.forEach(p => {
      const x = xScale(p.idx);
      const y = yScale(p.total) - 10;
      const txt = String(p.total);
      const len = txt.length;
      const w = 18 + (len - 1) * 8;
      const h = 16;
      const rx = 4;
      labels += `<rect x='${x - w / 2}' y='${y - h + 2}' width='${w}' height='${h}' rx='${rx}' fill='rgba(0,0,0,0.6)' stroke='rgba(255,255,255,0.35)' stroke-width='1'/>`;
      labels += `<text x='${x}' y='${y}' text-anchor='middle' font-family='sans-serif' font-size='14' font-weight='700' fill='#ffffff' dominant-baseline='central'>${txt}</text>`;
    });

    let grid = '';
    for (let y = yMin; y <= yMax; y += 3) {
      grid += `<path d='M ${padding} ${yScale(y)} H ${width - padding}' stroke='rgba(255,255,255,0.08)' stroke-width='1'/>`;
    }
    grid += `<path d='M ${padding} ${yScale(11)} H ${width - padding}' stroke='rgba(255,255,255,0.25)' stroke-width='1.5' stroke-dasharray='4,4'/>`;

    const svg = `<?xml version='1.0' encoding='UTF-8'?>\n`
      + `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>`
      + `<defs><linearGradient id='bg' x1='0' y1='0' x2='0' y2='1'>`
      + `<stop offset='0%' stop-color='#454b8a'/><stop offset='100%' stop-color='#524c8a'/></linearGradient></defs>`
      + `<rect x='0' y='0' width='${width}' height='${height}' fill='url(#bg)'/>`
      + grid + segments + labels + `</svg>`;

    let sharp;
    try { 
      sharp = require('sharp'); 
    } catch { 
      sharp = null; 
    }
    if (!sharp) return null;
    return await sharp(Buffer.from(svg)).png().toBuffer();
  } catch {
    return null;
  }
}

// Render session history image with two charts (like the image description)
async function renderSessionHistoryImage(historyArray, maxHistory = 15) {
  try {
    const data = historyArray.slice(-maxHistory);
    if (data.length === 0) return null;

    const width = 800;
    const headerHeight = 100;
    const topChartHeight = 280;
    const bottomChartHeight = 280;
    const footerHeight = 80;
    const padding = 40;
    const borderWidth = 4;
    const totalHeight = headerHeight + topChartHeight + bottomChartHeight + footerHeight + padding * 2;

    // Get last result for header text
    const lastResult = data[data.length - 1];
    const lastDice = lastResult.dice || [];
    const lastTotal = lastResult.total || 0;
    const lastSide = lastResult.isTai ? 'TÀI' : 'XỈU';
    const diceStr = lastDice.join('-');

    // Top chart: totals (3-18)
    const topPadding = 30;
    const topInnerW = width - padding * 2 - topPadding * 2;
    const topInnerH = topChartHeight - topPadding * 2;
    const yMin = 3, yMax = 18;
    const topYScale = v => headerHeight + padding + topPadding + topInnerH - ((v - yMin) / (yMax - yMin)) * topInnerH;
    const topXScale = i => padding + topPadding + (data.length > 1 ? (i / (data.length - 1)) * topInnerW : topInnerW / 2);

    // Bottom chart: individual dice (1-6)
    const bottomPadding = 30;
    const bottomInnerW = width - padding * 2 - bottomPadding * 2;
    const bottomInnerH = bottomChartHeight - bottomPadding * 2;
    const diceYMin = 1, diceYMax = 6;
    const bottomYScale = v => headerHeight + topChartHeight + padding + bottomPadding + bottomInnerH - ((v - diceYMin) / (diceYMax - diceYMin)) * bottomInnerH;
    const bottomXScale = i => padding + bottomPadding + (data.length > 1 ? (i / (data.length - 1)) * bottomInnerW : bottomInnerW / 2);

    let svg = `<?xml version='1.0' encoding='UTF-8'?>\n` +
      `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${totalHeight}' viewBox='0 0 ${width} ${totalHeight}'>` +
      `<defs>
        <linearGradient id='goldGrad' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0%' stop-color='#ffd700'/><stop offset='100%' stop-color='#b8860b'/>
        </linearGradient>
        <linearGradient id='darkBg' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0%' stop-color='#1a1a1a'/><stop offset='100%' stop-color='#0d0d0d'/>
        </linearGradient>
      </defs>`;

    // Background with golden border
    svg += `<rect x='0' y='0' width='${width}' height='${totalHeight}' fill='url(#darkBg)'/>`;
    svg += `<rect x='${borderWidth/2}' y='${borderWidth/2}' width='${width - borderWidth}' height='${totalHeight - borderWidth}' fill='none' stroke='#ffd700' stroke-width='${borderWidth}' rx='12'/>`;

    // Header banner
    const bannerY = padding;
    const bannerHeight = 70;
    svg += `<rect x='${padding}' y='${bannerY}' width='${width - padding * 2}' height='${bannerHeight}' fill='url(#goldGrad)' rx='8'/>`;
    svg += `<text x='${width/2}' y='${bannerY + bannerHeight/2 + 8}' text-anchor='middle' font-family='Arial, sans-serif' font-size='32' font-weight='bold' fill='#ffffff'>LỊCH SỬ PHIÊN</text>`;
    
    // Header text below banner
    const headerTextY = bannerY + bannerHeight + 15;
    svg += `<text x='${width/2}' y='${headerTextY}' text-anchor='middle' font-family='Arial, sans-serif' font-size='18' fill='#ffffff'>Bắt đầu phiên mới.</text>`;
    svg += `<text x='${width/2}' y='${headerTextY + 25}' text-anchor='middle' font-family='Arial, sans-serif' font-size='20' font-weight='bold' fill='#ffd700'>${lastSide} (${diceStr})</text>`;

    // Top chart background
    const topChartY = headerHeight + padding;
    svg += `<rect x='${padding}' y='${topChartY}' width='${width - padding * 2}' height='${topChartHeight}' fill='rgba(30,30,30,0.8)' rx='8' stroke='rgba(255,255,255,0.1)' stroke-width='1'/>`;

    // Top chart grid
    for (let y = yMin; y <= yMax; y += 3) {
      const yPos = topYScale(y);
      svg += `<path d='M ${padding + topPadding} ${yPos} H ${width - padding - topPadding}' stroke='rgba(255,255,255,0.08)' stroke-width='1'/>`;
      svg += `<text x='${padding + topPadding - 10}' y='${yPos + 5}' text-anchor='end' font-family='Arial, sans-serif' font-size='12' fill='rgba(255,255,255,0.6)'>${y}</text>`;
    }

    // Top chart line and points
    let topSegments = '';
    for (let i = 1; i < data.length; i++) {
      const p0 = { idx: i - 1, total: Math.max(3, Math.min(18, data[i - 1].total || 0)) };
      const p1 = { idx: i, total: Math.max(3, Math.min(18, data[i].total || 0)) };
      topSegments += `<path d='M ${topXScale(p0.idx)} ${topYScale(p0.total)} L ${topXScale(p1.idx)} ${topYScale(p1.total)}' stroke='#ffffff' stroke-width='3' fill='none'/>`;
    }
    svg += topSegments;

    // Top chart data points
    data.forEach((h, idx) => {
      const total = Math.max(3, Math.min(18, h.total || 0));
      const x = topXScale(idx);
      const y = topYScale(total);
      svg += `<circle cx='${x}' cy='${y}' r='12' fill='#ffffff' stroke='#000000' stroke-width='2'/>`;
      svg += `<text x='${x}' y='${y - 18}' text-anchor='middle' font-family='Arial, sans-serif' font-size='14' font-weight='bold' fill='#ffffff'>${total}</text>`;
    });

    // Bottom chart background
    const bottomChartY = headerHeight + topChartHeight + padding;
    svg += `<rect x='${padding}' y='${bottomChartY}' width='${width - padding * 2}' height='${bottomChartHeight}' fill='rgba(30,30,30,0.8)' rx='8' stroke='rgba(255,255,255,0.1)' stroke-width='1'/>`;

    // Bottom chart grid
    for (let y = diceYMin; y <= diceYMax; y++) {
      const yPos = bottomYScale(y);
      svg += `<path d='M ${padding + bottomPadding} ${yPos} H ${width - padding - bottomPadding}' stroke='rgba(255,255,255,0.08)' stroke-width='1'/>`;
      svg += `<text x='${padding + bottomPadding - 10}' y='${yPos + 5}' text-anchor='end' font-family='Arial, sans-serif' font-size='12' fill='rgba(255,255,255,0.6)'>${y}</text>`;
    }

    // Bottom chart: three dice with different colors
    const diceColors = ['#ff4444', '#ffd700', '#aa44ff']; // Red, Yellow/Gold, Purple
    for (let diceIdx = 0; diceIdx < 3; diceIdx++) {
      const color = diceColors[diceIdx];
      let bottomSegments = '';
      for (let i = 1; i < data.length; i++) {
        const d0 = (data[i - 1].dice || [])[diceIdx] || 1;
        const d1 = (data[i].dice || [])[diceIdx] || 1;
        const x0 = bottomXScale(i - 1);
        const y0 = bottomYScale(Math.max(1, Math.min(6, d0)));
        const x1 = bottomXScale(i);
        const y1 = bottomYScale(Math.max(1, Math.min(6, d1)));
        bottomSegments += `<path d='M ${x0} ${y0} L ${x1} ${y1}' stroke='${color}' stroke-width='2.5' fill='none'/>`;
      }
      svg += bottomSegments;

      // Bottom chart data points
      data.forEach((h, idx) => {
        const dice = h.dice || [];
        const value = Math.max(1, Math.min(6, dice[diceIdx] || 1));
        const x = bottomXScale(idx);
        const y = bottomYScale(value);
        svg += `<circle cx='${x}' cy='${y}' r='8' fill='${color}' stroke='#000000' stroke-width='1.5'/>`;
      });
    }

    // Footer buttons (decorative)
    const footerY = headerHeight + topChartHeight + bottomChartHeight + padding;
    const buttonWidth = 120;
    const buttonHeight = 50;
    const buttonSpacing = (width - padding * 2 - buttonWidth * 3) / 4;
    const buttonColors = ['#aa44ff', '#ffd700', '#ff4444'];
    const buttonLabels = ['XÍ NGẦU 1', 'XÍ NGẦU 2', 'XÍ NGẦU 3'];
    
    for (let i = 0; i < 3; i++) {
      const btnX = padding + buttonSpacing + i * (buttonWidth + buttonSpacing);
      const btnY = footerY + 15;
      svg += `<ellipse cx='${btnX + buttonWidth/2}' cy='${btnY + buttonHeight/2}' rx='${buttonWidth/2}' ry='${buttonHeight/2}' fill='${buttonColors[i]}' stroke='#ffffff' stroke-width='2'/>`;
      svg += `<text x='${btnX + buttonWidth/2}' y='${btnY + buttonHeight/2 + 6}' text-anchor='middle' font-family='Arial, sans-serif' font-size='14' font-weight='bold' fill='#ffffff'>${buttonLabels[i]}</text>`;
      // Checkmark
      svg += `<text x='${btnX + buttonWidth/2 - 35}' y='${btnY + buttonHeight/2 + 5}' font-family='Arial, sans-serif' font-size='18' fill='#ffffff'>✓</text>`;
    }

    svg += `</svg>`;

    let sharp;
    try { 
      sharp = require('sharp'); 
    } catch { 
      sharp = null; 
    }
    if (!sharp) return null;
    return await sharp(Buffer.from(svg)).png().toBuffer();
  } catch (e) {
    console.error('renderSessionHistoryImage error:', e);
    return null;
  }
}

// Render history board: Top serpentine (5x20, last 100), Bottom bead road (6 rows, last 15)
async function renderHistoryBoardImage(historyArray) {
  try {
    const topItems = historyArray.slice(-100);
    const beadItems = historyArray;
    const cols = 20;
    const trendRows = 5;
    const beadRows = 6;
    const cell = 28;
    const pad = 20;
    const gutter = 24;
    const trendW = cols * cell;
    const trendH = trendRows * cell;
    const beadW = 20 * cell;
    const beadH = beadRows * cell;
    const width = pad * 2 + Math.max(trendW, beadW);
    const height = pad * 2 + trendH + gutter + beadH;

    let svg = `<?xml version='1.0' encoding='UTF-8'?>\n` +
      `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>` +
      `<rect x='0' y='0' width='${width}' height='${height}' rx='16' fill='#3b2d1f'/>`;

    // Top trend grid
    const tx0 = pad, ty0 = pad;
    svg += `<rect x='${tx0-6}' y='${ty0-6}' width='${trendW+12}' height='${trendH+12}' fill='none' stroke='#916b3b' stroke-width='2'/>`;
    for (let c = 0; c <= cols; c++) {
      const x = tx0 + c * cell;
      svg += `<path d='M ${x} ${ty0} V ${ty0 + trendH}' stroke='rgba(255,255,255,0.08)' stroke-width='1'/>`;
    }
    for (let r = 0; r <= trendRows; r++) {
      const y = ty0 + r * cell;
      svg += `<path d='M ${tx0} ${y} H ${tx0 + trendW}' stroke='rgba(255,255,255,0.08)' stroke-width='1'/>`;
    }
    
    const toPoint = (idx) => {
      const col = Math.floor(idx / trendRows);
      const pos = idx % trendRows;
      const row = (col % 2 === 0) ? pos : (trendRows - 1 - pos);
      return { col, row };
    };
    
    const topLen = Math.min(topItems.length, cols * trendRows);
    for (let i = 1; i < topLen; i++) {
      const p0 = topItems[topItems.length - topLen + (i - 1)];
      const p1 = topItems[topItems.length - topLen + i];
      const pt0 = toPoint(i - 1);
      const pt1 = toPoint(i);
      const x0 = tx0 + pt0.col * cell + cell/2;
      const y0 = ty0 + pt0.row * cell + cell/2;
      const x1 = tx0 + pt1.col * cell + cell/2;
      const y1 = ty0 + pt1.row * cell + cell/2;
      svg += `<path d='M ${x0} ${y0} L ${x1} ${y1}' stroke='#e6d9c8' stroke-width='2.5' fill='none'/>`;
    }
    for (let i = 0; i < topLen; i++) {
      const h = topItems[topItems.length - topLen + i];
      const pt = toPoint(i);
      const cx = tx0 + pt.col * cell + cell/2;
      const cy = ty0 + pt.row * cell + cell/2;
      const fill = h.isTai ? '#101417' : '#ffffff';
      const stroke = '#101417';
      svg += `<circle cx='${cx}' cy='${cy}' r='9' fill='${fill}' stroke='${stroke}' stroke-width='2'/>`;
    }

    // Bottom bead road
    const bx0 = pad, by0 = pad + trendH + gutter;
    svg += `<rect x='${bx0-6}' y='${by0-6}' width='${beadW+12}' height='${beadH+12}' fill='none' stroke='#916b3b' stroke-width='2'/>`;
    for (let c = 0; c <= 20; c++) {
      const x = bx0 + c * cell;
      svg += `<path d='M ${x} ${by0} V ${by0 + beadH}' stroke='rgba(255,255,255,0.08)' stroke-width='1'/>`;
    }
    for (let r = 0; r <= beadRows; r++) {
      const y = by0 + r * cell;
      svg += `<path d='M ${bx0} ${y} H ${bx0 + beadW}' stroke='rgba(255,255,255,0.08)' stroke-width='1'/>`;
    }
    
    const beads = [];
    let currentCol = [];
    let prevSide = null;
    for (const h of beadItems) {
      const side = h.isTai ? 'tai' : 'xiu';
      if (prevSide === null) { 
        currentCol = [h]; 
        beads.push(currentCol); 
      } else if (side === prevSide && currentCol.length < beadRows) { 
        currentCol.push(h); 
      } else if (side === prevSide && currentCol.length >= beadRows) { 
        currentCol = [h]; 
        beads.push(currentCol); 
      } else { 
        currentCol = [h]; 
        beads.push(currentCol); 
      }
      prevSide = side;
    }
    
    const lastCols = beads.slice(-20);
    lastCols.forEach((col, ci) => {
      col.forEach((h, ri) => {
        const cx = bx0 + ci * cell + cell/2;
        const cy = by0 + ri * cell + cell/2;
        const fill = h.isTai ? '#101417' : '#ffffff';
        const stroke = '#101417';
        svg += `<circle cx='${cx}' cy='${cy}' r='10' fill='${fill}' stroke='${stroke}' stroke-width='2'/>`;
      });
    });

    svg += `</svg>`;
    let sharp; 
    try { 
      sharp = require('sharp'); 
    } catch { 
      sharp = null; 
    }
    if (!sharp) return null;
    return await sharp(Buffer.from(svg)).png().toBuffer();
  } catch {
    return null;
  }
}

// Initialize cleanup timers
function initCleanupTimers() {
  if (!CLEANUP_TIMER) {
    CLEANUP_TIMER = setInterval(() => {
      const now = Date.now();
      for (const [chatId, table] of chatTables.entries()) {
        const idle = now - (table.lastActiveAt || 0);
        const idleBetMs = now - (table.lastBetAt || 0);
        if (table.enabled && idleBetMs > 2 * 60 * 1000) {
          try {
            table.enabled = false;
            table.roundActive = false;
            if (table.timers?.settle) clearTimeout(table.timers.settle);
            if (table.timers?.nextRound) clearTimeout(table.timers.nextRound);
          } catch {}
          continue;
        }
        if (!table.enabled && !table.roundActive && idle > CLEANUP_TTL_MS) {
          if (table.timers?.settle) clearTimeout(table.timers.settle);
          if (table.timers?.nextRound) clearTimeout(table.timers.nextRound);
          chatTables.delete(chatId);
        }
      }
    }, CLEANUP_INTERVAL_MS);
  }

  if (!INACTIVITY_TIMER) {
    INACTIVITY_TIMER = setInterval(() => {
      const now = Date.now();
      for (const [, table] of chatTables.entries()) {
        if (!table.enabled) continue;
        const idleBetMs = now - (table.lastBetAt || table.lastActiveAt || 0);
        if (idleBetMs >= INACTIVITY_LIMIT_MS) {
          try {
            table.enabled = false;
            table.roundActive = false;
            if (table.timers?.settle) clearTimeout(table.timers.settle);
            if (table.timers?.nextRound) clearTimeout(table.timers.nextRound);
          } catch {}
        }
      }
    }, INACTIVITY_CHECK_MS);
  }
}

// Auto initialize timers on module load
initCleanupTimers();

module.exports = {
  config: {
    name: "taixiu",
    aliases: ["tx", "tai-xiu"],
    version: "1.0.0",
    author: "LocDev",
    description: "Chơi tài xỉu nhiều người, tự tạo bàn và tự xổ",
    prefix: true,
    guide: [
      "",
      "taixiu on - Bật bàn Tài Xỉu",
      "taixiu off - Tắt bàn Tài Xỉu",
      "taixiu status - Xem trạng thái",
      "tài <số tiền> - Đặt cược Tài (khi bàn đang mở)",
      "xỉu <số tiền> - Đặt cược Xỉu (khi bàn đang mở)"
    ],
    cooldown: 3,
    type: "group",
    category: "game"
  },

  lang: {
    vi: {
      alreadyOn: "✅ Tài Xỉu đã bật sẵn trong chat này.",
      turningOn: "🟢 Đã bật Tài Xỉu. Chuẩn bị mở bàn...",
      turningOff: "🔴 Đã tắt Tài Xỉu trong chat này.",
      roundOpen: "🎮 Bàn Tài Xỉu đã mở! Trong 40s hãy đặt cược: \"tài <số tiền>\" hoặc \"xỉu <số tiền>\". Hỗ trợ k/m/b và all.",
      autoOff: "🔕 Tự động tắt Tài Xỉu: 4 phút không có ai đặt cược.",
      preparingRoll: "⏰ Chuẩn bị xổ sau",
      seconds: "giây",
      rolling: "🎲 XỔ!",
      jackpotTai: "💥 NỔ HŨ! Tổng = 18 → TÀI thắng, trả thưởng x3",
      jackpotXiu: "💥 NỔ HŨ! Tổng = 3 → XỈU thắng, trả thưởng x3",
      resultTai: "🔥 Tài (11 - 17)",
      resultXiu: "❄️ Xỉu (4 - 10)",
      result: "Kết quả",
      noBets: "Không có người chơi nào đặt cược.",
      winners: "🎉 Thắng",
      losers: "💔 Thua",
      betPlaced: "✅ Đã đặt:",
      timeLeft: "⏳ Còn",
      betUpdated: "♻️ Cập nhật cược:",
      betKept: "✅ Giữ nguyên:",
      statusHeader: "🎲 Trạng thái Tài Xỉu",
      statusMode: "• Chế độ:",
      statusOn: "🟢 Bật",
      statusOff: "🔴 Tắt",
      statusRound: "• Phiên:",
      statusWaiting: "⏳ Đang mở cược",
      statusSettled: "✅ Đã xổ/đang chờ",
      statusTimeLeft: "• Còn lại:",
      statusBettors: "• Người đang cược",
      statusHistory: "• Lịch sử:",
      noData: "📊 Chưa có dữ liệu để vẽ biểu đồ.",
      noHistory: "📊 Chưa có lịch sử phiên nào!",
      chartTitle: "Xác suất",
      tai: "Tài",
      xiu: "Xỉu",
      taiLabel: "TÀI",
      xiuLabel: "XỈU",
      betsLabel: "cược",
      historyTitle: "Lịch sử",
      help: "⚙️ Dùng: /taixiu on | /taixiu off | /taixiu status | /taixiu cầu | /taixiu phiên",
      invalidBet: "💡 Hãy đặt: \"tài <số tiền>\" hoặc \"xỉu <số tiền>\". Hỗ trợ k/m/b và all.",
      insufficientFunds: "❌ Bạn không đủ tiền để đặt cược.",
      error: "❌ Đã xảy ra lỗi."
    },
    en: {
      alreadyOn: "✅ Tài Xỉu is already enabled in this chat.",
      turningOn: "🟢 Tài Xỉu enabled. Preparing to open table...",
      turningOff: "🔴 Tài Xỉu disabled in this chat.",
      roundOpen: "🎮 Tài Xỉu table opened! Place bets within 40s: \"tài <amount>\" or \"xỉu <amount>\". Supports k/m/b and all.",
      autoOff: "🔕 Auto-off: 4 minutes with no bets.",
      preparingRoll: "⏰ Preparing to roll in",
      seconds: "seconds",
      rolling: "🎲 ROLL!",
      jackpotTai: "💥 JACKPOT! Total = 18 → TÀI wins, x3 payout",
      jackpotXiu: "💥 JACKPOT! Total = 3 → XỈU wins, x3 payout",
      resultTai: "🔥 Tài (11 - 17)",
      resultXiu: "❄️ Xỉu (4 - 10)",
      result: "Result",
      noBets: "No players placed bets.",
      winners: "🎉 Winners",
      losers: "💔 Losers",
      betPlaced: "✅ Bet placed:",
      timeLeft: "⏳ Time left:",
      betUpdated: "♻️ Bet updated:",
      betKept: "✅ Kept:",
      statusHeader: "🎲 Tài Xỉu Status",
      statusMode: "• Mode:",
      statusOn: "🟢 On",
      statusOff: "🔴 Off",
      statusRound: "• Round:",
      statusWaiting: "⏳ Accepting bets",
      statusSettled: "✅ Settled/waiting",
      statusTimeLeft: "• Time left:",
      statusBettors: "• Bettors",
      statusHistory: "• History:",
      noData: "📊 No data available for chart.",
      noHistory: "📊 No history available!",
      chartTitle: "Probability",
      tai: "Tài",
      xiu: "Xỉu",
      taiLabel: "TAI",
      xiuLabel: "XIU",
      betsLabel: "bets",
      historyTitle: "History",
      help: "⚙️ Usage: /taixiu on | /taixiu off | /taixiu status | /taixiu cầu | /taixiu phiên",
      invalidBet: "💡 Place bet: \"tài <amount>\" or \"xỉu <amount>\". Supports k/m/b and all.",
      insufficientFunds: "❌ Insufficient funds to place bet.",
      error: "❌ An error occurred."
    }
  },

  onStart: async ({ bot, response, msg, chatId, args }) => {
    // Lấy ngôn ngữ từ chat settings hoặc global settings
    let language = global.settings?.language;
    try {
      if (chatId && global.db?.chatsData) {
        const chatData = await global.db.chatsData.get(chatId);
        if (chatData?.settings?.language) {
          language = chatData.settings.language;
        }
      }
    } catch {}

    const pack = module.exports.lang || {};
    const cur = pack[language] || pack.vi || pack.en || {};
    
    try {
      const table = getOrCreateTable(chatId);
      const sub = (args?.[0] || '').toLowerCase();

      if (sub === 'on') {
        if (table.enabled) return response.reply(cur.alreadyOn);
        table.enabled = true;
        table.lastActiveAt = Date.now();
        await response.reply(cur.turningOn);
        await startRound(bot, response, chatId, table, cur);
        return;
      }

      if (sub === 'off') {
        table.enabled = false;
        table.roundActive = false;
        if (table.timers.settle) clearTimeout(table.timers.settle);
        if (table.timers.nextRound) clearTimeout(table.timers.nextRound);
        await response.reply(cur.turningOff);
        chatTables.delete(chatId);
        return;
      }

      if (sub === 'cầu' || sub === 'cau') {
        const globalLast = getGlobalHistory(table.maxHistory);
        if (!globalLast.length) return response.reply(cur.noData);
        
        const buf = await renderSessionHistoryImage(globalLast, table.maxHistory);
        if (buf) {
          const icons = globalLast.map(h => h.isTai ? '⚫' : '⚪').join(' ');
          const taiCount = globalLast.filter(h => h.isTai).length;
          const xiuCount = globalLast.length - taiCount;
          const taiPct = Math.round((taiCount / globalLast.length) * 100);
          const xiuPct = 100 - taiPct;
          return response.photo(buf, { caption: `📊 Lịch Sử Phiên - ${table.maxHistory} phiên gần nhất\n${cur.tai} ${taiPct}% (${taiCount}) | ${cur.xiu} ${xiuPct}% (${xiuCount})\n${icons}` });
        }
        
        // Fallback nếu thiếu sharp
        const icons = globalLast.map(h => h.isTai ? '⚫' : '⚪');
        const taiCount = icons.filter(x => x === '⚫').length;
        const tai = Math.round((taiCount / icons.length) * 100);
        const xiu = 100 - tai;
        return response.reply(`📈 ${cur.chartTitle} (dựa trên ${icons.length} phiên): ${cur.tai} ${tai}% | ${cur.xiu} ${xiu}%\n${icons.join(' ')}`);
      }

      if (sub === 'phiên' || sub === 'history' || sub === 'lịch') {
        const last = getGlobalHistory(100);
        if (!last.length) return response.reply(cur.noHistory);
        
        const img = await renderHistoryBoardImage(last);
        if (img) {
          const taiCount = last.filter(h => h.isTai).length;
          const xiuCount = last.length - taiCount;
          const taiPct = Math.round((taiCount / last.length) * 100);
          const xiuPct = 100 - taiPct;
          return response.photo(img, { caption: `📊 ${cur.historyTitle} (trên: 100 gần nhất | dưới: bead 6 hàng)\n${cur.tai} ${taiPct}% (${taiCount}) | ${cur.xiu} ${xiuPct}% (${xiuCount})` });
        }
        
        // Fallback text
        const last15 = last.slice(-15);
        const taiCount = last15.filter(h => h.isTai).length;
        const xiuCount = last15.length - taiCount;
        const taiPct = Math.round((taiCount / last15.length) * 100);
        const xiuPct = 100 - taiPct;
        const lines = last15.map((h, i) => `${i + 1}. ${h.dice.join(' + ')} = ${h.total} (${h.isTai ? cur.taiLabel : cur.xiuLabel}) | 👥 ${h.betsCount || 0} ${cur.betsLabel}`);
        return response.reply(`📊 ${cur.historyTitle} 15 phiên gần nhất:\n${lines.join('\n')}\n\n${cur.tai} ${taiPct}% (${taiCount}) | ${cur.xiu} ${xiuPct}% (${xiuCount})`);
      }

      if (sub === 'status' || sub === 'trạng') {
        const state = table.roundActive ? cur.statusWaiting : cur.statusSettled;
        const icons = table.history.map(h => h.isTai ? '⚫' : '⚪').join(' ');
        const timeLeft = table.roundActive ? Math.max(0, Math.ceil((table.roundEndsAt - Date.now()) / 1000)) : 0;

        let bettorsBlock = '';
        if (table.roundActive && table.bets.size > 0) {
          const bettors = Array.from(table.bets.entries())
            .map(([uid, b]) => `• ${b.name || uid}: ${b.side.toUpperCase()} ${formatMoney(b.amount)}`);
          bettorsBlock = `${cur.statusBettors} (${table.bets.size}):\n` + bettors.join('\n') + '\n';
        }

        return response.reply(
          `${cur.statusHeader}\n` +
          `${cur.statusMode} ${table.enabled ? cur.statusOn : cur.statusOff}\n` +
          `${cur.statusRound} #${table.nextNumber} (${state})\n` +
          (table.roundActive ? `${cur.statusTimeLeft} ${timeLeft}s\n` : '') +
          bettorsBlock +
          (icons ? `${cur.statusHistory} ${icons}` : '')
        );
      }

      return response.reply(cur.help);
    } catch (err) {
      console.error('TAIXIU onStart error:', err);
      return response.reply(cur.error);
    }
  },

  onChat: async ({ bot, response, msg, chatId, args }) => {
    // Lấy ngôn ngữ từ chat settings hoặc global settings
    let language = global.settings?.language || 'en';
    try {
      if (chatId && global.db?.chatsData) {
        const chatData = await global.db.chatsData.get(chatId);
        if (chatData?.settings?.language) {
          language = chatData.settings.language;
        }
      }
    } catch {}

    const pack = module.exports.lang || {};
    const cur = pack[language] || pack.vi || pack.en || {};
    
    try {
      const table = chatTables.get(chatId);
      if (!table || !table.enabled || !table.roundActive) return;

      const text = msg.text || '';
      const bet = parseBet(text);
      if (!bet) return;

      const userId = msg.from.id.toString();
      let amount = bet.amount;
      
      if (amount === 'ALL') {
        amount = await global.db.usersData.getMoney(userId) || 0;
      }
      
      if (!Number.isFinite(amount) || amount <= 0) {
        return response.reply(cur.invalidBet);
      }

      // Kiểm tra số dư
      const balance = await global.db.usersData.getMoney(userId) || 0;
      if (balance < amount) {
        return response.reply(cur.insufficientFunds);
      }

      const displayName = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ') || 
                         (msg.from.username ? `@${msg.from.username}` : String(userId));
      
      const prev = table.bets.get(userId);
      table.bets.set(userId, { side: bet.side, amount, name: displayName });
      table.lastActiveAt = Date.now();
      table.lastBetAt = Date.now();
      
      if (table.inactivityTimer) clearTimeout(table.inactivityTimer);
      table.inactivityTimer = setTimeout(async () => {
        try {
          const idleMs = Date.now() - (table.lastBetAt || 0);
          if (table.enabled && idleMs >= INACTIVITY_LIMIT_MS) {
            table.enabled = false;
            table.roundActive = false;
            if (table.timers.settle) clearTimeout(table.timers.settle);
            if (table.timers.nextRound) clearTimeout(table.timers.nextRound);
            await response.reply(cur.autoOff);
          }
        } catch {}
      }, INACTIVITY_LIMIT_MS);

      const timeLeft = Math.max(0, Math.ceil((table.roundEndsAt - Date.now()) / 1000));
      
      if (!prev) {
        return response.reply(`${cur.betPlaced} ${bet.side.toUpperCase()} ${formatMoney(amount)}. ${cur.timeLeft} ${timeLeft}s`);
      }

      const changedSide = prev.side !== bet.side;
      const changedAmount = prev.amount !== amount;
      let changedMsg = cur.betUpdated + ' ';
      
      if (changedSide && changedAmount) {
        changedMsg += `${prev.side.toUpperCase()} ${formatMoney(prev.amount)} → ${bet.side.toUpperCase()} ${formatMoney(amount)}`;
      } else if (changedSide) {
        changedMsg += `${prev.side.toUpperCase()} → ${bet.side.toUpperCase()} (giữ ${formatMoney(amount)})`;
      } else if (changedAmount) {
        changedMsg += `${formatMoney(prev.amount)} → ${formatMoney(amount)} (${bet.side.toUpperCase()})`;
      } else {
        changedMsg = `${cur.betKept} ${bet.side.toUpperCase()} ${formatMoney(amount)}`;
      }
      
      return response.reply(`${changedMsg}. ${cur.timeLeft} ${timeLeft}s`);
    } catch (e) {
      console.error('TAIXIU onChat error:', e.message);
    }
  }
};
