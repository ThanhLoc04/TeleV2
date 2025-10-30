const log = require('../../logger/log.js');
const t = (head, key, ...rest) => (global.i18n ? global.i18n(head, key, ...rest) : "");
const word = async ({ bot, response, msg, chatId }) => {
  if (!msg || !msg.text) return;

  const text = msg.text.trim();
  const { commands } = global.tele;

  if (text.startsWith(global.settings.prefix)) return;

  const tokens = text.split(/\s+/);
  if (tokens.length > 0) {
    const firstToken = tokens[0].toLowerCase();
    for (const cmd of commands.values()) {
      if (cmd.config.prefix === false || cmd.config.prefix === "both") {
        if (cmd.config.name.toLowerCase() === firstToken) return;
        if (
          cmd.config.aliases &&
          Array.isArray(cmd.config.aliases) &&
          cmd.config.aliases.map(alias => alias.toLowerCase()).includes(firstToken)
        ) {
          return;
        }
      }
    }
  }

  for (const cmd of commands.values()) {
    if (cmd.config && cmd.config.keyword) {
      const keywords = Array.isArray(cmd.config.keyword)
        ? cmd.config.keyword
        : [cmd.config.keyword];
      const keywordRegex = new RegExp(`\\b(${keywords.join("|")})\\b`, "i");

      if (keywordRegex.test(msg.text)) {
        const args = text.split(/\s+/);
        try {
          await cmd.onWord({ bot, response, msg, chatId, args });
        } catch (error) {
          log.error(t('system','wordHandlerError', cmd.config.name, error.message));
        }
      }
    }
  }
};

module.exports = {
  word
};
