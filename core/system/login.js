const TelegramBot = require('node-telegram-bot-api');
const log = require('../../logger/log.js');
const getText = require('../utility/language.js');
let gradient;

// Set bash title
process.stdout.write("\x1b]2;TeleV2 - Made by LocDev\x1b\x5c");

function centerText(text, length) {
  const width = process.stdout.columns;
  const leftPadding = Math.floor((width - (length || text.length)) / 2);
  const rightPadding = width - leftPadding - (length || text.length);
  console.log(
    " ".repeat(leftPadding > 0 ? leftPadding : 0) +
    text +
    " ".repeat(rightPadding > 0 ? rightPadding : 0)
  );
}

// Logo
const titles = [
  [

    "████████╗███████╗██╗     ███████╗██╗   ██╗██████╗ ",
    "╚══██╔══╝██╔════╝██║     ██╔════╝██║   ██║╚════██╗",
    "   ██║   █████╗  ██║     █████╗  ╚██╗ ██╔╝  ███╔═╝",
    "   ██║   ██╔══╝  ██║     ██╔══╝   ╚████╔╝ ██╔══╝  ",
    "   ██║   ███████╗███████╗███████╗  ╚██╔╝  ███████╗",
    "   ╚═╝   ╚══════╝╚══════╝╚══════╝   ╚═╝   ╚══════╝"
  ],
  [
    "▀█▀ █▀▀ █   █▀▀ █ █ ▀█",
    " █  ██▄ █▄▄ ██▄ ▀▄▀ █▄"
  ],
  ["T E L E V 2"],
  ["TELEV2"]
];

const maxWidth = process.stdout.columns;
const title = maxWidth > 80 ? titles[0] : maxWidth > 40 ? titles[1] : maxWidth > 20 ? titles[2] : titles[3];

function createLine(content, isMaxWidth = true) {
  if (!content)
    return Array(isMaxWidth ? process.stdout.columns : 50).fill("─").join("");
  content = ` ${content.trim()} `;
  const lengthContent = content.length;
  const lengthLine = (isMaxWidth ? process.stdout.columns : 50) - lengthContent;
  let left = Math.floor(lengthLine / 2);
  if (left < 0 || isNaN(left)) left = 0;
  const lineOne = Array(left).fill("─").join("");
  return lineOne + content + lineOne;
}

const character = createLine();

async function startBot() {
  // Ensure gradient is loaded
  if (!gradient) {
    const gradientModule = await import('gradient-string');
    gradient = gradientModule.default;
  }
  
  console.log(gradient(["#f5af19", "#f12711"])(createLine(null, true)));
  console.log();
  for (const text of title) {
    centerText(gradient(["#FA8BFF", "#2BD2FF", "#2BFF88"])(text), text.length);
  }

  const subTitle = "TeleV2 - A powerful Telegram bot framework";
  const subTitleArray = [];
  let tempSub = subTitle;
  if (subTitle.length > maxWidth) {
    while (tempSub.length > maxWidth) {
      let lastSpace = tempSub.slice(0, maxWidth).lastIndexOf(" ");
      lastSpace = lastSpace === -1 ? maxWidth : lastSpace;
      subTitleArray.push(tempSub.slice(0, lastSpace).trim());
      tempSub = tempSub.slice(lastSpace).trim();
    }
    if (tempSub) subTitleArray.push(tempSub);
  } else {
    subTitleArray.push(subTitle);
  }

  const author = "Created by LocDev with ♡";

  for (const t of subTitleArray) {
    centerText(gradient(["#9F98E8", "#AFF6CF"])(t), t.length);
  }
  centerText(gradient(["#9F98E8", "#AFF6CF"])(author), author.length);
}

/**
 * Initializes Tele bots based on tokens defined in setup/states.json
 *
 * @returns {TeleBot[]} Array of initialized TeleBot instances
 */
const login = async (scriptErrors = {}) => {
  // Display the fancy startup interface
  await startBot();
  
  const ownerIds = Array.isArray(global.settings.owner) ? global.settings.owner.map(String) : [];
  global.settings.owner = ownerIds;

  const tokens = global.states.tokens;
  if (!Array.isArray(tokens) || !tokens.length) {
    log.error('Bot token not found in setup/states.json');
    process.exit(1);
  }

  // Import listen function here to avoid circular dependencies
  const { listen } = await import('../listen.js');

  const bots = tokens.map((token, index) => {
    const bot = new TelegramBot(token, { polling: true });
    bot.index = index;
    bot.totalBots = tokens.length;
    return bot;
  });

  // Initialize database connection (use first bot for database operations)
  let dbInitError = null;
  let dbType = global.settings?.database?.type || "sqlite";
  try {
    const initDatabase = require('../../database/controller/index.js');
    const dbResult = await initDatabase(bots[0]);
    if (dbResult && dbResult.databaseType) {
      dbType = dbResult.databaseType;
    }
  } catch (err) {
    dbInitError = err;
    // Continue even if database fails (non-critical for startup)
  }

  bots.forEach(bot => listen(bot));

  // Display bot info
  // Ensure gradient is loaded
  if (!gradient) {
    const gradientModule = await import('gradient-string');
    gradient = gradientModule.default;
  }
  
  console.log(gradient(["#f5ab00", "#f5ab00"])(createLine(getText('system', 'botInfoHeader'))));
  log.info(getText('system', 'nodeVersion'), process.version);
  log.info(getText('system', 'projectVersion'), require('../../package.json').version);
  
  // Get bot info for the first bot
  try {
    const botInfo = await bots[0].getMe();
    log.info(getText('system', 'botId'), `${botInfo.id} - @${botInfo.username}`);
    log.info(getText('system', 'botName'), botInfo.first_name);
  } catch (error) {
    log.error(getText('system', 'botInfoHeader'), "Could not retrieve bot information");
  }
  
  log.info(getText('system', 'prefix'), global.settings.prefix);
  log.info(getText('system', 'language'), global.settings.language); 
  log.info(getText('system', 'botNickName'), global.settings.botname);
  
  // Display database info
  if (!dbInitError) {
    // Chỉ hiển thị database type nếu không có lỗi
    log.info(getText('system', 'database'), dbType);
  } else {
    // Hiển thị database type và lỗi nếu có
    log.info(getText('system', 'database'), dbType);
    log.error('DATABASE', 'Failed to initialize database:', dbInitError);
  } 

  // Display admin bot info
  console.log(gradient(["#f5ab00", "#f5ab00"])(character));
  if (ownerIds.length > 0) {
    log.info(getText('system', 'adminBot'), `${getText('system', 'adminIds')}: ${ownerIds.join(", ")}`);
  }

  // Display loaded commands and events count
  log.info(getText('system', 'loaded'), getText('system', 'loadedCounts', global.tele.commands.size, global.tele.events.size));

  // Display any script loading errors ngay dưới dòng LOADED
  const errorKeys = Object.keys(scriptErrors);
  if (errorKeys.length > 0) {
    log.error("SCRIPT ERRORS", `Failed to load ${errorKeys.length} script(s):`);
    for (const [fileName, error] of Object.entries(scriptErrors)) {
      log.error("LOAD ERROR", `Error loading ${fileName}: ${error.message}`);
    }
  }

  // Display success message
  log.success(getText('system', 'success'), getText('system', 'ready'));
  
  // Display database connection success message (only if no error)
  if (!dbInitError && dbType === "sqlite") {
    log.success("SQLITE", "Connected to SQLite database successfully");
  }
  
  // Display copyright
  console.log(gradient(["#f5ab00", "#f5ab00"])(createLine(getText('system', 'copyrightHeader'))));
  console.log(
    `\x1b[1m\x1b[33m${getText('system', 'copyrightLabel')}:\x1b[0m\x1b[1m\x1b[37m \x1b[0m\x1b[1m\x1b[36m${getText('system', 'copyright')}\x1b[0m`
  );
  console.log(gradient(["#f5ab00", "#f5ab00"])(character));

  // Kiểm tra và gửi thông báo restart nếu có
  if (!dbInitError && global.db?.globalData) {
    try {
      const restartInfo = await global.db.globalData.get('restartNotification', 'data');
      if (restartInfo && restartInfo.chatId) {
        const chatId = restartInfo.chatId;
        // Tìm bot phù hợp để gửi (cho group/supergroup)
        let targetBot = bots[0]; // Mặc định dùng bot đầu tiên
        if (chatId.startsWith('-') || Math.abs(Number(chatId)) !== Number(chatId)) {
          // Nếu là group/supergroup, tìm bot được assign
          const assignedIndex = Math.abs(Number(chatId)) % bots.length;
          targetBot = bots[assignedIndex] || bots[0];
        }

        // Lấy ngôn ngữ từ chat settings để gửi thông báo đúng ngôn ngữ
        let language = global.settings?.language || 'vi';
        try {
          if (global.db?.chatsData) {
            const chatData = await global.db.chatsData.get(chatId);
            if (chatData?.settings?.language) {
              language = chatData.settings.language;
            }
          }
        } catch {}

        // Lấy message từ restart command lang hoặc fallback
        let message;
        try {
          const restartCmd = global.tele?.commands?.get('restart');
          if (restartCmd?.lang) {
            const pack = restartCmd.lang;
            const cur = pack[language] || pack.vi || pack.en || {};
            message = cur.restarted || "✅ Bot has been restarted successfully!";
          } else {
            const messages = {
              vi: "✅ Bot đã khởi động lại thành công!",
              en: "✅ Bot has been restarted successfully!"
            };
            message = messages[language] || messages.vi;
          }
        } catch {
          const messages = {
            vi: "✅ Bot đã khởi động lại thành công!",
            en: "✅ Bot has been restarted successfully!"
          };
          message = messages[language] || messages.vi;
        }

        // Delay một chút để đảm bảo bot đã sẵn sàng
        setTimeout(async () => {
          try {
            await targetBot.sendMessage(chatId, message);
            // Xóa thông tin restart sau khi đã gửi
            await global.db.globalData.remove('restartNotification');
          } catch (err) {
            // Ignore lỗi gửi message (có thể chat không tồn tại nữa)
            console.error('Error sending restart notification:', err.message);
            // Vẫn xóa để không cố gửi lại lần sau
            try {
              await global.db.globalData.remove('restartNotification');
            } catch {}
          }
        }, 2000);
      }
    } catch (err) {
      // Ignore lỗi nếu không tìm thấy restart info hoặc lỗi database
      console.error('Error checking restart notification:', err.message);
    }
  }

  return bots;
};

module.exports = {
  login
};