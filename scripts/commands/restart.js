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
      restartError: "❌ Không thể khởi động lại: "
    },
    en: {
      onlyOwner: "❌ Only bot owner can use this command.",
      restarting: "🔄 Restarting bot...",
      restartError: "❌ Unable to restart: "
    }
  },

  onStart: async ({ response, msg }) => {
    const pack = module.exports.lang || {};
    const cur = pack[global.settings.language] || pack.vi || pack.en || {};
    try {
      const userId = msg.from.id;
      const ownersList = Array.isArray(global.settings.owner) ? global.settings.owner : [];
      const isOwner = ownersList.map(String).includes(String(userId));
      
      if (!isOwner) {
        return response.reply(cur.onlyOwner || "");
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
