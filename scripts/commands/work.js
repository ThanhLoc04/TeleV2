module.exports = {
    config: {
      name: "work",
      aliases: ["w"],
      version: "1.0.0",
      author: "LocDev",
      description: "Kiếm tiền từ các công việc",
      prefix: true,
      guide: [
        "work - Kiếm tiền từ các công việc",
      ],
      cooldown: 3,
      type: "anyone",
      category: "group"
    },
    lang: {
        vi: {
            working: "💼 Đang làm việc...",
            completed: "✅ Hoàn thành công việc!",
            earned: "💰 Bạn đã kiếm được:",
            totalMoney: "💵 Tổng số tiền của bạn:",
            jobs: [
                "🏢 Làm việc tại văn phòng",
                "🏪 Bán hàng tại cửa hàng",
                "🚗 Lái xe taxi",
                "🍕 Giao bánh pizza",
                "🧹 Dọn dẹp nhà cửa",
                "🍔 Phục vụ nhà hàng",
                "📦 Giao hàng",
                "🏭 Làm việc tại nhà máy",
                "👨‍🏫 Dạy học",
                "🎨 Vẽ tranh",
                "🎸 Chơi nhạc trên phố",
                "💻 Lập trình",
                "🌾 Làm nông",
                "🐟 Đánh cá",
                "🏗️ Xây dựng"
            ],
            error: "❌ Đã xảy ra lỗi khi thực hiện công việc."
        },
        en: {
            working: "💼 Working...",
            completed: "✅ Job completed!",
            earned: "💰 You earned:",
            totalMoney: "💵 Your total money:",
            jobs: [
                "🏢 Working at office",
                "🏪 Selling at shop",
                "🚗 Driving taxi",
                "🍕 Delivering pizza",
                "🧹 Cleaning houses",
                "🍔 Serving at restaurant",
                "📦 Delivering packages",
                "🏭 Working at factory",
                "👨‍🏫 Teaching",
                "🎨 Painting",
                "🎸 Playing music on street",
                "💻 Programming",
                "🌾 Farming",
                "🐟 Fishing",
                "🏗️ Construction"
            ],
            error: "❌ An error occurred while working."
        }
    },
    onStart: async ({ response, msg, chatId }) => {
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
            const userId = msg.from.id.toString();
            const currentMoney = await global.db.usersData.getMoney(userId) || 0;
            const jobs = cur.jobs || [];
            const randomJob = jobs[Math.floor(Math.random() * jobs.length)] || cur.jobs?.[0] || cur.working;
            const earnedAmount = Math.floor(Math.random() * 451) + 50;
            await global.db.usersData.addMoney(userId, earnedAmount);
            const newMoney = currentMoney + earnedAmount;
            const formatMoney = (amount) => amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
            const message = `${randomJob}\n\n${cur.completed}\n${cur.earned} <b>${formatMoney(earnedAmount)}</b> 💰\n${cur.totalMoney} <b>${formatMoney(newMoney)}</b> 💵`;
            
            await response.reply(message, { parse_mode: 'HTML' });
        } catch (err) {
            console.error("Work command error:", err);
            await response.reply(cur.error || "❌ Error");
        }
    }
}