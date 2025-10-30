module.exports = {
  config: {
    name: "welcome",
    description: "Handles new members joining the group and sends welcome messages.",
    type: "welcome",
    author: "ShawnDesu"
  },

  onStart: async ({ bot, msg, chatId, response }) => {
  const newMembers = msg.new_chat_members;

  try {
    if (!newMembers) return;

    const botInfo = await bot.getMe();
    const chatInfo = await bot.getChat(chatId);
    const title = chatInfo.title || "the group";

    const isBotAdded = newMembers.some(member => member.id === botInfo.id);

    if (isBotAdded) {
      const chatMember = await bot.getChatMember(chatId, botInfo.id);

      if (chatMember.status !== 'administrator') {
        await response.send(
          `🎉 ${botInfo.first_name} đã kết nối thành công!\n\n` +
          `Cảm ơn bạn đã mời mình vào ${title}. Trước khi sử dụng, ` +
          `hãy cân nhắc cấp quyền quản trị cho mình nhé.`
        );
      }
      return;
    }

    for (const newMember of newMembers) {
      const memberName = `${newMember.first_name}${newMember.last_name ? ' ' + newMember.last_name : ''}`;
      const memberCount = await bot.getChatMemberCount(chatId);

      await response.send(
        `Xin chào ${memberName}, chào mừng đến với ${title}!\n` +
        `Chúc bạn có khoảng thời gian vui vẻ ở đây! 🥳♥\n\n` +
        `Bạn là thành viên thứ ${memberCount} của nhóm.`
      );
    }

  } catch (error) {
    console.log('Error in welcome handler:', error);
    await response.forOwner(`Error in welcome handler:\n${error.message}`);
  }
  }
};