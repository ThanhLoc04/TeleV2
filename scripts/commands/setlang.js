const fs = require('fs-extra');
const path = require('path');

module.exports = {
  config: {
    name: "setlang",
    aliases: ["lang"],
    version: "1.0.0",
    author: "LocDev",
    description: "Thay đổi ngôn ngữ hệ thống (vi/en).",
    prefix: true,
    guide: [
      "",
      "setlang vi",
      "setlang en"
    ],
    cooldown: 3,
    type: "all",
    category: "system"
  },

  onStart: async ({ response, args }) => {
    const t = (head, key, ...rest) => (global.i18n ? global.i18n(head, key, ...rest) : key);
    const newLang = (args && args[0] ? String(args[0]).toLowerCase() : '').trim();
    if (!newLang || !["vi", "en"].includes(newLang)) {
      return response.reply(
        `${t('system','language')}: ${global.settings.language}\n` +
        `${t('system','guide') || 'Guide'}: setlang vi | setlang en`
      );
    }

    const langFile = path.join(process.cwd(), 'language', `${newLang}.lang`);
    if (!fs.existsSync(langFile)) {
      return response.reply(`Language file not found: ${newLang}.lang`);
    }

    try {
      // Update settings.json
      const settingsPath = path.join(process.cwd(), 'setup', 'settings.json');
      const settings = await fs.readJson(settingsPath);
      settings.language = newLang;
      await fs.writeJson(settingsPath, settings, { spaces: 2 });

      // Update memory and reload language
      global.settings.language = newLang;
      if (global.i18n && typeof global.i18n.setLanguage === 'function') {
        global.i18n.setLanguage(newLang);
      }

      return response.reply(`${t('system','language')}: ${newLang} ✅`);
    } catch (e) {
      return response.reply(`Failed to set language: ${e.message}`);
    }
  }
};


