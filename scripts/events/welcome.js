module.exports = {
  config: {
    name: "welcome",
    description: "Handles new members joining the group and sends welcome messages.",
    type: "welcome",
    author: "ShawnDesu"
  },

  lang: {
    vi: {
      botConnected: "đã kết nối thành công!",
      thanksInvite: "Cảm ơn bạn đã mời mình vào",
      suggestAdmin: "Trước khi sử dụng, hãy cân nhắc cấp quyền quản trị cho mình nhé.",
      welcomeMessage: "Xin chào {name}, chào mừng đến với {title}!",
      haveFun: "Chúc bạn có khoảng thời gian vui vẻ ở đây! 🥳♥",
      memberCount: "Bạn là thành viên thứ {count} của nhóm.",
      error: "Lỗi trong welcome handler"
    },
    en: {
      botConnected: "connected successfully!",
      thanksInvite: "Thank you for inviting me to",
      suggestAdmin: "Please consider giving me admin rights before using.",
      welcomeMessage: "Hello {name}, welcome to {title}!",
      haveFun: "Hope you have a great time here! 🥳♥",
      memberCount: "You are the {count} member of the group.",
      error: "Error in welcome handler"
    }
  },

  onStart: async ({ bot, msg, chatId, response }) => {
    const pack = module.exports.lang || {};
    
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
    
    const cur = pack[language] || pack.vi || pack.en || {};
    
    const newMembers = msg.new_chat_members;

    try {
      if (!newMembers) return;

      const botInfo = await bot.getMe();
      const chatInfo = await bot.getChat(chatId);
      const title = chatInfo.title || (language === 'vi' ? 'nhóm' : 'the group');

      const isBotAdded = newMembers.some(member => member.id === botInfo.id);

      if (isBotAdded) {
        const chatMember = await bot.getChatMember(chatId, botInfo.id);

        if (chatMember.status !== 'administrator') {
          await response.send(
            `🎉 ${botInfo.first_name} ${cur.botConnected}\n\n` +
            `${cur.thanksInvite} ${title}. ${cur.suggestAdmin}`
          );
        }
        return;
      }

      for (const newMember of newMembers) {
        const memberName = `${newMember.first_name}${newMember.last_name ? ' ' + newMember.last_name : ''}`;
        const memberCount = await bot.getChatMemberCount(chatId);

        await response.send(
          `${cur.welcomeMessage.replace('{name}', memberName).replace('{title}', title)}\n` +
          `${cur.haveFun}\n\n` +
          `${cur.memberCount.replace('{count}', memberCount)}`
        );
      }

    } catch (error) {
      console.log(`${cur.error}:`, error);
      await response.forOwner(`${cur.error}:\n${error.message}`);
    }
  }
};
