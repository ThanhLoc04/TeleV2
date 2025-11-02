const moment = require('moment-timezone');
const log = require('../../logger/log.js');

// Helper function để lấy ngôn ngữ từ chat settings
async function getChatLanguage(chatId) {
  let language = global.settings?.language;
  try {
    if (chatId && global.db?.chatsData) {
      const chatData = await global.db.chatsData.get(chatId);
      if (chatData?.settings?.language) {
        language = chatData.settings.language;
      }
    }
  } catch {}
  return language;
}

// Helper function để tạo t() function với ngôn ngữ từ chat
async function createT(chatId) {
  const language = await getChatLanguage(chatId);
  return (head, key, ...rest) => {
    if (global.i18n) {
      if (language) {
        return global.i18n({ head, lang: language }, key, ...rest);
      }
      return global.i18n(head, key, ...rest);
    }
    return "";
  };
}

const event = async ({ bot, msg, chatId, response }) => {
  const t = await createT(chatId);
  const timeStart = Date.now();
  const formattedTime = moment.tz(global.settings.timeZone).format("HH:mm:ss L");
  const { events } = global.tele;
  const { devMode } = global.settings;

  chatId = chatId || String(msg.chat.id);

  if (msg.new_chat_members || msg.left_chat_member) {
    const eventType = msg.new_chat_members ? "welcome" : "leave";

    for (const [eventName, eventHandler] of events.entries()) {
      const configuredTypes = Array.isArray(eventHandler.config.type) ? eventHandler.config.type : [eventHandler.config.type];
      if (configuredTypes.includes(eventType)) {
        try {
          const context = { bot, response, msg, chatId };
          await eventHandler.onStart(context);

          if (devMode) {
            const executionTime = Date.now() - timeStart;
            const consoleWidth = process.stdout.columns || 60;
            const separator = t('system','devLogSep', consoleWidth) || "─".repeat(consoleWidth);
            const logMessage = `
 ${separator}
 ${t('system','devLogHeader')}
 ${t('system','devLogEvent', eventHandler.config.name)}
 ${t('system','devLogTime', formattedTime)}
 ${t('system','devLogDuration', executionTime)}
 ${separator}
            `.trim();
            console.log(logMessage);
          }
        } catch (error) {
          log.error(`[ Lỗi sự kiện ] ${eventHandler.config.name}:`, error);
        }
      }
    }
    return;
  }
};

module.exports = {
  event
};
