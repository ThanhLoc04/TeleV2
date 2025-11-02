module.exports = {
  config: {
    name: "restart",
    aliases: ["rs"],
    version: "1.0.0",
    author: "LocDev",
    description: "Khởi động lại bot (chỉ chủ bot).",
    prefix: true,
    guide: [""],
    cooldown: 0,
    type: "owner",
    category: "system"
  },
  lang: {
    vi: {
      onlyOwner: "❌ Chỉ chủ bot mới có quyền sử dụng lệnh này.",
      restarting: "🔄 Đang khởi động lại bot...",
      restartError: "❌ Không thể khởi động lại: ",
      restarted: "✅ Bot đã khởi động lại thành công!"
    },
    en: {
      onlyOwner: "❌ Only bot owner can use this command.",
      restarting: "🔄 Restarting bot...",
      restartError: "❌ Unable to restart: ",
      restarted: "✅ Bot has been restarted successfully!"
    }
  },

  onStart: async ({ response, msg, chatId }) => {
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
      const userId = msg.from.id;
      const ownersList = Array.isArray(global.settings.owner) ? global.settings.owner : [];
      const isOwner = ownersList.map(String).includes(String(userId));
      
      if (!isOwner) {
        return response.reply(cur.onlyOwner || "");
      }

      // Lưu thông tin restart để gửi thông báo sau khi bot khởi động lại
      try {
        if (global.db?.globalData && chatId) {
          const restartInfo = {
            chatId: String(chatId),
            userId: String(msg.from.id),
            userName: `${msg.from.first_name || ''} ${msg.from.last_name || ''}`.trim() || msg.from.username || 'User',
            timestamp: Date.now()
          };
          // Tạo hoặc cập nhật thông tin restart
          if (await global.db.globalData.existsSync('restartNotification')) {
            await global.db.globalData.set('restartNotification', restartInfo, 'data');
          } else {
            await global.db.globalData.create('restartNotification', { data: restartInfo });
          }
        }
      } catch (err) {
        console.error('Error saving restart notification:', err);
      }

      await response.reply(cur.restarting || "");
      
      // Delay một chút để đảm bảo message được gửi
      setTimeout(() => {
        // Thoát với mã 2 để index.js tự động restart
        process.exit(2);
      }, 1000);
      
    } catch (err) {
      console.error('Lỗi trong lệnh restart:', err);
      await response.reply(`${cur.restartError || ''}${err.message}`.trim());
    }
  }
};
