module.exports = {
  config: {
    name: "money",
    aliases: ["balance", "bal", "cash"],
    version: "1.0.0",
    author: "LocDev",
    description: "Hiển thị số tiền của bạn hoặc người được reply. Owner có thể add tiền.",
    prefix: true,
    guide: [
      "",
      "money - Xem số tiền của bạn",
      "money (reply user) - Xem số tiền của người được reply",
      "money add <amount> - Thêm tiền (chỉ owner)",
      "money add <amount> (reply user) - Thêm tiền cho người được reply (chỉ owner)"
    ],
    cooldown: 3,
    type: "anyone",
    category: "utility"
  },

  lang: {
    vi: {
      yourMoney: "💵 Số tiền của bạn:",
      userMoney: (name) => `💵 Số tiền của ${name}:`,
      totalMoney: (amount) => `<b>${amount}</b> 💰`,
      unknownUser: "Người dùng không xác định",
      onlyOwner: "❌ Chỉ chủ bot mới có thể thêm tiền.",
      needAmount: "Vui lòng nhập số tiền cần thêm.\nVí dụ: money add 1000",
      invalidAmount: "❌ Số tiền không hợp lệ. Vui lòng nhập số nguyên dương.",
      addedMoney: (amount, name) => `✅ Đã thêm <b>${amount}</b> 💰 cho ${name}`,
      addedYourMoney: (amount) => `✅ Đã thêm <b>${amount}</b> 💰 vào tài khoản của bạn`,
      newBalance: (amount) => `💰 Số dư mới: <b>${amount}</b> 💰`,
      footer: "Money By LocDev with Love",
      error: "❌ Đã xảy ra lỗi khi xử lý yêu cầu."
    },
    en: {
      yourMoney: "💵 Your money:",
      userMoney: (name) => `💵 ${name}'s money:`,
      totalMoney: (amount) => `<b>${amount}</b> 💰`,
      unknownUser: "Unknown user",
      onlyOwner: "❌ Only bot owner can add money.",
      needAmount: "Please enter the amount to add.\nExample: money add 1000",
      invalidAmount: "❌ Invalid amount. Please enter a positive integer.",
      addedMoney: (amount, name) => `✅ Added <b>${amount}</b> 💰 to ${name}`,
      addedYourMoney: (amount) => `✅ Added <b>${amount}</b> 💰 to your account`,
      newBalance: (amount) => `💰 New balance: <b>${amount}</b> 💰`,
      footer: "Money By LocDev with Love",
      error: "❌ An error occurred while processing the request."
    }
  },

  onStart: async ({ response, msg, args, chatId }) => {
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
      // Format số tiền với dấu phẩy
      const formatMoney = (amount) => amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      
      // Kiểm tra owner
      const owners = Array.isArray(global.settings.owner)
        ? global.settings.owner.map(String)
        : [];
      const senderIsOwner = owners.includes(String(msg.from.id));
      
      // Xử lý lệnh add tiền (chỉ owner)
      const action = args[0] ? String(args[0]).toLowerCase() : "";
      
      if (action === "add") {
        if (!senderIsOwner) {
          return response.reply(cur.onlyOwner);
        }
        
        const amountStr = args[1];
        if (!amountStr) {
          return response.reply(cur.needAmount);
        }
        
        const amount = parseInt(amountStr);
        if (isNaN(amount) || amount <= 0) {
          return response.reply(cur.invalidAmount);
        }
        
        // Xác định người nhận tiền (reply hoặc người gửi)
        let targetUser = msg.reply_to_message?.from || msg.from;
        const targetUserId = targetUser.id.toString();
        const targetName = targetUser.first_name || cur.unknownUser;
        const isSelf = targetUserId === msg.from.id.toString();
        
        // Lấy số tiền hiện tại
        const currentMoney = await global.db.usersData.getMoney(targetUserId) || 0;
        
        // Thêm tiền
        await global.db.usersData.addMoney(targetUserId, amount);
        
        // Lấy số tiền mới
        const newMoney = currentMoney + amount;
        
        // Gửi thông báo
        const addMessage = isSelf 
          ? `${cur.addedYourMoney(formatMoney(amount))}\n${cur.newBalance(formatMoney(newMoney))}`
          : `${cur.addedMoney(formatMoney(amount), targetName)}\n${cur.newBalance(formatMoney(newMoney))}`;
        
        const message = `${addMessage}\n\n<i>${cur.footer}</i>`;
        
        return response.reply(message, { parse_mode: 'HTML' });
      }
      
      // Hiển thị số tiền
      let targetUser = msg.reply_to_message?.from || msg.from;
      const targetUserId = targetUser.id.toString();
      const targetName = targetUser.first_name || (targetUser.username ? `@${targetUser.username}` : cur.unknownUser);
      const isSelf = targetUserId === msg.from.id.toString();
      
      // Lấy số tiền
      const money = await global.db.usersData.getMoney(targetUserId) || 0;
      
      // Tạo thông báo
      const moneyText = isSelf 
        ? cur.yourMoney
        : typeof cur.userMoney === 'function' 
          ? cur.userMoney(targetName)
          : `${cur.userMoney} ${targetName}`;
      
      const message = `${moneyText}\n${cur.totalMoney(formatMoney(money))}\n\n<i>${cur.footer}</i>`;
      
      await response.reply(message, { parse_mode: 'HTML' });
      
    } catch (err) {
      console.error("Money command error:", err);
      await response.reply(cur.error || "❌ Error");
    }
  }
};

