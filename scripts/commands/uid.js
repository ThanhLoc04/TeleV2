module.exports = {
  config: {
    name: "uid",
    aliases: ["id", "userid"],
    version: "1.0.0",
    author: "LocDev",
    description: "Hiển thị ID Telegram của bạn hoặc ID của người được reply.",
    prefix: "both",
    guide: [
      "",
      "uid — Lấy ID của bạn",
      "uid (reply user) — Lấy ID của người được reply"
    ],
    cooldown: 3,
    type: "anyone",
    category: "utility"
  },
  lang: {
    vi: {
      unknownUser: "Người dùng không xác định",
      idOf: (name, id) => `🆔 <b>${name}</b>'s Telegram ID: <code>${id}</code>`,
      error: "❌ Đã xảy ra lỗi khi lấy ID người dùng."
    },
    en: {
      unknownUser: "Unknown user",
      idOf: (name, id) => `🆔 <b>${name}</b>'s Telegram ID: <code>${id}</code>`,
      error: "❌ An error occurred while getting the user's ID."
    }
  },

  onStart: async ({ bot, response, msg, chatId, args }) => {
    const pack = module.exports.lang || {};
    const cur = pack[global.settings.language] || pack.vi || pack.en || {};
    try {
      const target = msg.reply_to_message?.from || msg.from;
      const name = target.first_name || (cur.unknownUser || '');
      const id = target.id;

      const text = typeof cur.idOf === 'function' ? cur.idOf(name, id) : `ID: ${id}`;
      await response.reply(text, { parse_mode: 'HTML' });
    } catch (err) {
      console.error(err);
      await response.reply(cur.error || '');
    }
  }
};