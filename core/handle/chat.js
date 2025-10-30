const log = require('../../logger/log.js');
const t = (head, key, ...rest) => (global.i18n ? global.i18n(head, key, ...rest) : "");

const chat = async ({ bot, response, msg, chatId, args }) => {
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
