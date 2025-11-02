module.exports = {
    config: {
      name: "info",
      aliases: ["userinfo", "whois"],
      version: "1.0.0",
      author: "LocDev",
      description: "Hiển thị thông tin đầy đủ của người dùng Telegram",
      prefix: "both",
      guide: [
        "",
        "info — Lấy thông tin của bạn",
        "info (reply user) — Lấy thông tin của người được reply"
      ],
      cooldown: 3,
      type: "anyone",
      category: "utility"
    },
    lang: {
      vi: {
        unknownUser: "Người dùng không xác định",
        loading: "⏳ Đang tải thông tin...",
        userInfo: "📋 THÔNG TIN NGƯỜI DÙNG",
        userID: "🆔 User ID",
        fullName: "👤 Tên đầy đủ",
        firstName: "📛 Tên",
        lastName: "📛 Họ",
        username: "💬 Username",
        language: "🌐 Ngôn ngữ",
        isBot: "🤖 Là Bot",
        isPremium: "⭐ Premium",
        exp: "⭐ Kinh nghiệm",
        money: "💰 Tiền",
        avatar: "🖼️ Avatar",
        noAvatar: "Không có avatar",
        createdAt: "📅 Tạo lúc",
        updatedAt: "🔄 Cập nhật lúc",
        banned: "🚫 Bị cấm",
        settings: "⚙️ Cài đặt",
        data: "💾 Dữ liệu",
        notInDatabase: "Chưa có trong database",
        error: "❌ Đã xảy ra lỗi khi lấy thông tin người dùng."
      },
      en: {
        unknownUser: "Unknown user",
        loading: "⏳ Loading user information...",
        userInfo: "📋 USER INFORMATION",
        userID: "🆔 User ID",
        fullName: "👤 Full Name",
        firstName: "📛 First Name",
        lastName: "📛 Last Name",
        username: "💬 Username",
        language: "🌐 Language",
        isBot: "🤖 Is Bot",
        isPremium: "⭐ Premium",
        exp: "⭐ Experience",
        money: "💰 Money",
        avatar: "🖼️ Avatar",
        noAvatar: "No avatar",
        createdAt: "📅 Created At",
        updatedAt: "🔄 Updated At",
        banned: "🚫 Banned",
        settings: "⚙️ Settings",
        data: "💾 Data",
        notInDatabase: "Not in database",
        error: "❌ An error occurred while getting user information."
      }
    },
  
    onStart: async ({ bot, response, msg, chatId, args }) => {
      // Lấy ngôn ngữ từ chat settings hoặc global settings
      let language = global.settings?.language;
      try {
        if (chatId && global.db?.chatsData) {
          const chatData = await global.db.chatsData.get(chatId);
          if (chatData?.settings?.language) {
            language = chatData.settings.language;
          }
        }
      } catch {}
  
      const pack = module.exports.lang || {};
      const cur = pack[language] || pack.vi || pack.en || {};
  
      try {
        // Xác định user target (từ reply hoặc từ message)
        let targetUser = msg.reply_to_message?.from || msg.from;
        
        if (!targetUser || !targetUser.id) {
          return response.reply(cur.unknownUser);
        }
  
        const userId = String(targetUser.id);
        const userName = `${targetUser.first_name || ''} ${targetUser.last_name || ''}`.trim() || targetUser.username || cur.unknownUser;
  
        // Gửi loading message
        const loadingMsg = await response.reply(cur.loading);
  
        // Lấy thông tin từ Telegram API
        let telegramInfo = null;
        try {
          const chat = await bot.getChat(userId);
          telegramInfo = {
            firstName: chat.first_name || '',
            lastName: chat.last_name || '',
            username: chat.username || null,
            languageCode: chat.language_code || null,
            isBot: chat.is_bot || false,
            isPremium: chat.is_premium || false
          };
        } catch (err) {
          // Nếu không lấy được từ API, dùng thông tin từ message
          telegramInfo = {
            firstName: targetUser.first_name || '',
            lastName: targetUser.last_name || '',
            username: targetUser.username || null,
            languageCode: targetUser.language_code || null,
            isBot: targetUser.is_bot || false,
            isPremium: targetUser.is_premium || false
          };
        }
  
        // Lấy thông tin từ database
        let dbInfo = null;
        let dbData = null;
        try {
          if (global.db?.usersData) {
            dbData = await global.db.usersData.get(userId);
            if (dbData) {
              dbInfo = {
                exp: dbData.exp || 0,
                money: dbData.money || 0,
                banned: dbData.banned || {},
                settings: dbData.settings || {},
                data: dbData.data || {},
                createdAt: dbData.createdAt || null,
                updatedAt: dbData.updatedAt || null
              };
            }
          }
        } catch (err) {
          console.error('Error getting user from database:', err);
        }
  
        // Lấy avatar (file_id hoặc URL)
        let avatarFileId = null;
        let avatarUrl = null;
        try {
          const photos = await bot.getUserProfilePhotos(userId, { limit: 1 });
          if (photos.total_count > 0 && photos.photos.length > 0) {
            // Lấy file_id của ảnh lớn nhất (phần tử cuối cùng trong array)
            const largestPhoto = photos.photos[0];
            avatarFileId = largestPhoto[largestPhoto.length - 1].file_id;
            
            // Fallback: lấy URL nếu cần
            try {
              const file = await bot.getFile(avatarFileId);
              avatarUrl = `https://api.telegram.org/file/bot${bot.token}/${file.file_path}`;
            } catch {}
          }
        } catch (err) {
          console.error('Error getting avatar:', err);
        }

        // Format số tiền và exp
        const formatNumber = (num) => {
          if (!num) return '0';
          return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        };

        // Xây dựng message
        const fullName = `${telegramInfo.firstName} ${telegramInfo.lastName}`.trim() || telegramInfo.username || cur.unknownUser;
        
        let infoText = `<b>${cur.userInfo}</b>\n\n`;
        infoText += `<b>${cur.userID}:</b> <code>${userId}</code>\n`;
        infoText += `<b>${cur.fullName}:</b> ${fullName}\n`;
        
        if (telegramInfo.firstName) {
          infoText += `<b>${cur.firstName}:</b> ${telegramInfo.firstName}\n`;
        }
        if (telegramInfo.lastName) {
          infoText += `<b>${cur.lastName}:</b> ${telegramInfo.lastName}\n`;
        }
        if (telegramInfo.username) {
          infoText += `<b>${cur.username}:</b> @${telegramInfo.username}\n`;
        }
        if (telegramInfo.languageCode) {
          infoText += `<b>${cur.language}:</b> ${telegramInfo.languageCode.toUpperCase()}\n`;
        }
        infoText += `<b>${cur.isBot}:</b> ${telegramInfo.isBot ? '✅ Yes' : '❌ No'}\n`;
        if (telegramInfo.isPremium !== undefined) {
          infoText += `<b>${cur.isPremium}:</b> ${telegramInfo.isPremium ? '✅ Yes' : '❌ No'}\n`;
        }

        // Thông tin từ database
        if (dbInfo) {
          infoText += `\n<b>━━━ ${cur.data} ━━━</b>\n`;
          infoText += `<b>${cur.exp}:</b> ${formatNumber(dbInfo.exp)}\n`;
          infoText += `<b>${cur.money}:</b> ${formatNumber(dbInfo.money)}\n`;
          
          if (dbInfo.createdAt) {
            infoText += `<b>${cur.createdAt}:</b> ${dbInfo.createdAt}\n`;
          }
          if (dbInfo.updatedAt) {
            infoText += `<b>${cur.updatedAt}:</b> ${dbInfo.updatedAt}\n`;
          }

          const bannedKeys = Object.keys(dbInfo.banned || {});
          if (bannedKeys.length > 0) {
            infoText += `<b>${cur.banned}:</b> ✅ Yes\n`;
          }

          const settingsKeys = Object.keys(dbInfo.settings || {});
          if (settingsKeys.length > 0) {
            infoText += `<b>${cur.settings}:</b> ${settingsKeys.length} setting(s)\n`;
          }

          const dataKeys = Object.keys(dbInfo.data || {});
          if (dataKeys.length > 0) {
            infoText += `<b>${cur.data}:</b> ${dataKeys.length} item(s)\n`;
          }
        } else {
          infoText += `\n<b>━━━ ${cur.data} ━━━</b>\n`;
          infoText += `<i>${cur.notInDatabase}</i>\n`;
        }

        // Xóa loading message
        try {
          if (loadingMsg && loadingMsg.message_id) {
            await bot.deleteMessage(chatId, loadingMsg.message_id);
          }
        } catch {}

        // Gửi ảnh avatar với caption là thông tin, hoặc chỉ gửi text nếu không có avatar
        if (avatarFileId) {
          // Gửi ảnh bằng file_id (cách nhanh nhất)
          await response.photo(avatarFileId, {
            caption: infoText,
            parse_mode: 'HTML'
          });
        } else if (avatarUrl) {
          // Fallback: gửi ảnh bằng URL
          await response.photo(avatarUrl, {
            caption: infoText,
            parse_mode: 'HTML'
          });
        } else {
          // Không có avatar, chỉ gửi text
          await response.reply(infoText, { 
            parse_mode: 'HTML',
            disable_web_page_preview: true
          });
        }
  
      } catch (err) {
        console.error('Info command error:', err);
        await response.reply(cur.error || '');
      }
    }
  };