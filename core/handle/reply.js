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

async function reply({ bot, response, msg, chatId, args }) {
  const t = await createT(chatId);
  const { replies, commands } = global.tele;
  const userId = msg.from.id;

  if (!msg.reply_to_message) {
    return;
  }

  const replyData = replies.get(msg.reply_to_message.message_id);
  if (!replyData) {
    return;
  }

  const { config, ...data } = replyData;

  if (!config || !config.name) {
    await response.reply(t('system','replyNoCommand'), { parse_mode: "Markdown" });
    return;
  }

  const commandName = config.name;
  const command = commands.get(commandName);
  if (!command) {
    await response.reply(t('system','notFoundCmd', commandName), { parse_mode: "Markdown" });
    return;
  }

  if (!command.onReply) {
    await response.reply(t('system','noReplySupport', commandName), { parse_mode: "Markdown" });
    return;
  }

  try {
    await command.onReply({
      bot,
      response,
      msg,
      chatId,
      userId,
      args,
      data,
      commandName,
      replyMsg: msg.reply_to_message,
    });
  } catch (err) {
    const errorMessage = t('system','replyError', err.message);
    await response.reply(errorMessage, { parse_mode: "Markdown" });
  }
}

module.exports = { reply };
