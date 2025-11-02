const fs = require('fs-extra');
const path = require('path');

module.exports = {
  config: {
    name: "setlang",
    aliases: ["lang"],
    version: "2.0.0",
    author: "LocDev",
    description: "Cài đặt ngôn ngữ của bot cho nhóm chat hiện tại hoặc tất cả các nhóm chat",
    prefix: true,
    guide: [
      "",
      "setlang vi - Đặt ngôn ngữ cho chat hiện tại",
      "setlang en - Đặt ngôn ngữ cho chat hiện tại",
      "setlang global vi - Đặt ngôn ngữ toàn cục (chủ bot)",
      "setlang global en - Đặt ngôn ngữ toàn cục (chủ bot)"
    ],
    cooldown: 3,
    type: "all",
    category: "system"
  },

  lang: {
    vi: {
      currentLang: "Ngôn ngữ hiện tại",
      currentChatLang: "Ngôn ngữ chat hiện tại",
      globalLang: "Ngôn ngữ toàn cục",
      setForChat: "Đã đặt ngôn ngữ cho chat này",
      setGlobal: "Đã đặt ngôn ngữ toàn cục",
      invalidLang: "Ngôn ngữ không hợp lệ. Chỉ hỗ trợ: vi, en",
      langFileNotFound: "Không tìm thấy file ngôn ngữ",
      onlyOwner: "Chỉ chủ bot mới có quyền đặt ngôn ngữ toàn cục",
      guide: "Hướng dẫn",
      usage: "Cách dùng: setlang vi | setlang en | setlang global <vi/en>",
      error: "Lỗi khi đặt ngôn ngữ"
    },
    en: {
      currentLang: "Current language",
      currentChatLang: "Current chat language",
      globalLang: "Global language",
      setForChat: "Language set for this chat",
      setGlobal: "Global language set",
      invalidLang: "Invalid language. Supported: vi, en",
      langFileNotFound: "Language file not found",
      onlyOwner: "Only bot owner can set global language",
      guide: "Guide",
      usage: "Usage: setlang vi | setlang en | setlang global <vi/en>",
      error: "Failed to set language"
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

    // Kiểm tra quyền owner
    const ownersList = Array.isArray(global.settings?.owner) ? global.settings.owner.map(String) : [];
    const isOwner = ownersList.includes(String(msg.from.id));

    // Parse arguments
    const firstArg = args?.[0]?.toLowerCase();
    const isGlobal = firstArg === 'global';
    const langArg = isGlobal ? args?.[1]?.toLowerCase() : firstArg;

    // Validate language
    if (!langArg || !["vi", "en"].includes(langArg)) {
      // Lấy ngôn ngữ hiện tại của chat hoặc global
      let currentChatLang = null;
      try {
        if (chatId && global.db?.chatsData) {
          const chatData = await global.db.chatsData.get(chatId);
          currentChatLang = chatData?.settings?.language;
        }
      } catch {}

      const currentGlobalLang = global.settings?.language;
      const displayChatLang = currentChatLang || currentGlobalLang;
      const displayGlobalLang = currentGlobalLang || 'N/A';

      let replyText = `${cur.currentChatLang}: ${displayChatLang || 'N/A'}\n`;
      replyText += `${cur.globalLang}: ${displayGlobalLang}\n\n`;
      replyText += `${cur.guide}: ${cur.usage}`;
      return response.reply(replyText);
    }

    // Kiểm tra file ngôn ngữ
    const langFile = path.join(process.cwd(), 'language', `${langArg}.lang`);
    if (!fs.existsSync(langFile)) {
      return response.reply(`${cur.langFileNotFound}: ${langArg}.lang`);
    }

    try {
      if (isGlobal) {
        // Đặt ngôn ngữ toàn cục - chỉ owner mới được
        if (!isOwner) {
          return response.reply(cur.onlyOwner || "");
        }

        // Update settings.json
        const settingsPath = path.join(process.cwd(), 'setup', 'settings.json');
        const settings = await fs.readJson(settingsPath);
        settings.language = langArg;
        await fs.writeJson(settingsPath, settings, { spaces: 2 });

        // Update memory and reload language
        global.settings.language = langArg;
        if (global.i18n && typeof global.i18n.setLanguage === 'function') {
          global.i18n.setLanguage(langArg);
        }

        // Cập nhật language để thông báo dùng ngôn ngữ mới
        language = langArg;
        const newCur = pack[language] || pack.vi || pack.en || {};

        return response.reply(`${newCur.setGlobal}: ${langArg} ✅`);
      } else {
        // Đặt ngôn ngữ cho chat hiện tại
        if (!chatId || !global.db?.chatsData) {
          return response.reply(cur.error);
        }

        // Lấy hoặc tạo chat data
        let chatData;
        try {
          chatData = await global.db.chatsData.get(chatId);
        } catch {
          // Nếu chưa có thì tạo mới
          chatData = await global.db.chatsData.create(chatId);
        }

        // Cập nhật language trong settings - set trực tiếp vào path settings.language
        await global.db.chatsData.set(chatId, langArg, 'settings.language');

        // Cập nhật language để thông báo dùng ngôn ngữ mới
        language = langArg;
        const newCur = pack[language] || pack.vi || pack.en || {};

        return response.reply(`${newCur.setForChat}: ${langArg} ✅`);
      }
    } catch (e) {
      console.error("Setlang error:", e);
      return response.reply(`${cur.error}: ${e.message}`);
    }
  }
};
