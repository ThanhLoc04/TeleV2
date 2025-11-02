module.exports = {
  config: {
    name: "uptime",
    aliases: ["up"],
    version: "1.0.0",
    author: "LocDev",
    description: "Hiển thị chi tiết thời gian hoạt động và tình trạng hệ thống bot.",
    prefix: "both",
    guide: [""],
    cooldown: 5,
    type: "anyone",
    category: "system"
  },
  lang: {
    vi: {
      hello: (name) => `Xin chào ${name}!`,
      procUptime: "⏱️ Uptime tiến trình:",
      sysUptime: "🖥️ Uptime hệ thống:",
      startedAt: "🗓️ Bắt đầu lúc:",
      nowAt: "🕒 Hiện tại:",
      memProc: "💾 Bộ nhớ tiến trình:",
      memSys: "💽 RAM hệ thống:",
      bot: "🤖 Bot:",
      node: "🔧 Node:",
      platform: "🧩 Nền tảng:",
      you: 'bạn'
    },
    en: {
      hello: (name) => `Hello ${name}!`,
      procUptime: "⏱️ Process uptime:",
      sysUptime: "🖥️ System uptime:",
      startedAt: "🗓️ Started at:",
      nowAt: "🕒 Now:",
      memProc: "💾 Process memory:",
      memSys: "💽 System RAM:",
      bot: "🤖 Bot:",
      node: "🔧 Node:",
      platform: "🧩 Platform:",
      you: 'you'
    }
  },

  onStart: async ({ response, msg, bot, chatId }) => {
    const os = require('os');
    const moment = require('moment-timezone');
    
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

    const { timeZone = 'UTC' } = global.settings || {};

    const getUserName = () => {
      let name = msg.from.first_name || '';
      if (msg.from.last_name) name += " " + msg.from.last_name;
      return name.trim() || (cur.you || '');
    };

    const formatDuration = (totalSeconds) => {
      let s = Math.floor(totalSeconds);
      const days = Math.floor(s / 86400); s %= 86400;
      const hours = Math.floor(s / 3600); s %= 3600;
      const minutes = Math.floor(s / 60);
      const seconds = Math.floor(s % 60);
      const parts = [];
      if (days > 0) parts.push(`${days} ngày`);
      if (hours > 0 || parts.length) parts.push(`${hours} giờ`);
      if (minutes > 0 || parts.length) parts.push(`${minutes} phút`);
      parts.push(`${seconds} giây`);
      return parts.join(", ");
    };

    const formatBytes = (bytes) => {
      if (!Number.isFinite(bytes)) return '0 B';
      const units = ['B', 'KB', 'MB', 'GB', 'TB'];
      let i = 0;
      let val = bytes;
      while (val >= 1024 && i < units.length - 1) {
        val /= 1024;
        i++;
      }
      return `${val.toFixed(val < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
    };

    // Times
    const processUptime = process.uptime();
    const systemUptime = os.uptime();
    const startedAt = moment(Date.now() - processUptime * 1000).tz(timeZone).format('YYYY-MM-DD HH:mm:ss');
    const nowAt = moment().tz(timeZone).format('YYYY-MM-DD HH:mm:ss');

    // Memory
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();

    // Runtime / platform
    const nodeVer = process.version;
    const platform = `${os.platform()} ${os.release()} (${os.arch()})`;
    const pid = process.pid;

    // Bot info
    let me;
    try { me = await bot.getMe(); } catch (_) { me = {}; }
    const botUser = me.username ? `@${me.username}` : (me.first_name || 'Bot');
    const shard = typeof bot.index === 'number' ? `${bot.index + 1}/${bot.totalBots || 1}` : `1/1`;

    const message = [
      `${typeof cur.hello === 'function' ? cur.hello(getUserName()) : ''}`,
      `\n${cur.procUptime || ''} ${formatDuration(processUptime)}`,
      `${cur.sysUptime || ''} ${formatDuration(systemUptime)}`,
      `${cur.startedAt || ''} ${startedAt} (${timeZone})`,
      `${cur.nowAt || ''} ${nowAt} (${timeZone})`,
      `\n${cur.memProc || ''} RSS ${formatBytes(mem.rss)}, Heap ${formatBytes(mem.heapUsed)}/${formatBytes(mem.heapTotal)}`,
      `${cur.memSys || ''} ${formatBytes(totalMem - freeMem)} / ${formatBytes(totalMem)}`,
      `\n${cur.bot || ''} ${botUser} | Shard: ${shard}`,
      `${cur.node || ''} ${nodeVer} | PID: ${pid}`,
      `${cur.platform || ''} ${platform}`
    ].join('\n');

    await response.reply(message);
  },
};