const fs = require('fs-extra');
const path = require('path');

module.exports = {
  config: {
    name: "admin",
    aliases: ["vip"],
    version: "1.1.0",
    author: "LocDev",
    description: "Kiểm tra quyền admin và quản lý VIP (add/remove/list).",
    prefix: true,
    guide: [
      "",
      "vip add <uid> (hoặc reply user cần thêm)",
      "vip remove <uid>",
      "vip list"
    ],
    cooldown: 3,
    type: "group",
    category: "system"
  },
  lang: {
    vi: {
      onlyGroup: "Lệnh này chỉ dùng trong nhóm/supergroup.",
      youAreAdmin: "✅ Bạn là quản trị viên của nhóm này.",
      youAreNotAdmin: "❌ Bạn KHÔNG phải quản trị viên của nhóm này.",
      currentAdmins: "Quản trị viên hiện tại:",
      checkAdminError: "Đã xảy ra lỗi khi kiểm tra quyền quản trị:",
      onlyOwner: "Chỉ chủ bot mới có quyền quản lý VIP.",
      vipListEmpty: "Danh sách VIP đang trống.",
      vipListTitle: (count) => `Danh sách VIP ( ${count} ):`,
      unknown: "(Không xác định)",
      needUidAdd: "Vui lòng cung cấp UID hoặc reply người cần thêm VIP.",
      needUidRemove: "Vui lòng cung cấp UID hoặc reply người cần gỡ khỏi VIP.",
      alreadyVip: (uid) => `UID ${uid} đã nằm trong danh sách VIP.`,
      addedVip: (uid) => `Đã thêm UID ${uid} vào danh sách VIP.`,
      notFoundVip: (uid) => `Không tìm thấy UID ${uid} trong danh sách VIP.`,
      removedVip: (uid) => `Đã gỡ UID ${uid} khỏi danh sách VIP.`,
      invalidSyntaxVip: "Cú pháp không hợp lệ. Dùng: /admin vip add|remove|list [uid]",
      invalidSyntax: "Cú pháp không hợp lệ. Dùng: /admin, /admin vip add|remove|list [uid]",
      roleOwner: "(owner)",
      roleAdmin: "(admin)"
    },
    en: {
      onlyGroup: "This command is only for group/supergroup.",
      youAreAdmin: "✅ You are an admin of this group.",
      youAreNotAdmin: "❌ You are NOT an admin of this group.",
      currentAdmins: "Current administrators:",
      checkAdminError: "An error occurred while checking admin rights:",
      onlyOwner: "Only bot owner can manage VIP.",
      vipListEmpty: "VIP list is empty.",
      vipListTitle: (count) => `VIP list ( ${count} ):`,
      unknown: "(Unknown)",
      needUidAdd: "Please provide a UID or reply to the user.",
      needUidRemove: "Please provide a UID or reply to the user.",
      alreadyVip: (uid) => `UID ${uid} is already in VIP list.`,
      addedVip: (uid) => `Added UID ${uid} to VIP list.`,
      notFoundVip: (uid) => `UID ${uid} not found in VIP list.`,
      removedVip: (uid) => `Removed UID ${uid} from VIP list.`,
      invalidSyntaxVip: "Invalid syntax. Use: /admin vip add|remove|list [uid]",
      invalidSyntax: "Invalid syntax. Use: /admin, /admin vip add|remove|list [uid]",
      roleOwner: "(owner)",
      roleAdmin: "(admin)"
    }
  },

  onStart: async ({ bot, response, msg, chatId, args }) => {
    const langPack = module.exports.config.lang || {};
    const cur = langPack[global.settings.language] || langPack.vi || langPack.en || {};
    if (!chatId || !msg || !msg.from) return;

    // Nếu không truyền subcommand -> kiểm tra quyền admin trong nhóm
    if (!args || args.length === 0) {
      if (!["group", "supergroup"].includes(msg.chat.type)) {
        return response.reply(cur.onlyGroup || "");
      }
      try {
        const userId = msg.from.id;
        const member = await bot.getChatMember(chatId, userId);
        const isAdmin = member && (member.status === "administrator" || member.status === "creator");

        let text = isAdmin
          ? (cur.youAreAdmin || "")
          : (cur.youAreNotAdmin || "");

        const admins = await bot.getChatAdministrators(chatId);
        if (Array.isArray(admins) && admins.length) {
          const lines = admins.map((m) => {
            const name = `${m.user.first_name}${m.user.last_name ? " " + m.user.last_name : ""}`;
            const role = m.status === "creator" ? (cur.roleOwner || "(owner)") : (cur.roleAdmin || "(admin)");
            return `• ${name} ${role} — ${m.user.id}`.trim();
          });
          text += `\n\n${cur.currentAdmins || ""}\n${lines.join("\n")}`;
        }
        return response.reply(text);
      } catch (err) {
        return response.reply(`${cur.checkAdminError || ""} ${err.message}`.trim());
      }
    }

    // Quản lý VIP: chỉ dành cho chủ bot
    const owners = Array.isArray(global.settings.owner) ? global.settings.owner.map(String) : [];
    const senderIsOwner = owners.includes(String(msg.from.id));
    const sub = String(args[0]).toLowerCase();

    if (sub === 'vip') {
      args.shift();
    }

    const action = (sub === 'vip') ? (args[0] ? String(args[0]).toLowerCase() : '') : sub;

    if (["add", "remove", "list"].includes(action)) {
      if (!senderIsOwner) {
        return response.reply(cur.onlyOwner || "");
      }

      const vipFile = path.join(process.cwd(), 'setup', 'vip.json');
      let vipData;
      try {
        vipData = await fs.readJson(vipFile);
      } catch (e) {
        vipData = { uid: [] };
      }
      if (!Array.isArray(vipData.uid)) vipData.uid = [];

      if (action === 'list') {
        const uids = vipData.uid.map(String);
        if (!uids.length) return response.reply(cur.vipListEmpty || "");
        // In kèm tên nếu đã từng chat (không truy vấn mạng để tránh chậm)
        const lines = await Promise.all(uids.map(async (id) => {
          try {
            const user = await bot.getChatMember(chatId, id).catch(() => null);
            const name = user ? `${user.user.first_name}${user.user.last_name ? ' ' + user.user.last_name : ''}` : (cur.unknown || '(Unknown)');
            return `• ${name} — ${id}`;
          } catch (_) {
            return `• ${(cur.unknown || '(Unknown)')} — ${id}`;
          }
        }));
        const title = typeof cur.vipListTitle === 'function' ? cur.vipListTitle(uids.length) : (cur.vipListTitle || '');
        return response.reply(`${title}\n${lines.join('\n')}`.trim());
      }

      if (action === 'add') {
        let targetId = args[1];
        if (!targetId && msg.reply_to_message && msg.reply_to_message.from) {
          targetId = String(msg.reply_to_message.from.id);
        }
        if (!targetId) return response.reply(cur.needUidAdd || "");
        targetId = String(targetId);
        if (vipData.uid.map(String).includes(targetId)) {
          return response.reply((typeof cur.alreadyVip === 'function' ? cur.alreadyVip(targetId) : (cur.alreadyVip || '')));
        }
        vipData.uid.push(targetId);
        await fs.writeJson(vipFile, vipData, { spaces: 2 });
        global.vip = vipData;
        return response.reply((typeof cur.addedVip === 'function' ? cur.addedVip(targetId) : (cur.addedVip || '')));
      }

      if (action === 'remove') {
        let targetId = args[1];
        if (!targetId && msg.reply_to_message && msg.reply_to_message.from) {
          targetId = String(msg.reply_to_message.from.id);
        }
        if (!targetId) return response.reply(cur.needUidRemove || "");
        targetId = String(targetId);
        const before = vipData.uid.length;
        vipData.uid = vipData.uid.map(String).filter((id) => id !== targetId);
        if (vipData.uid.length === before) {
          return response.reply((typeof cur.notFoundVip === 'function' ? cur.notFoundVip(targetId) : (cur.notFoundVip || '')));
        }
        await fs.writeJson(vipFile, vipData, { spaces: 2 });
        global.vip = vipData;
        return response.reply((typeof cur.removedVip === 'function' ? cur.removedVip(targetId) : (cur.removedVip || '')));
      }

      return response.reply(cur.invalidSyntaxVip || "");
    }

    return response.reply(cur.invalidSyntax || "");
  }
};
