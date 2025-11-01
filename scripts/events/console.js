const moment = require('moment-timezone');
const { colors } = require('../../func/colors.js');

module.exports = {
  config: {
    name: "console",
    description: "Ghi nhận và hiển thị tất cả sự kiện từ bot",
    type: ["welcome", "leave"],
    author: "LocDev"
  },

  onStart: async ({ bot, msg, chatId, response }) => {
    try {
      const time = moment.tz(global.settings?.timeZone || 'Asia/Ho_Chi_Minh').format("HH:mm:ss DD/MM/YYYY");
      const chatIdStr = String(chatId);
      
      // Xác định loại sự kiện
      let eventType = "UNKNOWN";
      let eventData = {};
      
      if (msg.new_chat_members) {
        eventType = "WELCOME";
        const members = msg.new_chat_members.map(m => ({
          id: m.id,
          name: `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.username || `User ${m.id}`,
          username: m.username || 'N/A',
          isBot: m.is_bot || false
        }));
        eventData = {
          type: "new_member",
          members: members,
          count: members.length
        };
      } else if (msg.left_chat_member) {
        eventType = "LEAVE";
        const member = msg.left_chat_member;
        eventData = {
          type: "member_left",
          member: {
            id: member.id,
            name: `${member.first_name || ''} ${member.last_name || ''}`.trim() || member.username || `User ${member.id}`,
            username: member.username || 'N/A',
            isBot: member.is_bot || false
          },
          leftBy: msg.from ? {
            id: msg.from.id,
            name: `${msg.from.first_name || ''} ${msg.from.last_name || ''}`.trim() || msg.from.username || `User ${msg.from.id}`,
            isSelf: msg.from.id === member.id
          } : null
        };
      }

      // Lấy thông tin chat
      let chatInfo = {};
      try {
        const chat = await bot.getChat(chatId);
        chatInfo = {
          id: chat.id,
          type: chat.type,
          title: chat.title || chat.first_name || 'N/A',
          username: chat.username || 'N/A'
        };
      } catch (err) {
        chatInfo = {
          id: chatIdStr,
          type: msg.chat?.type || 'unknown',
          title: msg.chat?.title || msg.chat?.first_name || 'N/A',
          error: err.message
        };
      }

      // Format log message với màu sắc
      const separator = colors.gray("════════════════════════════════════════");
      const timeStr = colors.gray(`[${time}]`);
      
      let eventTypeColor = colors.white;
      if (eventType === "WELCOME") {
        eventTypeColor = colors.greenBright;
      } else if (eventType === "LEAVE") {
        eventTypeColor = colors.redBright;
      }

      const logParts = [
        separator,
        `${timeStr} ${eventTypeColor(eventType)}`,
        colors.white(`Chat: ${colors.cyan(chatInfo.title)} ${colors.gray(`(${chatInfo.type})`)}`),
        colors.white(`Chat ID: ${colors.yellow(chatIdStr)}`),
      ];

      if (eventType === "WELCOME") {
        logParts.push(colors.white(`Members joined: ${colors.greenBright(eventData.count.toString())}`));
        eventData.members.forEach((m, idx) => {
          const memberName = colors.greenBright(m.name);
          const memberUsername = colors.gray(`(${m.username})`);
          const memberId = colors.yellow(`[ID: ${m.id}]`);
          const botTag = m.isBot ? colors.magenta(' [BOT]') : '';
          logParts.push(colors.white(`  ${idx + 1}. ${memberName} ${memberUsername} ${memberId}${botTag}`));
        });
      } else if (eventType === "LEAVE") {
        const memberName = colors.redBright(eventData.member.name);
        const memberUsername = colors.gray(`(${eventData.member.username})`);
        const memberId = colors.yellow(`[ID: ${eventData.member.id}]`);
        logParts.push(colors.white(`Member left: ${memberName} ${memberUsername} ${memberId}`));
        if (eventData.member.isBot) {
          logParts.push(colors.white(`  → ${colors.magenta('This is a BOT')}`));
        }
        if (eventData.leftBy && !eventData.leftBy.isSelf) {
          const removerName = colors.redBright(eventData.leftBy.name);
          const removerId = colors.yellow(`[ID: ${eventData.leftBy.id}]`);
          logParts.push(colors.white(`  → Removed by: ${removerName} ${removerId}`));
        } else {
          logParts.push(colors.white(`  → ${colors.gray('Left voluntarily')}`));
        }
      }

      logParts.push(separator);

      // Luôn in ra console (không cần devMode)
      console.log(logParts.join('\n'));
      
      // Tạo logLines để lưu file (không có màu)
      const logLines = [
        "════════════════════════════════════════",
        `[${time}] ${eventType}`,
        `Chat: ${chatInfo.title} (${chatInfo.type})`,
        `Chat ID: ${chatIdStr}`,
      ];

      if (eventType === "WELCOME") {
        logLines.push(`Members joined: ${eventData.count}`);
        eventData.members.forEach((m, idx) => {
          logLines.push(`  ${idx + 1}. ${m.name} (${m.username}) [ID: ${m.id}]${m.isBot ? ' [BOT]' : ''}`);
        });
      } else if (eventType === "LEAVE") {
        logLines.push(`Member left: ${eventData.member.name} (${eventData.member.username}) [ID: ${eventData.member.id}]`);
        if (eventData.member.isBot) {
          logLines.push(`  → This is a BOT`);
        }
        if (eventData.leftBy && !eventData.leftBy.isSelf) {
          logLines.push(`  → Removed by: ${eventData.leftBy.name} [ID: ${eventData.leftBy.id}]`);
        } else {
          logLines.push(`  → Left voluntarily`);
        }
      }

      logLines.push("════════════════════════════════════════");

      // Lưu vào file log (tùy chọn, có thể bật trong settings)
      const saveToFile = global.settings?.consoleLogToFile !== false; // Mặc định là true
      if (saveToFile) {
        const fs = require('fs');
        const path = require('path');
        const logDir = path.join(process.cwd(), 'logger');
        const logFile = path.join(logDir, 'events.log');
        
        try {
          if (!fs.existsSync(logDir)) {
            fs.mkdirSync(logDir, { recursive: true });
          }
          
          const logEntry = logLines.join('\n') + '\n\n';
          fs.appendFileSync(logFile, logEntry, 'utf8');
        } catch (err) {
          // Ignore file write errors
        }
      }

    } catch (error) {
      console.error('[Console Event Error]:', error);
    }
  }
};

