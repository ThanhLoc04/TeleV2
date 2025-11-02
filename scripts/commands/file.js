const fs = require("fs-extra");
const path = require("path");

module.exports = {
  config: {
    name: "file",
    version: "4.0.0",
    author: "LocDev",
    countDown: 0,
    role: 2,
    description: "Duyệt/xóa thư mục nhanh trong thư mục bot",
    category: "owner",
    type: "owner",
    prefix: true,
    guide: {
      vi: "   {pn} [đường dẫn]\n   Reply: open <số> để mở; del <số...> để xóa",
      en: "   {pn} [path]\n   Reply: open <index> to open; del <index...> to delete"
    },
    cooldown: 0
  },

  lang: {
    vi: {
      pathNotExist: "❎ Đường dẫn không tồn tại hoặc không phải thư mục!",
      cannotReadDir: "❎ Không thể đọc thư mục!",
      emptyDir: "📂 Thư mục trống.",
      footer: "📦 Tổng: %1\n👉 Reply: open <số> để mở; del <số...> để xóa",
      invalidIndex: "❎ Số không hợp lệ.",
      notDirectory: "❎ Đây không phải là thư mục!",
      missingIndex: "❎ Vui lòng nhập số.",
      deletedList: "🧹 Đã xử lý:\n%1",
      unknownCmd: "❎ Cú pháp: open <số> | del <số...>"
    },
    en: {
      pathNotExist: "❎ Path does not exist or is not a directory!",
      cannotReadDir: "❎ Cannot read directory!",
      emptyDir: "📂 Empty directory.",
      footer: "📦 Total: %1\n👉 Reply: open <index> to open; del <index...> to delete",
      invalidIndex: "❎ Invalid index.",
      notDirectory: "❎ Not a directory!",
      missingIndex: "❎ Please provide index(es).",
      deletedList: "🧹 Processed:\n%1",
      unknownCmd: "❎ Usage: open <index> | del <index...>"
    }
  },

  onStart: async function ({ response, msg, args, chatId }) {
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

    const baseDir = process.cwd();
    const inputPath = args[0] || ".";
    const resolved = path.isAbsolute(inputPath)
      ? path.resolve(inputPath)
      : path.resolve(path.join(baseDir, inputPath));

    // prevent going outside bot directory
    const dir = resolved.startsWith(baseDir + path.sep) ? resolved : baseDir;

    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory())
      return response.reply(cur.pathNotExist);

    const dirs = [];
    const files = [];
    let total = 0;

    try {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        const isDir = ent.isDirectory();
        let size = 0;
        if (!isDir) {
          try { size = fs.statSync(full).size; } catch { size = 0; }
        }
        else {
          size = getDirSize(full);
        }
        total += size;
        (isDir ? dirs : files).push({ name: ent.name, path: full, isDir, size });
      }
    } catch (e) {
      return response.reply(cur.cannotReadDir);
    }

    const list = [...dirs.sort(sortName), ...files.sort(sortName)];
    if (list.length === 0)
      return response.reply(cur.emptyDir);

    const footerText = cur.footer.replace('%1', formatBytes(total));
    const messageText = list.map((f, i) =>
      `${i + 1}. ${f.isDir ? "📁" : "📄"} ${f.name} (${formatBytes(f.size)})`
    ).join("\n") + `\n\n` + footerText;

    try {
      const sentMsg = await response.reply(messageText);
      if (sentMsg && sentMsg.message_id && global.tele?.replies) {
        global.tele.replies.set(sentMsg.message_id, {
          config: { name: module.exports.config.name },
          author: msg.from.id,
          messageID: sentMsg.message_id,
          data: { dir, list }
        });
      }
    } catch (err) {
      console.error("File command error:", err);
      return response.reply(cur.cannotReadDir);
    }
  },

  onReply: async function ({ bot, response, msg, data, replyMsg, chatId, userId }) {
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

    // Kiểm tra author
    if (!data || !data.author) return;
    if (msg.from.id !== data.author) return;

    const body = (msg.text || msg.caption || "").trim();
    const [rawCmd, ...rest] = body.split(/\s+/);
    if (!rawCmd) return;

    const cmd = rawCmd.toLowerCase();
    // data.data vì data được destructure từ replyData, và list nằm trong data.data
    const list = (data.data && data.data.list) || data.list || [];
    
    // Debug: log để kiểm tra
    if (list.length === 0) {
      console.error("[FILE DEBUG] List is empty:", {
        hasData: !!data.data,
        hasList: !!data.list,
        dataKeys: data.data ? Object.keys(data.data) : [],
        dataKeys2: Object.keys(data)
      });
    }

    if (cmd === "open" || cmd === "o") {
      if (!rest[0]) {
        return response.reply(cur.missingIndex);
      }
      const idx = parseInt(rest[0], 10);
      if (isNaN(idx) || idx < 1 || idx > list.length) {
        return response.reply(cur.invalidIndex);
      }
      const target = list[idx - 1];
      if (!target) {
        return response.reply(cur.invalidIndex);
      }
      if (!target.isDir) {
        return response.reply(cur.notDirectory);
      }
      return module.exports.onStart({ 
        bot, 
        response, 
        msg, 
        chatId, 
        args: [target.path]
      });
    }

    if (["del", "rm", "delete"].includes(cmd)) {
      if (rest.length === 0)
        return response.reply(cur.missingIndex);
      const results = [];
      for (const token of rest) {
        const idx = parseInt(token, 10);
        if (isNaN(idx) || idx < 1 || idx > list.length) {
          continue;
        }
        const f = list[idx - 1];
        if (!f) {
          continue;
        }
        try {
          await fs.remove(f.path);
          results.push(`✔ ${f.name}`);
        } catch {
          results.push(`⚠ ${f.name}`);
        }
      }
      if (results.length === 0) {
        return response.reply(cur.invalidIndex);
      }
      const deletedText = cur.deletedList.replace('%1', results.join("\n"));
      return response.reply(deletedText);
    }

    return response.reply(cur.unknownCmd);
  }
};

function getDirSize(root) {
  let size = 0;
  const stack = [root];
  while (stack.length) {
    const currentDir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path.join(currentDir, e.name);
      try {
        if (e.isDirectory()) stack.push(full);
        else size += fs.statSync(full).size;
      } catch {}
    }
  }
  return size;
}

function formatBytes(bytes) {
  const units = ["B", "KB", "MB", "GB", "TB"]; 
  if (!bytes || bytes <= 0) return `0 ${units[0]}`;
  const i = Math.floor(Math.log2(bytes) / 10);
  return (bytes / 1024 ** i).toFixed(1) + " " + units[i];
}

function sortName(a, b) { return a.name.localeCompare(b.name); }
