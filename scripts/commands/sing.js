
const axios = require("axios");

module.exports = {
  config: {
    name: "sing",
    aliases: ["song", "music"],
    version: "3.4.1",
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
      videoIdLabel: "🆔 Video ID:",
      sizeLabel: "📦 Kích thước:",
      qualityLabel: "📌 Chất lượng:",
      na: "N/A",
      selectVideo: "📹 Chọn video bạn muốn tải:",
      selectAudio: "🎵 Chọn audio bạn muốn tải:",
      downloading: "⏳ Đang tải xuống...",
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
      videoIdLabel: "🆔 Video ID:",
      sizeLabel: "📦 Size:",
      qualityLabel: "📌 Quality:",
      na: "N/A",
      selectVideo: "📹 Select video to download:",
      selectAudio: "🎵 Select audio to download:",
      downloading: "⏳ Downloading...",
      replyHint: "💬 Reply this message with a number from 1-5 to select:",
      invalidChoice: "❌ Please reply the message with a number from 1-5.",
      invalidNumber: "❌ Invalid number. Please choose a number from 1-5."
    }
  },

  async downloadAndSend({ response, videoUrl, type, cur }) {
    await response.action(type === "audio" ? "upload_audio" : "upload_video");

    const base = "http://theone-api-3416.ddnsgeek.com:3040";
    const apiUrl = `${base}/?url=${encodeURIComponent(videoUrl)}&format=${type === "audio" ? "m4a" : "mp4"}${type === "video" ? "&quality=480p" : ""}`;
    
    await response.action("typing");
    const res = await axios.get(apiUrl, { timeout: 30000 });
    const data = res.data;

    if (data.status !== "ok" || !data.downloadLink) {
      return response.reply(cur.fetchFailed || "");
    }
    const caption = `${cur.titleLabel} <b>${data.title || cur.na}</b>\n${cur.authorLabel} ${data.author || cur.na}\n${cur.videoIdLabel} ${data.videoId || cur.na}\n${cur.sizeLabel} ${data.size || cur.na}\n${cur.qualityLabel} ${data.quality || cur.na}`;
    
    const streamResponse = await axios({
      method: 'GET',
      url: data.downloadLink,
      responseType: 'stream',
      timeout: 60000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    if (type === "audio") {
      await response.audio(streamResponse.data, {
        caption: caption,
        parse_mode: "HTML",
        title: data.title || "Audio",
        performer: "Unknown"
      });
    } else {
      await response.video(streamResponse.data, {
        caption: caption,
        parse_mode: "HTML"
      });
    }
  },

  onStart: async ({ response, args, chatId }) => {
    const startTime = process.hrtime.bigint();
    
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
      let type = "audio";
      if (args.length > 1 && ["audio", "video"].includes(args[args.length - 1].toLowerCase())) {
        type = args.pop().toLowerCase();
      }

      const songName = args.join(" ");
      if (!songName) {
        return response.reply(cur.needInput || "");
      }

      if (songName.startsWith("http")) {
        const videoUrl = songName;
        await module.exports.downloadAndSend({ response, videoUrl, type, cur });
        return;
      }

      await response.action("typing");
      const searchUrl = `http://theone-api-3416.ddnsgeek.com:3040/search?q=${encodeURIComponent(songName)}&num=10`;
      const apiStartTime = process.hrtime.bigint();
      const searchRes = await axios.get(searchUrl, { timeout: 10000 });
      const apiTime = process.hrtime.bigint() - apiStartTime;
      const results = searchRes.data.results || [];

      if (!results.length) {
        return response.reply(cur.notFound || "");
      }

      const videos = results.slice(0, 5).map(result => ({
        videoId: result.videoId,
        title: result.title,
        duration: result.duration,
        thumbnail: result.thumbnail
      }));

      const selectText = type === "audio" ? cur.selectAudio : cur.selectVideo;
      const qualityText = type === "video" ? " (480p)" : "";
      
      const caption = `${selectText}${qualityText}\n\n` + videos.map((video, index) => {
        const duration = video.duration ? ` (${video.duration})` : "";
        return `${index + 1}. <b>${video.title}</b>${duration}`;
      }).join("\n\n") + `\n\n${cur.replyHint || "💬 Reply với số từ 1-5 để chọn:"}`;

      const mediaGroup = videos.map((video, index) => ({
        type: "photo",
        media: video.thumbnail,
        caption: index === 0 ? caption : undefined,
        parse_mode: "HTML"
      }));

      const thumbnailsStartTime = process.hrtime.bigint();
      const sentMessages = await response.mediaGroup(mediaGroup);
      const thumbnailsTime = process.hrtime.bigint() - thumbnailsStartTime;
      
      if (sentMessages && sentMessages.length > 0 && global.tele?.replies) {
        const firstMessageId = sentMessages[0].message_id;
        const allMessageIds = sentMessages.map(m => m.message_id);
        global.tele.replies.set(firstMessageId, {
          config: { name: "sing" },
          videos: videos.map(v => ({
            videoId: v.videoId,
            title: v.title
          })),
          type: type,
          messageIds: allMessageIds
        });
      }

      const totalTime = process.hrtime.bigint() - startTime;
      
      const toMs = (time) => Number(time) / 1e6;
      console.log(`[SING] API fetch time: ${toMs(apiTime).toFixed(2)} ms`);
      console.log(`[SING] Thumbnails send time: ${toMs(thumbnailsTime).toFixed(2)} ms`);
      console.log(`[SING] Total command time: ${toMs(totalTime).toFixed(2)} ms`);

    } catch (err) {
      console.error("Sing command error:", err);
      const errorMsg = err.message || String(err);
      return response.reply(`${cur.errorPrefix || ""}${errorMsg}`);
    }
  },

  onReply: async ({ bot, response, msg, data, replyMsg, chatId }) => {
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
      if (!data || !data.videos || !Array.isArray(data.videos) || !data.type) {
        return response.reply(cur.invalidChoice || "");
      }

      const { videos, type } = data;
      
      const text = (msg.text || msg.caption || "").trim();
      const number = parseInt(text);
      
      if (isNaN(number) || number < 1 || number > 5) {
        return response.reply(cur.invalidNumber || "");
      }

      const selectedVideo = videos[number - 1];
      if (!selectedVideo || !selectedVideo.videoId) {
        return response.reply(cur.fetchFailed || "");
      }

      try {
        await bot.deleteMessage(msg.chat.id, msg.message_id);
      } catch (deleteErr) {}

      if (replyMsg && replyMsg.message_id) {
        const targetChatId = chatId || msg.chat.id;
        
        if (global.tele?.replies) {
          const replyData = global.tele.replies.get(replyMsg.message_id);
          
          if (replyData && replyData.messageIds && Array.isArray(replyData.messageIds)) {
            for (const msgId of replyData.messageIds) {
              try {
                await bot.deleteMessage(targetChatId, msgId);
              } catch (err) {}
            }
          }
          
          global.tele.replies.delete(replyMsg.message_id);
        } else {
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
            try {
              await bot.deleteMessage(targetChatId, replyMsg.message_id);
            } catch (deleteMsgErr) {}
          }
        }
      }

      const videoUrl = `https://youtu.be/${selectedVideo.videoId}`;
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


