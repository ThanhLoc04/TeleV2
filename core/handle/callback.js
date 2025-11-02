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

const callback = ({ bot, msg, chatId, response }) => {
  if (bot._callbackHandler) {
    bot.removeListener('callback_query', bot._callbackHandler);
  }

  const parsePayload = (data) => {
    try {
      return JSON.parse(data);
    } catch (err) {
      const parts = data.split(':');
      return parts.length ? { command: parts[0], args: parts.slice(1) } : null;
    }
  };

  bot._callbackHandler = async (callbackQuery) => {
    if (!callbackQuery?.data) {
      log.error('Callback không hợp lệ:', callbackQuery);
      return;
    }

    const messageChatId = callbackQuery.message?.chat?.id;
    const t = await createT(messageChatId);

    const payload = parsePayload(callbackQuery.data);
    if (!payload || !payload.command) {
      log.error('Không tìm thấy command trong payload:', payload);
      return bot.answerCallbackQuery(callbackQuery.id, {
        text: t('system','callbackInvalid')
      }).catch(log.error);
    }

    const { commands } = global.tele;
    if (!commands) {
      log.error('Bộ lệnh (commands) chưa được khởi tạo');
      return;
    }

    const command = commands.get(payload.command);
    if (!command || typeof command.onCallback !== 'function') {
      log.error(`Không tìm thấy onCallback hợp lệ cho lệnh: ${payload.command}`);
      return bot.answerCallbackQuery(callbackQuery.id, {
        text: t('system','notFoundCmd', payload.command),
        show_alert: true
      }).catch(log.error);
    }

    try {
      const messageId = callbackQuery.message?.message_id;
      const chatId = callbackQuery.message?.chat?.id;
      if (!chatId) throw new Error('Chat ID not found in callback query');

      await command.onCallback({
        bot,
        callbackQuery,
        chatId,
        messageId,
        args: payload.args || [],
        payload,
        response,
      });

      if (!callbackQuery.answered) {
        await bot.answerCallbackQuery(callbackQuery.id);
      }
    } catch (error) {
      log.error(`Lỗi khi chạy onCallback cho lệnh "${payload.command}":`, error);
      await bot.answerCallbackQuery(callbackQuery.id, {
        text: t('system','genericError'),
        show_alert: true
      }).catch(log.error);
    }
  };

  bot.on('callback_query', bot._callbackHandler);
};

module.exports = {
  callback
};
