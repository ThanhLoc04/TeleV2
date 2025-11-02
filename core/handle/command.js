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

const command = async ({ bot, response, msg, chatId, args }) => {
  const t = await createT(chatId);
  if (typeof msg.text !== "string") return;

  const text = msg.text;
  const dateNow = Date.now();
  const time = moment.tz(global.settings.timeZone).format("HH:mm:ss DD/MM/YYYY");

  const { owner = [], devMode, prefix } = global.settings;
  const { commands, cooldowns } = global.tele;
  const { from, chat } = msg;
  const senderID = String(from.id);
  const userId = from.id;

  let effectivePrefix = prefix;

  const prefixUsed = text.startsWith(effectivePrefix);
  const commandText = prefixUsed ? text.slice(effectivePrefix.length).trim() : text.trim();

  if (commandText.length === 0) {
    if (prefixUsed) {
      return response.reply(t('system','helpHint'));
    } else {
      return;
    }
  }

  const commandArgs = commandText.split(/\s+/);
  let commandName = commandArgs.shift().toLowerCase();

  if (commandName.includes("@")) {
    const parts = commandName.split("@");
    commandName = parts[0];
    try {
      const me = await bot.getMe();
      const botUsername = me.username;
      if (parts[1].toLowerCase() !== botUsername.toLowerCase()) {
        return;
      }
    } catch (error) {
      log.error("Không thể lấy tên bot:", error);
    }
  }

  let command = commands.get(commandName);

  if (!command) {
    for (const cmd of commands.values()) {
      if (
        cmd.config.aliases &&
        Array.isArray(cmd.config.aliases) &&
        cmd.config.aliases.map((alias) => alias.toLowerCase()).includes(commandName)
      ) {
        command = cmd;
        break;
      }
    }
  }

  if (!command) {
    if (prefixUsed) {
      return response.reply(t('system','notFoundCmd', commandName));
    } else {
      return;
    }
  }

  let cmdPrefixSetting = command.config.prefix;
  if (cmdPrefixSetting === undefined) cmdPrefixSetting = true;

  if (cmdPrefixSetting === true && !prefixUsed) {
    return response.reply(
      t('system','missingPrefix', command.config.name, effectivePrefix)
    );
  }
  if (cmdPrefixSetting === false && prefixUsed) {
    return response.reply(
      t('system','unneededPrefix', command.config.name)
    );
  }

  const usages = () => {
    if (!command.config.guide) return;
    let usageText = (t('system','invalidGuide')) + "\n\n";
    const displayPrefix = command.config.prefix === false ? "" : effectivePrefix;
    if (Array.isArray(command.config.guide)) {
      for (const guide of command.config.guide) {
        usageText += `${displayPrefix}${command.config.name} ${guide}\n`;
      }
      if (command.config.description) {
        usageText += `\n- ${command.config.description}`;
      }
    } else {
      usageText += `${displayPrefix}${command.config.name} ${command.config.guide}`;
      if (command.config.description) {
        usageText += `\n- ${command.config.description}`;
      }
    }
    return response.reply(usageText, { parse_mode: "Markdown" });
  };

  const ownersList = Array.isArray(owner) && owner.length ? owner : owner;
  const isOwner = ownersList.map(String).includes(senderID);
  const isVIP = global.vip.uid.includes(senderID);

  if (command.config.type === "administrator" && !isOwner) {
    if (!["group", "supergroup"].includes(chat.type)) {
      return response.reply(
        t('system','noAdmin', command.config.name)
      );
    }
    try {
      const member = await bot.getChatMember(chatId, senderID);
      if (!(member.status === "administrator" || member.status === "creator")) {
        return response.reply(t('system','notAdmin', command.config.name));
      }
    } catch (error) {
      return response.reply(t('system','notAdmin', command.config.name));
    }
  }

  const requiresOwner = command.config.type === "owner";
  if (!isOwner) {
    if (requiresOwner) {
      return response.reply(t('system','ownerOnly', command.config.name));
    }
    if (command.config.type === "vip" && !isVIP) {
      return response.reply(t('system','vipOnly', command.config.name));
    }
    if (command.config.type === "group" && !["group", "supergroup"].includes(chat.type)) {
      return response.reply(t('system','groupOnly', command.config.name));
    }
    if (command.config.type === "private" && chat.type !== "private") {
      return response.reply(t('system','privateOnly', command.config.name));
    }
  }

  if (!isOwner) {
    if (!cooldowns.has(command.config.name)) {
      cooldowns.set(command.config.name, new Map());
    }
    const timestamps = cooldowns.get(command.config.name);
    const expirationTime = (command.config.cooldown || 1) * 1000;
    if (timestamps.has(senderID) && dateNow < timestamps.get(senderID) + expirationTime) {
      const timeLeft = Math.ceil((timestamps.get(senderID) + expirationTime - dateNow) / 1000);
      return response.reply(t('system','cooldown', timeLeft, commandName));
    }
    timestamps.set(senderID, dateNow);
  }

  try {
    const context = {
      bot,
      response,
      msg,
      chatId,
      args: commandArgs,
      type: isOwner ? "owner" : "anyone",
      userId,
      usages
    };

    await command.onStart(context);

    if (devMode === true) {
      const executionTime = Date.now() - dateNow;
      const consoleWidth = process.stdout.columns || 60;
      const separator = t('system','devLogSep', consoleWidth) || "─".repeat(consoleWidth);
      const logMessage = `
${separator}
${t('system','devLogHeader')}
${t('system','devLogCommand', commandName)}
${t('system','devLogTime', time)}
${t('system','devLogSender', senderID)}
${t('system','devLogArgs', commandArgs.join(" "))}
${t('system','devLogDuration', executionTime)}
${separator}
      `.trim();
      console.log(logMessage);
    }
  } catch (e) {
    log.error(t('system','commandErr', commandName) , e);
    return response.reply(t('system','commandErr', commandName, e.message));
  }
};

module.exports = {
  command
};