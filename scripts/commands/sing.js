const axios = require("axios");
const ytSearch = require("yt-search");
const fs = require("fs");
const path = require("path");
const os = require("os");

module.exports = {
  config: {
    name: "sing",
    aliases: ["song", "music"],
    version: "3.2",
    author: "LocDev",
    description: "Phát audio/video từ YouTube sử dụng TheOne API",
    prefix: true,
    guide: [
      "",
      "sing <tên bài hát hoặc link YouTube> [audio|video]",
      "Ví dụ: sing shape of you audio",
      "Ví dụ: sing https://youtu.be/dQw4w9WgXcQ video"
    ],
    cooldown: 5,
    type: "anyone",
    category: "media"
  },

  lang: {
    vi: {
      needInput: "❗ Vui lòng nhập tên bài hát hoặc link YouTube.",
      searching: "🔍 Đang tìm kiếm...",
      notFound: "❌ Không tìm thấy kết quả trên YouTube.",
      processing: "⏳ Đang xử lý...",
      fetchFailed: "❌ Không thể lấy thông tin media.",
      errorPrefix: "❌ Lỗi: ",
      titleLabel: "🎶",
      channelLabel: "📺 Kênh:",
      videoIdLabel: "🆔 Video ID:",
      sizeLabel: "📦 Kích thước:",
      qualityLabel: "📌 Chất lượng:",
      na: "N/A",
      selectVideo: "📹 Chọn video bạn muốn tải:",
      selectAudio: "🎵 Chọn audio bạn muốn tải:",
      downloading: "⏳ Đang tải xuống...",
      processing: "⏳ Đang xử lý yêu cầu của bạn...",
      replyHint: "💬 Reply tin nhắn này với số từ 1-5 để chọn:",
      invalidChoice: "❌ Vui lòng reply tin nhắn với số từ 1-5.",
      invalidNumber: "❌ Số không hợp lệ. Vui lòng chọn số từ 1-5."
    },
    en: {
      needInput: "❗ Please provide a song name or YouTube link.",
      searching: "🔍 Searching...",
      notFound: "❌ No YouTube results found.",
      processing: "⏳ Processing...",
      fetchFailed: "❌ Failed to fetch media info.",
      errorPrefix: "❌ Error: ",
      titleLabel: "🎶",
      channelLabel: "📺 Channel:",
      videoIdLabel: "🆔 Video ID:",
      sizeLabel: "📦 Size:",
      qualityLabel: "📌 Quality:",
      na: "N/A",
      selectVideo: "📹 Select video to download:",
      selectAudio: "🎵 Select audio to download:",
      downloading: "⏳ Downloading...",
      processing: "⏳ Processing your request...",
      replyHint: "💬 Reply this message with a number from 1-5 to select:",
      invalidChoice: "❌ Please reply the message with a number from 1-5.",
      invalidNumber: "❌ Invalid number. Please choose a number from 1-5."
    }
  },

  // Hàm download và gửi file
  async downloadAndSend({ response, videoUrl, type, cur }) {
    // Gửi action typing/uploading
    await response.action(type === "audio" ? "upload_audio" : "upload_video");

    // Lấy download link từ API
    const base = "http://theone-api-3416.ddnsgeek.com:3040";
    const apiUrl = `${base}/?url=${encodeURIComponent(videoUrl)}&format=${type === "audio" ? "m4a" : "mp4"}${type === "video" ? "&quality=480p" : ""}`;
    
    await response.action("typing");
    const res = await axios.get(apiUrl, { timeout: 30000 });
    const data = res.data;

    if (data.status !== "ok" || !data.downloadLink) {
      return response.reply(cur.fetchFailed || "");
    }

    // Tạo caption với thông tin
    const caption = `${cur.titleLabel} <b>${data.title || cur.na}</b>\n${cur.channelLabel} ${data.channel || cur.na}\n${cur.videoIdLabel} ${data.videoId || cur.na}\n${cur.sizeLabel} ${data.size || cur.na}\n${cur.qualityLabel} ${data.quality || cur.na}`;

    // Tải file về trước để tránh lỗi "wrong type of the web page content"
    const fileExtension = type === "audio" ? ".m4a" : ".mp4";
    const tempFileName = `temp_${Date.now()}_${Math.random().toString(36).substring(7)}${fileExtension}`;
    const tempFilePath = path.join(os.tmpdir(), tempFileName);

    let tempFileCreated = false;
    try {
      // Tải file từ downloadLink
      const fileResponse = await axios({
        method: 'GET',
        url: data.downloadLink,
        responseType: 'stream',
        timeout: 60000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      // Lưu file tạm thời
      const writer = fs.createWriteStream(tempFilePath);
      fileResponse.data.pipe(writer);

      await new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', (err) => {
          // Xóa file nếu bị lỗi khi write
          fs.unlink(tempFilePath, () => {});
          reject(err);
        });
        // Handle stream errors
        fileResponse.data.on('error', (err) => {
          writer.destroy();
          fs.unlink(tempFilePath, () => {});
          reject(err);
        });
      });

      // Kiểm tra file đã được tạo và có kích thước
      if (!fs.existsSync(tempFilePath)) {
        throw new Error('File download failed');
      }
      const stats = fs.statSync(tempFilePath);
      if (stats.size === 0) {
        fs.unlinkSync(tempFilePath);
        throw new Error('Downloaded file is empty');
      }

      tempFileCreated = true;

      // Gửi file từ đường dẫn local
      if (type === "audio") {
        await response.audio(tempFilePath, {
          caption: caption,
          parse_mode: "HTML",
          title: data.title || "Audio",
          performer: data.channel || "Unknown"
        });
      } else {
        await response.video(tempFilePath, {
          caption: caption,
          parse_mode: "HTML"
        });
      }

      // Xóa file tạm thời sau khi gửi thành công (delay nhỏ để đảm bảo Telegram đã đọc xong)
      setTimeout(() => {
        fs.unlink(tempFilePath, (err) => {
          if (err) console.error(`Error deleting temp file: ${err.message}`);
        });
      }, 1000);

    } catch (fileErr) {
      // Xóa file tạm thời nếu có lỗi
      if (tempFileCreated && fs.existsSync(tempFilePath)) {
        fs.unlink(tempFilePath, (err) => {
          if (err) console.error(`Error deleting temp file on error: ${err.message}`);
        });
      }
      throw fileErr;
    }
  },

  onStart: async ({ response, args, chatId }) => {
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
      // Xác định type (audio hoặc video)
      let type = "audio";
      if (args.length > 1 && ["audio", "video"].includes(args[args.length - 1].toLowerCase())) {
        type = args.pop().toLowerCase();
      }

      const songName = args.join(" ");
      if (!songName) {
        return response.reply(cur.needInput || "");
      }

      // Kiểm tra nếu là link YouTube
      if (songName.startsWith("http")) {
        // Nếu là link, download trực tiếp
        const videoUrl = songName;
        await module.exports.downloadAndSend({ response, videoUrl, type, cur });
        return;
      }

      // Tìm kiếm trên YouTube
      await response.action("typing");
      const results = await ytSearch(songName);
      if (!results || !results.videos || !results.videos.length) {
        return response.reply(cur.notFound || "");
      }

      // Lấy 5 kết quả đầu tiên
      const videos = results.videos.slice(0, 5);

      const selectText = type === "audio" ? cur.selectAudio : cur.selectVideo;
      const qualityText = type === "video" ? " (480p)" : "";
      
      // Tạo caption cho ảnh đầu tiên
      const caption = `${selectText}${qualityText}\n\n` + videos.map((video, index) => {
        const duration = video.duration ? ` (${video.duration})` : "";
        return `${index + 1}. <b>${video.title}</b>${duration}\n   👤 ${video.author?.name || "Unknown"}`;
      }).join("\n\n") + `\n\n${cur.replyHint || "💬 Reply với số từ 1-5 để chọn:"}`;

      // Tạo mediaGroup với 5 thumbnails
      const mediaGroup = videos.map((video, index) => {
        // Lấy thumbnail URL (yt-search thường có thumbnail, image, hoặc thumbnails)
        const thumbnail = video.thumbnail || video.image || 
                         (video.thumbnails && video.thumbnails.length > 0 ? video.thumbnails[0].url : null) ||
                         `https://img.youtube.com/vi/${video.videoId}/maxresdefault.jpg`;
        
        return {
          type: "photo",
          media: thumbnail,
          caption: index === 0 ? caption : undefined, // Chỉ thêm caption vào ảnh đầu tiên
          parse_mode: "HTML"
        };
      });

      // Gửi mediaGroup
      const sentMessages = await response.mediaGroup(mediaGroup);
      
      // Lưu thông tin videos vào replies map (dùng message_id của tin nhắn đầu tiên)
      if (sentMessages && sentMessages.length > 0 && global.tele?.replies) {
        const firstMessageId = sentMessages[0].message_id;
        // Lưu tất cả message_id của mediaGroup để có thể xóa sau
        const allMessageIds = sentMessages.map(m => m.message_id);
        global.tele.replies.set(firstMessageId, {
          config: { name: "sing" },
          videos: videos.map(v => ({
            videoId: v.videoId,
            title: v.title,
            author: v.author?.name || "Unknown"
          })),
          type: type,
          messageIds: allMessageIds // Lưu tất cả message_id để có thể xóa mediaGroup
        });
      }

    } catch (err) {
      console.error("Sing command error:", err);
      const errorMsg = err.message || String(err);
      return response.reply(`${cur.errorPrefix || ""}${errorMsg}`);
    }
  },

  onReply: async ({ bot, response, msg, data, replyMsg, chatId }) => {
    // Lấy ngôn ngữ từ chat settings hoặc global settings
    let language = global.settings?.language || 'en';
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
      // Kiểm tra data có hợp lệ không
      if (!data || !data.videos || !Array.isArray(data.videos) || !data.type) {
        return response.reply(cur.invalidChoice || "");
      }

      const { videos, type } = data;
      
      // Lấy số từ tin nhắn reply
      const text = (msg.text || msg.caption || "").trim();
      const number = parseInt(text);
      
      // Kiểm tra số hợp lệ (1-5)
      if (isNaN(number) || number < 1 || number > 5) {
        return response.reply(cur.invalidNumber || "");
      }

      // Lấy video tương ứng (index từ 0-4)
      const selectedVideo = videos[number - 1];
      if (!selectedVideo || !selectedVideo.videoId) {
        return response.reply(cur.fetchFailed || "");
      }

      // Xóa tin nhắn reply của user (tránh spam)
      try {
        await bot.deleteMessage(msg.chat.id, msg.message_id);
      } catch (deleteErr) {
        // Bỏ qua lỗi nếu không xóa được (có thể bot không có quyền)
      }

      // Thu hồi tin nhắn gốc (edit caption để báo đang xử lý và xóa data khỏi replies map)
      if (replyMsg && replyMsg.message_id) {
        const targetChatId = chatId || msg.chat.id;
        
        // Xóa data khỏi replies map để không thể reply lại
        if (global.tele?.replies) {
          const replyData = global.tele.replies.get(replyMsg.message_id);
          
          // Nếu có nhiều message_id (mediaGroup), xóa tất cả
          if (replyData && replyData.messageIds && Array.isArray(replyData.messageIds)) {
            // Thử xóa tất cả tin nhắn trong mediaGroup
            for (const msgId of replyData.messageIds) {
              try {
                await bot.deleteMessage(targetChatId, msgId);
              } catch (err) {
                // Bỏ qua lỗi nếu không xóa được
              }
            }
          }
          
          // Xóa data khỏi map
          global.tele.replies.delete(replyMsg.message_id);
        } else {
          // Nếu không có messageIds, chỉ edit/xóa tin nhắn được reply
          try {
            if (replyMsg.photo) {
              await bot.editMessageCaption(cur.processing || "⏳ Đang xử lý...", {
                chat_id: targetChatId,
                message_id: replyMsg.message_id,
                parse_mode: "HTML"
              });
            } else if (replyMsg.text) {
              await bot.editMessageText(cur.processing || "⏳ Đang xử lý...", {
                chat_id: targetChatId,
                message_id: replyMsg.message_id,
                parse_mode: "HTML"
              });
            }
          } catch (editErr) {
            // Nếu không edit được, thử xóa luôn
            try {
              await bot.deleteMessage(targetChatId, replyMsg.message_id);
            } catch (deleteMsgErr) {
              // Bỏ qua lỗi nếu không xóa được
            }
          }
        }
      }

      // Tạo URL YouTube từ videoId
      const videoUrl = `https://youtu.be/${selectedVideo.videoId}`;
      
      // Download và gửi file
      await module.exports.downloadAndSend({ response, videoUrl, type, cur });

    } catch (err) {
      console.error("Sing reply error:", err);
      const errorMsg = err.message || String(err);
      try {
        await response.reply(`${cur.errorPrefix || ""}${errorMsg}`);
      } catch (replyErr) {
        console.error("Error sending error message:", replyErr);
      }
    }
  }
};
