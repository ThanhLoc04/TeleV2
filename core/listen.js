const fs = require('fs');
const path = require('path');
const moment = require('moment-timezone');
const { colors } = require('../func/colors.js');
const { R } = require('./system/response');

// Cache bot info để tránh gọi getMe() nhiều lần
let botInfoCache = null;

// Hàm tự động react cảm xúc với hiệu ứng động ngẫu nhiên
const autoReact = async (bot, msg, chatId) => {
  try {
    if (msg.new_chat_members || msg.left_chat_member || msg.via_bot) { return; }

    if (!msg.message_id) { return; }

    if (!botInfoCache) { botInfoCache = await bot.getMe().catch(() => null);}

    if (msg.from && botInfoCache && msg.from.id === botInfoCache.id) { return;}

    // Danh sách nhiều cảm xúc được Telegram Bot API hỗ trợ
    const allReactions = [
      { type: 'emoji', emoji: '👍' },   // Thumbs up
      { type: 'emoji', emoji: '❤️' },   // Heart
      { type: 'emoji', emoji: '🔥' },   // Fire
      { type: 'emoji', emoji: '⚡' },   // Lightning
      { type: 'emoji', emoji: '😮' },   // Face with open mouth
      { type: 'emoji', emoji: '😢' },   // Crying face
      { type: 'emoji', emoji: '🎉' },   // Party popper
      { type: 'emoji', emoji: '🤔' },   // Thinking face
      { type: 'emoji', emoji: '👎' },   // Thumbs down
      { type: 'emoji', emoji: '😄' },   // Grinning face with smiling eyes
      { type: 'emoji', emoji: '😂' },   // Face with tears of joy
      { type: 'emoji', emoji: '👍' },   // Thumbs up
      { type: 'emoji', emoji: '❤️' },   // Heart
      { type: 'emoji', emoji: '🔥' },   // Fire
      { type: 'emoji', emoji: '⚡' },   // Lightning
      { type: 'emoji', emoji: '😮' },   // Face with open mouth
      { type: 'emoji', emoji: '🎉' },   // Party popper
      { type: 'emoji', emoji: '🤔' },   // Thinking face
      { type: 'emoji', emoji: '👎' },   // Thumbs down
      { type: 'emoji', emoji: '😄' },   // Grinning face
      { type: 'emoji', emoji: '😂' },   // Tears of joy
      { type: 'emoji', emoji: '👍' },   // Thumbs up
      { type: 'emoji', emoji: '❤️' },   // Heart
      { type: 'emoji', emoji: '🔥' },   // Fire
      { type: 'emoji', emoji: '⚡' },   // Lightning
      { type: 'emoji', emoji: '😮' },   // Face with open mouth
      { type: 'emoji', emoji: '🎉' },   // Party popper
      { type: 'emoji', emoji: '🤔' }    // Thinking face
    ];

    // Loại bỏ trùng trong danh sách để có nhiều lựa chọn khác nhau
    const uniqueReactions = [];
    const seenEmojis = new Set();
    for (const reaction of allReactions) {
      if (!seenEmojis.has(reaction.emoji)) {
        seenEmojis.add(reaction.emoji);
        uniqueReactions.push(reaction);
      }
    }

    // Chọn 4 cảm xúc ngẫu nhiên không trùng nhau
    const selectedIndices = new Set();
    while (selectedIndices.size < 4 && selectedIndices.size < uniqueReactions.length) {
      selectedIndices.add(Math.floor(Math.random() * uniqueReactions.length));
    }
    const selectedReactions = Array.from(selectedIndices).map(idx => uniqueReactions[idx]);

    // Thử gửi 4 cảm xúc cùng lúc với hiệu ứng động
    await bot.setMessageReaction(chatId, msg.message_id, {
      reaction: selectedReactions,
      is_big: true
    }).catch((error) => {
      // Nếu bị lỗi REACTIONS_TOO_MANY, fallback về 1 reaction ngẫu nhiên
      if (error.response?.body?.description?.includes('REACTIONS_TOO_MANY') || 
          error.response?.body?.description?.includes('REACTION_INVALID')) {
        const singleReaction = selectedReactions[Math.floor(Math.random() * selectedReactions.length)];
        bot.setMessageReaction(chatId, msg.message_id, {
          reaction: [singleReaction],
          is_big: true
        }).catch(() => {});
      }
    });
  } catch (error) { console.error('Error in autoReact:', error); }
};

// Helper function để log messages
const logMessage = (msg, chatId, userId) => {
  try {
    const time = moment.tz(global.settings?.timeZone || 'Asia/Ho_Chi_Minh').format("HH:mm:ss DD/MM/YYYY");
    const chatType = msg.chat?.type || 'unknown';
    const chatTitle = msg.chat?.title || msg.chat?.first_name || `Chat ${chatId}`;
    const userName = msg.from ? `${msg.from.first_name || ''} ${msg.from.last_name || ''}`.trim() || msg.from.username || `User ${userId}` : 'Unknown';
    
    let msgType = 'MESSAGE';
    let msgTypeColor = colors.white;
    let msgContent = '';
    
    if (msg.text) {
      msgType = 'TEXT';
      msgTypeColor = colors.cyanBright;
      msgContent = msg.text.length > 100 ? msg.text.substring(0, 100) + '...' : msg.text;
    } else if (msg.photo) {
      msgType = 'PHOTO';
      msgTypeColor = colors.magenta;
      msgContent = `[Photo] ${msg.caption || 'No caption'}`;
    } else if (msg.video) {
      msgType = 'VIDEO';
      msgTypeColor = colors.blueBright;
      msgContent = `[Video] ${msg.caption || 'No caption'}`;
    } else if (msg.audio) {
      msgType = 'AUDIO';
      msgTypeColor = colors.yellowBright;
      msgContent = `[Audio] ${msg.audio.title || 'No title'}`;
    } else if (msg.document) {
      msgType = 'DOCUMENT';
      msgTypeColor = colors.cyan;
      msgContent = `[Document] ${msg.document.file_name || 'Unknown file'}`;
    } else if (msg.sticker) {
      msgType = 'STICKER';
      msgTypeColor = colors.greenBright;
      msgContent = '[Sticker]';
    } else if (msg.voice) {
      msgType = 'VOICE';
      msgTypeColor = colors.yellow;
      msgContent = '[Voice]';
    } else if (msg.location) {
      msgType = 'LOCATION';
      msgTypeColor = colors.blue;
      msgContent = `[Location] ${msg.location.latitude}, ${msg.location.longitude}`;
    } else {
      msgType = 'OTHER';
      msgTypeColor = colors.gray;
      msgContent = '[Other message type]';
    }

    // Kiểm tra nếu là command
    const prefix = global.settings?.prefix || '/';
    if (msg.text && msg.text.startsWith(prefix)) {
      msgType = 'COMMAND';
      msgTypeColor = colors.hex('#FFD700'); // Gold color
      msgContent = msg.text;
    }

    const separator = colors.gray("────────────────────────────────────────────");
    const timeStr = colors.gray(`[${time}]`);
    const chatStr = colors.white(`Chat: ${colors.cyan(chatTitle)} ${colors.gray(`(${chatType})`)}`);
    const userStr = colors.white(`User: ${colors.greenBright(userName)} ${colors.gray(`[ID: ${userId}]`)}`);
    const chatIdStr = colors.white(`Chat ID: ${colors.yellow(String(chatId))}`);
    const contentStr = colors.white(`Content: ${colors.white(msgContent)}`);

    console.log([
      separator,
      `${timeStr} ${msgTypeColor(msgType)}`,
      chatStr,
      userStr,
      chatIdStr,
      contentStr,
      separator
    ].join('\n'));
  } catch (err) {
    // Ignore logging errors
  }
};

const listen = async (bot) => {
  bot.on('message', async (msg) => {
    try {
      const chatId = msg.chat.id;
      const userId = msg.from.id;
      const response = new R(bot, msg);

      if (msg.chat.type !== 'private') {
        const assignedIndex = Math.abs(chatId) % bot.totalBots;
        if (bot.index !== assignedIndex) {
          return;
        }
      }

      // Log tất cả messages (trừ welcome/leave vì đã có event handler)
      if (!msg.new_chat_members && !msg.left_chat_member) {
        logMessage(msg, chatId, userId);
      }

      // Tự động react cảm xúc với hiệu ứng động ngẫu nhiên
      await autoReact(bot, msg, chatId);

      const handlersPath = path.join(__dirname, 'handle');
      const files = fs.readdirSync(handlersPath);
      for (const file of files) {
        if (file.endsWith('.js')) {
          const fullPath = path.join(handlersPath, file);
          const handlerModule = await import(`file://${fullPath}?update=${Date.now()}`);
          const handlerName = path.basename(file, '.js');
          const handler = handlerModule[handlerName];

          if (typeof handler === 'function') {
            await handler({ bot, msg, chatId, userId, response });
          } else {
            console.warn(`Handler ${file} does not export a function named "${handlerName}".`);
          }
        }
      }
    } catch (error) {
      console.error('Error in message handler:', error);
    }
  });
};

module.exports = {
  listen
};
