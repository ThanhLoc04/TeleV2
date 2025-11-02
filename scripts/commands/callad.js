module.exports = {
  config: {
    name: "callad",
    aliases: ["call", "ad", "report"],
    version: "1.0.0",
    author: "LocDev",
    description: "Gửi báo cáo/liên hệ đến chủ bot.",
    prefix: true,
    guide: [
      "",
      "callad <nội dung> - Gửi tin nhắn đến chủ bot",
      "(hoặc) reply một tin nhắn rồi gõ callad <nội dung bổ sung>"
    ],
    cooldown: 15,
    type: "anyone",
    category: "system"
  },
  lang: {
    vi: {
      noOwner: "❌ Chưa cấu hình chủ bot trong settings.",
      needContent: "❌ Vui lòng nhập nội dung cần gửi (hoặc reply một tin nhắn).",
      unknownUser: "Người dùng",
      noUsername: "(không có)",
      replyHeader: "\n──────── Reply Preview ────────",
      from: "👤 Từ:",
      content: "💬 Nội dung:",
      headerTitle: "📨 YÊU CẦU LIÊN HỆ/BÁO CÁO",
      time: "🕒 Thời gian:",
      sender: "👤 Người gửi:",
      chat: "🏷️ Chat:",
      chatId: "🆔 Chat ID:",
      body: "📝 Nội dung:",
      sendFailed: "❌ Không thể gửi tin nhắn đến chủ bot lúc này.",
      sentOk: "✅ Đã gửi tin nhắn đến chủ bot. Vui lòng chờ phản hồi.",
      errorPrefix: "❌ Đã xảy ra lỗi: ",
      adminReply: "🛡️ Phản hồi từ Admin:",
      cannotSendReply: "❌ Không thể gửi phản hồi: "
    },
    en: {
      noOwner: "❌ Owners not configured in settings.",
      needContent: "❌ Please provide content to send (or reply a message).",
      unknownUser: "User",
      noUsername: "(none)",
      replyHeader: "\n──────── Reply Preview ────────",
      from: "👤 From:",
      content: "💬 Content:",
      headerTitle: "📨 CONTACT/REPORT REQUEST",
      time: "🕒 Time:",
      sender: "👤 Sender:",
      chat: "🏷️ Chat:",
      chatId: "🆔 Chat ID:",
      body: "📝 Content:",
      sendFailed: "❌ Could not send message to owner(s).",
      sentOk: "✅ Message sent to owner. Please wait for a reply.",
      errorPrefix: "❌ Error: ",
      adminReply: "🛡️ Reply from Admin:",
      cannotSendReply: "❌ Could not send reply: "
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
      const ownersList = Array.isArray(global.settings?.owner)
        ? global.settings.owner.map(String)
        : [];

      if (!ownersList.length) {
        return response.reply(cur.noOwner || "");
      }

      // Lấy nội dung report
      const extraText = Array.isArray(args) && args.length > 0 ? args.join(" ") : "";
      const isReply = !!msg.reply_to_message;

      if (!extraText && !isReply) {
        return response.reply(cur.needContent || "");
      }

      // Thông tin người gửi
      const sender = msg.from || {};
      const senderName = `${sender.first_name || ""}${sender.last_name ? " " + sender.last_name : ""}`.trim() || (cur.unknownUser || "User");
      const senderId = String(sender.id || "");
      const username = sender.username ? `@${sender.username}` : (cur.noUsername || '(none)');

      // Thông tin chat
      const chatType = msg.chat?.type || "private";
      const chatTitle = msg.chat?.title ? ` — ${msg.chat.title}` : "";

      // Nếu là reply, trích kèm nội dung
      let repliedPreview = "";
      if (isReply) {
        const r = msg.reply_to_message;
        const rFrom = r.from || {};
        const rName = `${rFrom.first_name || ""}${rFrom.last_name ? " " + rFrom.last_name : ""}`.trim() || (cur.unknownUser || 'User');
        const rId = String(rFrom.id || "");
        const rUsername = rFrom.username ? `@${rFrom.username}` : (cur.noUsername || '(none)');
        const rText = r.text || r.caption || "(non-text message)";
        repliedPreview = [
          cur.replyHeader || "",
          `${cur.from || ''} ${rName} — ${rId} (${rUsername})`,
          `${cur.content || ''} ${rText}`,
        ].join("\n");
      }

      const now = new Date();
      const timeStr = now.toISOString().replace("T", " ").split(".")[0];

      const header = [
        cur.headerTitle || "",
        `${cur.time || ''} ${timeStr}`,
        `${cur.sender || ''} ${senderName} — ${senderId} (${username})`,
        `${cur.chat || ''} ${chatType}${chatTitle}`,
        `${cur.chatId || ''} ${chatId}`,
      ].join("\n");

      const body = extraText ? `\n${cur.body || ''} ${extraText}` : "";

      const finalText = [header, body, repliedPreview].filter(Boolean).join("\n");

      // Gửi đến từng owner và đăng ký onReply mapping
      let sentCount = 0;
      for (const ownerId of ownersList) {
        try {
          const sent = await bot.sendMessage(ownerId, finalText);
          if (sent && sent.message_id) {
            const map = global.tele?.replies;
            if (map && typeof map.set === 'function') {
              map.set(sent.message_id, {
                config: { name: "callad" },
                targetChatId: chatId,
                targetMessageId: msg.message_id,
                originalSenderId: String(senderId),
                ownerId: String(ownerId),
              });
            }
          }
          sentCount++;
        } catch (_) {}
      }

      if (sentCount === 0) {
        return response.reply(cur.sendFailed || "");
      }

      return response.reply(cur.sentOk || "");
    } catch (err) {
      return response.reply(`${cur.errorPrefix || ''}${err.message}`.trim());
    }
  },

  // Chủ bot trả lời tin nhắn bot đã gửi để phản hồi cho người dùng/nhóm
  onReply: async ({ bot, response, msg, data }) => {
    const ownersList = Array.isArray(global.settings?.owner)
      ? global.settings.owner.map(String)
      : [];

    const isOwner = ownersList.includes(String(msg.from?.id || ''));
    if (!isOwner) return; // Chỉ chủ bot mới xử lý phản hồi này

    const targetChatId = data?.targetChatId;
    const targetMessageId = data?.targetMessageId;
    if (!targetChatId) return;

    // Nếu là tin nhắn văn bản/caption thì gửi kèm nhãn
    const text = msg.text || msg.caption;
    try {
      if (text) {
        // Lấy ngôn ngữ từ chat settings của target chat hoặc global settings
        let language = global.settings?.language || 'en';
        try {
          if (targetChatId && global.db?.chatsData) {
            const chatData = await global.db.chatsData.get(targetChatId);
            if (chatData?.settings?.language) {
              language = chatData.settings.language;
            }
          }
        } catch {}

        const pack = module.exports.lang || {};
        const cur = pack[language] || pack.vi || pack.en || {};
        const content = `${cur.adminReply || 'Reply:'}\n${text}`;
        await bot.sendMessage(targetChatId, content, {
          reply_to_message_id: typeof targetMessageId === 'number' ? targetMessageId : undefined,
        });
        return;
      }

      // Nếu không có text -> forward nguyên bản (ảnh, voice, tài liệu...)
      await bot.forwardMessage(targetChatId, msg.chat.id, msg.message_id);
    } catch (err) {
      // Lấy ngôn ngữ từ chat settings của target chat hoặc global settings
      let language = global.settings?.language || 'en';
      try {
        if (targetChatId && global.db?.chatsData) {
          const chatData = await global.db.chatsData.get(targetChatId);
          if (chatData?.settings?.language) {
            language = chatData.settings.language;
          }
        }
      } catch {}

      const pack = module.exports.lang || {};
      const cur = pack[language] || pack.vi || pack.en || {};
      await response.reply(`${cur.cannotSendReply || ''}${err.message}`.trim());
    }
  }
};


