const fs = require("fs-extra");
const path = require("path");

module.exports = {
  config: {
    name: "admin",
    aliases: ["vip"],
    version: "1.1.1",
    author: "LocDev (mod by ChatGPT)",
    description: "Kiểm tra quyền admin và quản lý VIP/Owner.",
    prefix: true,
    guide: [
      "",
      "vip add <uid> (hoặc reply user cần thêm)",
      "vip remove <uid>",
      "vip list",
      "owner add <uid>",
      "owner remove <uid>",
      "owner list"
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
      roleAdmin: "(admin)",
      // Owner management
      onlyOwnerOrGroupAdmin: "Chỉ quản trị viên nhóm hoặc chủ bot mới được quản lý owner.",
      ownerListEmpty: "Danh sách owner đang trống.",
      ownerListTitle: (count) => `Danh sách owner ( ${count} ):`,
      needUidOwnerAdd: "Vui lòng cung cấp UID hoặc reply người cần thêm owner.",
      needUidOwnerRemove: "Vui lòng cung cấp UID hoặc reply người cần gỡ khỏi owner.",
      alreadyOwner: (uid) => `UID ${uid} đã là owner.`,
      addedOwner: (uid) => `Đã thêm UID ${uid} vào danh sách owner.`,
      notFoundOwner: (uid) => `Không tìm thấy UID ${uid} trong danh sách owner.`,
      removedOwner: (uid) => `Đã gỡ UID ${uid} khỏi danh sách owner.`,
      invalidSyntaxOwner: "Cú pháp không hợp lệ. Dùng: /admin owner add|remove|list [uid]"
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
      roleAdmin: "(admin)",
      // Owner management
      onlyOwnerOrGroupAdmin: "Only group admins or bot owners can manage owners.",
      ownerListEmpty: "Owner list is empty.",
      ownerListTitle: (count) => `Owner list ( ${count} ):`,
      needUidOwnerAdd: "Please provide a UID or reply to add owner.",
      needUidOwnerRemove: "Please provide a UID or reply to remove owner.",
      alreadyOwner: (uid) => `UID ${uid} is already an owner.`,
      addedOwner: (uid) => `Added UID ${uid} to owners.`,
      notFoundOwner: (uid) => `UID ${uid} not found in owners.`,
      removedOwner: (uid) => `Removed UID ${uid} from owners.`,
      invalidSyntaxOwner: "Invalid syntax. Use: /admin owner add|remove|list [uid]"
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

    const availableLangs = module.exports.lang;
    const userLang = language?.toLowerCase();
    const cur = availableLangs[userLang];

    // Helper lấy ngôn ngữ (không dùng ||)
    const t = (key, ...params) => {
      if (!cur) return `[langset missing]`;
      const value = cur[key];
      if (typeof value === "function") return value(...params);
      if (typeof value === "string") return value;
      return `[missing:${key}]`;
    };

    if (!chatId || !msg || !msg.from) return;

    // --- Kiểm tra quyền admin ---
    if (!args || args.length === 0) {
      if (!["group", "supergroup"].includes(msg.chat.type)) {
        return response.reply(t("onlyGroup"));
      }
      try {
        const userId = msg.from.id;
        const member = await bot.getChatMember(chatId, userId);
        const isAdmin =
          member && (member.status === "administrator" || member.status === "creator");

        let text = isAdmin ? t("youAreAdmin") : t("youAreNotAdmin");

        const admins = await bot.getChatAdministrators(chatId);
        if (Array.isArray(admins) && admins.length) {
          const lines = admins.map((m) => {
            const name = `${m.user.first_name}${m.user.last_name ? " " + m.user.last_name : ""}`;
            const role =
              m.status === "creator" ? t("roleOwner") : t("roleAdmin");
            return `• ${name} ${role} — ${m.user.id}`.trim();
          });
          text += `\n\n${t("currentAdmins")}\n${lines.join("\n")}`;
        }
        return response.reply(text.trim());
      } catch (err) {
        return response.reply(`${t("checkAdminError")} ${err.message}`);
      }
    }

    // --- Quản lý VIP ---
    const owners = Array.isArray(global.settings.owner)
      ? global.settings.owner.map(String)
      : [];
    const senderIsOwner = owners.includes(String(msg.from.id));
    const sub = String(args[0]).toLowerCase();

    if (sub === "vip") {
      args.shift();
    }

    const action =
      sub === "vip" ? (args[0] ? String(args[0]).toLowerCase() : "") : sub;

    if (["add", "remove", "list"].includes(action)) {
      if (!senderIsOwner) {
        return response.reply(t("onlyOwner"));
      }

      const vipFile = path.join(process.cwd(), "setup", "vip.json");
      let vipData;
      try {
        vipData = await fs.readJson(vipFile);
      } catch {
        vipData = { uid: [] };
      }
      if (!Array.isArray(vipData.uid)) vipData.uid = [];

      if (action === "list") {
        const uids = vipData.uid.map(String);
        if (!uids.length) return response.reply(t("vipListEmpty"));
        const lines = await Promise.all(
          uids.map(async (id) => {
            try {
              const user = await bot.getChatMember(chatId, id).catch(() => null);
              const name = user
                ? `${user.user.first_name}${user.user.last_name ? " " + user.user.last_name : ""}`
                : t("unknown");
              return `• ${name} — ${id}`;
            } catch {
              return `• ${t("unknown")} — ${id}`;
            }
          })
        );
        return response.reply(`${t("vipListTitle", uids.length)}\n${lines.join("\n")}`);
      }

      if (action === "add") {
        let targetId = args[1];
        if (!targetId && msg.reply_to_message?.from)
          targetId = String(msg.reply_to_message.from.id);
        if (!targetId) return response.reply(t("needUidAdd"));
        targetId = String(targetId);
        if (vipData.uid.map(String).includes(targetId))
          return response.reply(t("alreadyVip", targetId));
        vipData.uid.push(targetId);
        await fs.writeJson(vipFile, vipData, { spaces: 2 });
        global.vip = vipData;
        return response.reply(t("addedVip", targetId));
      }

      if (action === "remove") {
        let targetId = args[1];
        if (!targetId && msg.reply_to_message?.from)
          targetId = String(msg.reply_to_message.from.id);
        if (!targetId) return response.reply(t("needUidRemove"));
        targetId = String(targetId);
        const before = vipData.uid.length;
        vipData.uid = vipData.uid.map(String).filter((id) => id !== targetId);
        if (vipData.uid.length === before)
          return response.reply(t("notFoundVip", targetId));
        await fs.writeJson(vipFile, vipData, { spaces: 2 });
        global.vip = vipData;
        return response.reply(t("removedVip", targetId));
      }

      return response.reply(t("invalidSyntaxVip"));
    }

    // --- Quản lý OWNER ---
    if (sub === "owner") {
      args.shift();
      const ownerAction = args[0] ? String(args[0]).toLowerCase() : "";

      let isGroupAdmin = false;
      try {
        const member = await bot.getChatMember(chatId, msg.from.id);
        isGroupAdmin = !!(
          member &&
          (member.status === "administrator" || member.status === "creator")
        );
      } catch {
        isGroupAdmin = false;
      }

      if (!senderIsOwner && !isGroupAdmin) {
        return response.reply(t("onlyOwnerOrGroupAdmin"));
      }

      const settingsFile = path.join(process.cwd(), "setup", "settings.json");
      let settingsData;
      try {
        settingsData = await fs.readJson(settingsFile);
      } catch {
        settingsData = {};
      }
      if (!Array.isArray(settingsData.owner))
        settingsData.owner = Array.isArray(global.settings.owner)
          ? global.settings.owner
          : [];

      if (ownerAction === "list") {
        const ownersArr = (settingsData.owner || []).map(String);
        if (!ownersArr.length) return response.reply(t("ownerListEmpty"));
        return response.reply(
          `${t("ownerListTitle", ownersArr.length)}\n${ownersArr.map((id) => `• ${id}`).join("\n")}`
        );
      }

      if (ownerAction === "add") {
        let targetId = args[1];
        if (!targetId && msg.reply_to_message?.from)
          targetId = String(msg.reply_to_message.from.id);
        if (!targetId) return response.reply(t("needUidOwnerAdd"));
        targetId = String(targetId);
        const ownersArr = settingsData.owner.map(String);
        if (ownersArr.includes(targetId)) return response.reply(t("alreadyOwner", targetId));
        ownersArr.push(targetId);
        settingsData.owner = ownersArr;
        await fs.writeJson(settingsFile, settingsData, { spaces: 2 });
        global.settings.owner = ownersArr;
        return response.reply(t("addedOwner", targetId));
      }

      if (ownerAction === "remove") {
        let targetId = args[1];
        if (!targetId && msg.reply_to_message?.from)
          targetId = String(msg.reply_to_message.from.id);
        if (!targetId) return response.reply(t("needUidOwnerRemove"));
        targetId = String(targetId);
        const before = (settingsData.owner || []).length;
        settingsData.owner = (settingsData.owner || [])
          .map(String)
          .filter((id) => id !== targetId);
        if (settingsData.owner.length === before)
          return response.reply(t("notFoundOwner", targetId));
        await fs.writeJson(settingsFile, settingsData, { spaces: 2 });
        global.settings.owner = settingsData.owner;
        return response.reply(t("removedOwner", targetId));
      }

      return response.reply(t("invalidSyntaxOwner"));
    }

    return response.reply(t("invalidSyntax"));
  }
};
