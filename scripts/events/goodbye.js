module.exports = {
  config: {
    name: "goodbye",
    description: "Handles members leaving the group and sends goodbye messages.",
    type: "leave",
    author: "ShawnDesu"
  },

  lang: {
    vi: {
      botRemoved: "Bot đã bị xóa khỏi",
      botRemovedBy: "bởi",
      leftVoluntarily: "{name} đã rời khỏi nhóm. Tạm biệt và hẹn gặp lại!",
      removedByAdmin: "Tạm biệt, {name}. Bạn đã bị quản trị viên xóa khỏi nhóm.",
      error: "Lỗi trong goodbye handler"
    },
    en: {
      botRemoved: "Bot was removed from",
      botRemovedBy: "by",
      leftVoluntarily: "{name} has left the group. Goodbye and see you again!",
      removedByAdmin: "Goodbye, {name}. You have been removed from the group by an administrator.",
      error: "Error in goodbye handler"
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
    
    const leftMember = msg.left_chat_member;

    try {
      if (!leftMember) return;

      const { first_name, last_name, id: userId } = leftMember;
      const fullName = `${first_name}${last_name ? ' ' + last_name : ''}`;

      const botInfo = await bot.getMe();

      if (userId === botInfo.id) {
        const chatInfo = await bot.getChat(chatId);
        const title = chatInfo.title || (language === 'vi' ? 'nhóm' : 'the group');
        const actionBy = `${msg.from.first_name}${msg.from.last_name ? ' ' + msg.from.last_name : ''}`;

        console.log(`${cur.botRemoved} ${title} ${cur.botRemovedBy} ${actionBy}.`);
        return;
      }

      const memberCount = (await bot.getChatMemberCount(chatId)) - 1;

      const goodbyeMessage = msg.from.id === userId
        ? cur.leftVoluntarily.replace('{name}', fullName)
        : cur.removedByAdmin.replace('{name}', fullName);

      await response.send(goodbyeMessage);

    } catch (error) {
      console.log(`${cur.error}:`, error);
      await response.forOwner(`${cur.error}:\n${error.message}`);
    }
  }
};
