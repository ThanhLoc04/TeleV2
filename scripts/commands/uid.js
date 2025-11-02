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
      idOf: (name, id, tid) => {
        let text = `🆔 <b>${name}</b>'s Telegram ID: <code>${id}</code>`;
        if (tid) {
          text += `\n🧵 Thread ID: <code>${tid}</code>`;
        }
        return text;
      },
      error: "❌ Đã xảy ra lỗi khi lấy ID người dùng."
    },
    en: {
      unknownUser: "Unknown user",
      idOf: (name, id, tid) => {
        let text = `🆔 <b>${name}</b>'s Telegram ID: <code>${id}</code>`;
        if (tid) {
          text += `\n🧵 Thread ID: <code>${tid}</code>`;
        }
        return text;
      },
      error: "❌ An error occurred while getting the user's ID."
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
      const target = msg.reply_to_message?.from || msg.from;
      const name = target.first_name || (cur.unknownUser || '');
      const id = target.id;
      
      // Lấy Thread ID nếu có (từ message hiện tại hoặc reply message)
      const threadId = msg.message_thread_id || msg.reply_to_message?.message_thread_id || null;

      const text = typeof cur.idOf === 'function' ? cur.idOf(name, id, threadId) : `ID: ${id}${threadId ? `\n🧵 Thread ID: ${threadId}` : ''}`;
      await response.reply(text, { parse_mode: 'HTML' });
    } catch (err) {
      console.error(err);
      await response.reply(cur.error || '');
    }
  }
};