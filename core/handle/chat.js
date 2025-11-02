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

const chat = async ({ bot, response, msg, chatId, args }) => {
  const t = await createT(chatId);
  const { commands } = global.tele;

  for (const [commandName, command] of commands.entries()) {
    if (command.onChat) {
      try {
        const shouldContinue = await command.onChat({
          bot,
          response,
          msg,
          chatId,
          args
        });
        if (shouldContinue === false) {
          break;
        }
      } catch (error) {
        log.error(t('system','onChatError', commandName),error);
      }
    }
  }
};

module.exports = {
  chat
};
