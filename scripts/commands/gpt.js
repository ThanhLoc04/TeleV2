const axios = require('axios');

module.exports = {
  config: {
    name: "gpt",
    aliases: ["ai", "ask", "chat"],
    version: "1.0.0",
    author: "LocDev",
    description: "Trò chuyện với GPT-5 với web search và xem ảnh",
    prefix: "both",
    guide: [
      "",
      "gpt <câu hỏi> — Trò chuyện với GPT-5",
      "gpt (reply ảnh) <câu hỏi> — Phân tích ảnh với GPT-5",
      "Reply tin nhắn của bot để tiếp tục trò chuyện",
      "Ví dụ: gpt giải thích về AI",
      "Ví dụ: (reply ảnh) gpt ảnh này là gì?"
    ],
    cooldown: 5,
    type: "anyone",
    category: "AI"
  },
  lang: {
    vi: {
      needPrompt: "❗ Vui lòng nhập câu hỏi hoặc prompt.",
      processing: "⏳ Đang xử lý...",
      noImage: "❌ Không tìm thấy ảnh trong tin nhắn.",
      error: "❌ Đã xảy ra lỗi khi gọi GPT-5.",
      apiError: "❌ API không phản hồi hoặc có lỗi.",
      emptyResponse: "❌ GPT-5 không trả về kết quả."
    },
    en: {
      needPrompt: "❗ Please enter a question or prompt.",
      processing: "⏳ Processing...",
      noImage: "❌ No image found in the message.",
      error: "❌ An error occurred while calling GPT-5.",
      apiError: "❌ API did not respond or has an error.",
      emptyResponse: "❌ GPT-5 returned no result."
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
      const userId = String(msg.from.id);
      const prompt = args.join(' ').trim();

      // Kiểm tra xem có ảnh trong message hiện tại hoặc reply message
      let imageUrl = null;
      const messageWithPhoto = msg.photo || msg.reply_to_message?.photo;
      
      if (messageWithPhoto) {
        // Lấy ảnh lớn nhất (phần tử cuối cùng trong array)
        const largestPhoto = Array.isArray(messageWithPhoto) 
          ? messageWithPhoto[messageWithPhoto.length - 1]
          : messageWithPhoto;
        
        if (largestPhoto && largestPhoto.file_id) {
          try {
            // Lấy file info từ Telegram
            const fileInfo = await bot.getFile(largestPhoto.file_id);
            // Tạo URL công khai cho ảnh
            imageUrl = `https://api.telegram.org/file/bot${bot.token}/${fileInfo.file_path}`;
          } catch (err) {
            console.error('Error getting image file:', err);
          }
        }
      }

      // Nếu có ảnh nhưng không có prompt, thông báo
      if (imageUrl && !prompt) {
        return response.reply(cur.needPrompt);
      }

      // Nếu không có prompt và không có ảnh
      if (!prompt && !imageUrl) {
        return response.reply(cur.needPrompt);
      }

      // Gửi tin nhắn "đang xử lý"
      const waitMsg = await response.reply(cur.processing);

      // Xây dựng URL API
      const baseUrl = 'https://zygomorphic-gert-theoneshikaki-ed058a37.koyeb.app/chat';
      let apiUrl;

      if (imageUrl && prompt) {
        // URL cho image prompt
        apiUrl = `${baseUrl}?uid=${encodeURIComponent(userId)}&imageurl=${encodeURIComponent(imageUrl)}&prompt=${encodeURIComponent(prompt)}`;
      } else {
        // URL cho text prompt
        apiUrl = `${baseUrl}?uid=${encodeURIComponent(userId)}&prompt=${encodeURIComponent(prompt)}`;
      }

      // Gọi API
      let apiResponse;
      try {
        apiResponse = await axios.get(apiUrl, {
          timeout: 60000, // 60 giây timeout
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }
        });
      } catch (err) {
        // Xóa tin nhắn "đang xử lý"
        try {
          if (waitMsg && waitMsg.message_id) {
            await bot.deleteMessage(chatId, waitMsg.message_id);
          }
        } catch {}

        if (err.response) {
          console.error('API Error Response:', err.response.status, err.response.data);
          return response.reply(`${cur.apiError} (${err.response.status})`);
        } else if (err.request) {
          console.error('API Request Error:', err.message);
          return response.reply(`${cur.apiError}: ${err.message}`);
        } else {
          console.error('API Error:', err.message);
          return response.reply(cur.apiError);
        }
      }

      // Xóa tin nhắn "đang xử lý"
      try {
        if (waitMsg && waitMsg.message_id) {
          await bot.deleteMessage(chatId, waitMsg.message_id);
        }
      } catch {}

      // Xử lý response
      const data = apiResponse.data;
      let responseText = '';

      // Kiểm tra các định dạng response có thể có
      if (typeof data === 'string') {
        responseText = data;
      } else if (data && typeof data === 'object') {
        // Thử các key phổ biến
        responseText = data.response || data.text || data.message || data.content || 
                      data.answer || data.result || JSON.stringify(data);
      }

      if (!responseText || responseText.trim().length === 0) {
        return response.reply(cur.emptyResponse);
      }

      // Giới hạn độ dài tin nhắn (Telegram giới hạn 4096 ký tự)
      let sentMsg;
      if (responseText.length > 4096) {
        // Chia nhỏ tin nhắn
        const chunks = [];
        for (let i = 0; i < responseText.length; i += 4096) {
          chunks.push(responseText.substring(i, i + 4096));
        }
        
        // Gửi từng phần
        for (let i = 0; i < chunks.length; i++) {
          if (i === 0) {
            sentMsg = await response.reply(chunks[i]);
          } else {
            await response.send(chunks[i]);
          }
        }
      } else {
        sentMsg = await response.reply(responseText);
      }

      // Lưu reply data để có thể reply liên tục
      if (sentMsg && sentMsg.message_id && global.tele?.replies) {
        global.tele.replies.set(sentMsg.message_id, {
          config: { name: module.exports.config.name },
          author: msg.from.id,
          messageID: sentMsg.message_id,
          data: { userId }
        });
      }

    } catch (err) {
      console.error('GPT command error:', err);
      await response.reply(cur.error || '');
    }
  },

  onReply: async ({ bot, response, msg, data, replyMsg, chatId, userId }) => {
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

    // Kiểm tra author - chỉ user đã gửi prompt mới có thể reply
    if (!data || !data.author) return;
    if (msg.from.id !== data.author) return;

    // Lấy prompt từ tin nhắn reply (text hoặc caption)
    const prompt = (msg.text || msg.caption || "").trim();
    
    if (!prompt) {
      return response.reply(cur.needPrompt);
    }

    // Kiểm tra xem có ảnh trong message reply không
    let imageUrl = null;
    if (msg.photo) {
      const largestPhoto = Array.isArray(msg.photo) 
        ? msg.photo[msg.photo.length - 1]
        : msg.photo;
      
      if (largestPhoto && largestPhoto.file_id) {
        try {
          const fileInfo = await bot.getFile(largestPhoto.file_id);
          imageUrl = `https://api.telegram.org/file/bot${bot.token}/${fileInfo.file_path}`;
        } catch (err) {
          console.error('Error getting image file:', err);
        }
      }
    }

    // Gửi tin nhắn "đang xử lý"
    const waitMsg = await response.reply(cur.processing);

    // Lấy userId từ data hoặc từ msg
    const targetUserId = data.data?.userId || String(msg.from.id);

    // Xây dựng URL API
    const baseUrl = 'https://zygomorphic-gert-theoneshikaki-ed058a37.koyeb.app/chat';
    let apiUrl;

    if (imageUrl && prompt) {
      // URL cho image prompt
      apiUrl = `${baseUrl}?uid=${encodeURIComponent(targetUserId)}&imageurl=${encodeURIComponent(imageUrl)}&prompt=${encodeURIComponent(prompt)}`;
    } else {
      // URL cho text prompt
      apiUrl = `${baseUrl}?uid=${encodeURIComponent(targetUserId)}&prompt=${encodeURIComponent(prompt)}`;
    }

    // Gọi API
    let apiResponse;
    try {
      apiResponse = await axios.get(apiUrl, {
        timeout: 60000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });
    } catch (err) {
      // Xóa tin nhắn "đang xử lý"
      try {
        if (waitMsg && waitMsg.message_id) {
          await bot.deleteMessage(chatId, waitMsg.message_id);
        }
      } catch {}

      if (err.response) {
        console.error('API Error Response:', err.response.status, err.response.data);
        return response.reply(`${cur.apiError} (${err.response.status})`);
      } else if (err.request) {
        console.error('API Request Error:', err.message);
        return response.reply(`${cur.apiError}: ${err.message}`);
      } else {
        console.error('API Error:', err.message);
        return response.reply(cur.apiError);
      }
    }

    // Xóa tin nhắn "đang xử lý"
    try {
      if (waitMsg && waitMsg.message_id) {
        await bot.deleteMessage(chatId, waitMsg.message_id);
      }
    } catch {}

    // Xử lý response
    const responseData = apiResponse.data;
    let responseText = '';

    if (typeof responseData === 'string') {
      responseText = responseData;
    } else if (responseData && typeof responseData === 'object') {
      responseText = responseData.response || responseData.text || responseData.message || 
                    responseData.content || responseData.answer || responseData.result || 
                    JSON.stringify(responseData);
    }

    if (!responseText || responseText.trim().length === 0) {
      return response.reply(cur.emptyResponse);
    }

    // Gửi response và lưu reply data để tiếp tục reply
    let sentMsg;
    if (responseText.length > 4096) {
      const chunks = [];
      for (let i = 0; i < responseText.length; i += 4096) {
        chunks.push(responseText.substring(i, i + 4096));
      }
      
      for (let i = 0; i < chunks.length; i++) {
        if (i === 0) {
          sentMsg = await response.reply(chunks[i]);
        } else {
          await response.send(chunks[i]);
        }
      }
    } else {
      sentMsg = await response.reply(responseText);
    }

    // Lưu reply data để có thể reply liên tục
    if (sentMsg && sentMsg.message_id && global.tele?.replies) {
      global.tele.replies.set(sentMsg.message_id, {
        config: { name: module.exports.config.name },
        author: msg.from.id,
        messageID: sentMsg.message_id,
        data: { userId: targetUserId }
      });
    }
  }
};
