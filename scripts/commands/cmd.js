const fs = require('fs-extra');
const path = require('path');
const axios = require('axios');
const { scriptsUtils } = require('../../core/utility/scriptsUtils.js');
const { create, clear } = require('../../core/utility/cache.js');
const getText = require('../../core/utility/language.js');

module.exports = {
  config: {
    name: "cmd",
    aliases: ["c"],
    version: "1.0.0",
    author: "LocDev",
    description: "Quản lý lệnh của bot",
    prefix: true,
    guide: [
      "",
      "cmd load <command> - Tải lại lệnh",
      "cmd loadAll - Nạp tất cả lệnh",
      "cmd install <URLfile> <tên lệnh> - Cài đặt lệnh mới (reply file .js)"
    ],
    cooldown: 0,
    type: "owner",
    category: "system"
  },
  lang: {
    vi: {
      onlyOwner: "❌ Chỉ chủ bot mới có quyền sử dụng lệnh này.",
      loadSuccess: (name) => `✅ Đã tải lại lệnh: ${name}`,
      loadError: (name, error) => `❌ Lỗi khi tải lại lệnh ${name}: ${error}`,
      loadAllSuccess: "✅ Đã nạp lại tất cả lệnh.",
      loadAllError: (error) => `❌ Lỗi khi nạp lại tất cả lệnh: ${error}`,
      commandNotFound: (name) => `❌ Không tìm thấy lệnh: ${name}`,
      fileNotFound: "❌ Không tìm thấy file lệnh.",
      installSuccess: (name) => `✅ Đã cài đặt lệnh: ${name}`,
      installError: (error) => `❌ Lỗi khi cài đặt lệnh: ${error}`,
      needFile: "❌ Vui lòng reply file .js hoặc cung cấp tên file.",
      needName: "❌ Vui lòng cung cấp tên lệnh.",
      invalidSyntax: "❌ Cú pháp không hợp lệ. Dùng: /cmd load|loadAll|install [args]"
    },
    en: {
      onlyOwner: "❌ Only bot owner can use this command.",
      loadSuccess: (name) => `✅ Reloaded command: ${name}`,
      loadError: (name, error) => `❌ Error reloading command ${name}: ${error}`,
      loadAllSuccess: "✅ Reloaded all commands.",
      loadAllError: (error) => `❌ Error reloading all commands: ${error}`,
      commandNotFound: (name) => `❌ Command not found: ${name}`,
      fileNotFound: "❌ Command file not found.",
      installSuccess: (name) => `✅ Installed command: ${name}`,
      installError: (error) => `❌ Error installing command: ${error}`,
      needFile: "❌ Please reply to a .js file or provide file name.",
      needName: "❌ Please provide command name.",
      invalidSyntax: "❌ Invalid syntax. Use: /cmd load|loadAll|install [args]"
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

    const pack = module.exports.lang || {};
    const cur = pack[language] || pack.vi || pack.en || {};
    
    // Helper để gọi text với params
    const t = (key, ...params) => {
      const value = cur[key];
      if (typeof value === "function") return value(...params);
      if (typeof value === "string") return value;
      return `[missing:${key}]`;
    };

    // Kiểm tra quyền owner
    const userId = msg.from.id;
    const ownersList = Array.isArray(global.settings.owner) ? global.settings.owner : [];
    const isOwner = ownersList.map(String).includes(String(userId));
    
    if (!isOwner) {
      return response.reply(t("onlyOwner"));
    }

    if (!args || args.length === 0) {
      return response.reply(t("invalidSyntax"));
    }

    const sub = String(args[0]).toLowerCase();
    const commands = global.tele.commands;
    const commandsPath = path.join(process.cwd(), 'scripts', 'commands');

    // cmd load <command>
    if (sub === 'load') {
      if (!args[1]) {
        return response.reply(t("needName"));
      }
      
      const cmdName = args[1].toLowerCase();
      
      // Tìm command trong Map
      let command = commands.get(cmdName);
      if (!command) {
        // Tìm theo aliases
        for (const cmd of commands.values()) {
          if (cmd.config.aliases && cmd.config.aliases.map(a => a.toLowerCase()).includes(cmdName)) {
            command = cmd;
            break;
          }
        }
      }
      
      if (!command) {
        return response.reply(t("commandNotFound", cmdName));
      }

      const fileName = `${cmdName}.js`;
      const filePath = path.join(commandsPath, fileName);
      
      // Kiểm tra file có tồn tại không
      if (!await fs.pathExists(filePath)) {
        // Thử tìm file theo tên chính xác
        try {
          const files = await fs.readdir(commandsPath);
          const foundFile = files.find(f => {
            if (!f.endsWith('.js')) return false;
            const fullPath = path.join(commandsPath, f);
            try {
              const mod = require(fullPath);
              return mod.config && (
                mod.config.name === cmdName ||
                (mod.config.aliases && mod.config.aliases.includes(cmdName))
              );
            } catch {
              return false;
            }
          });
          
          if (foundFile) {
            const fullPath = path.join(commandsPath, foundFile);
            try {
              // Xóa cache
              await clear();
              
              // Xóa module khỏi require cache
              delete require.cache[require.resolve(fullPath)];
              
              // Load lại module
              const module = await import(`file://${fullPath}`);
              const moduleExport = module.default || module;
              
              // Validate
              if (!moduleExport.config || !moduleExport.config.name) {
                throw new Error("Invalid module structure");
              }
              
              // Xóa command cũ khỏi Map (theo name và aliases)
              const oldName = moduleExport.config.name;
              commands.delete(oldName);
              if (moduleExport.config.aliases) {
                moduleExport.config.aliases.forEach(alias => {
                  // Chỉ xóa nếu alias đó trỏ đến command này
                  const oldCmd = commands.get(alias);
                  if (oldCmd && oldCmd.config.name === oldName) {
                    commands.delete(alias);
                  }
                });
              }
              
              // Thêm lại vào Map
              commands.set(moduleExport.config.name, moduleExport);
              
              return response.reply(t("loadSuccess", moduleExport.config.name));
            } catch (error) {
              return response.reply(t("loadError", cmdName, error.message));
            }
          }
        } catch (err) {
          return response.reply(t("fileNotFound"));
        }
      }

      try {
        // Xóa cache
        await clear();
        
        // Xóa module khỏi require cache nếu có
        try {
          delete require.cache[require.resolve(filePath)];
        } catch {}
        
        // Load lại module
        const module = await import(`file://${filePath}`);
        const moduleExport = module.default || module;
        
        // Validate
        if (!moduleExport.config || !moduleExport.config.name) {
          throw new Error("Invalid module structure");
        }
        
        // Xóa command cũ khỏi Map
        const oldName = moduleExport.config.name;
        commands.delete(oldName);
        if (moduleExport.config.aliases) {
          moduleExport.config.aliases.forEach(alias => {
            const oldCmd = commands.get(alias);
            if (oldCmd && oldCmd.config.name === oldName) {
              commands.delete(alias);
            }
          });
        }
        
        // Thêm lại vào Map
        commands.set(moduleExport.config.name, moduleExport);
        
        return response.reply(t("loadSuccess", moduleExport.config.name));
      } catch (error) {
        return response.reply(t("loadError", cmdName, error.message));
      }
    }

    // cmd loadAll
    if (sub === 'loadall') {
      try {
        await clear();
        const errors = await scriptsUtils();
        if (errors && Object.keys(errors).length > 0) {
          const errorList = Object.entries(errors).map(([file, err]) => 
            `• ${file}: ${err.message || err}`
          ).join('\n');
          return response.reply(`${t("loadAllSuccess")}\n⚠️ Có một số lỗi:\n${errorList}`);
        }
        return response.reply(t("loadAllSuccess"));
      } catch (error) {
        return response.reply(t("loadAllError", error.message));
      }
    }

    // cmd install <URLfile> <tên lệnh>
    if (sub === 'install') {
      if (!args[1]) {
        return response.reply(t("needFile"));
      }
      
      if (!args[2]) {
        return response.reply(t("needName"));
      }
      
      const fileName = args[1];
      const cmdName = args[2];
      const targetPath = path.join(commandsPath, `${cmdName}.js`);
      
      // Kiểm tra nếu có document được reply
      if (msg.reply_to_message && msg.reply_to_message.document) {
        try {
          const fileId = msg.reply_to_message.document.file_id;
          const fileInfo = await bot.getFile(fileId);
          
          // Lấy file URL từ Telegram
          const fileUrl = `https://api.telegram.org/file/bot${bot.token}/${fileInfo.file_path}`;
          
          // Download file
          const downloadPath = path.join(commandsPath, `${cmdName}.js`);
          const fileResponse = await axios({
            method: 'GET',
            url: fileUrl,
            responseType: 'stream',
            timeout: 30000
          });
          
          const writer = fs.createWriteStream(downloadPath);
          fileResponse.data.pipe(writer);
          
          await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
            fileResponse.data.on('error', reject);
          });
          
          // Load command mới
          await clear();
          const module = await import(`file://${downloadPath}`);
          const moduleExport = module.default || module;
          
          if (!moduleExport.config || !moduleExport.config.name) {
            await fs.remove(downloadPath);
            throw new Error("Invalid module structure");
          }
          
          // Xóa command cũ nếu có (theo tên trong config)
          const oldName = moduleExport.config.name;
          commands.delete(oldName);
          if (moduleExport.config.aliases) {
            moduleExport.config.aliases.forEach(alias => {
              const oldCmd = commands.get(alias);
              if (oldCmd && oldCmd.config.name === oldName) {
                commands.delete(alias);
              }
            });
          }
          
          // Thêm command mới
          commands.set(moduleExport.config.name, moduleExport);
          
          return response.reply(t("installSuccess", moduleExport.config.name));
        } catch (error) {
          return response.reply(t("installError", error.message));
        }
      } else {
        // Nếu không có file reply, tìm file trong thư mục commands
        const sourcePath = path.join(commandsPath, fileName);
        if (!await fs.pathExists(sourcePath)) {
          return response.reply(t("fileNotFound"));
        }
        
        try {
          // Copy file
          await fs.copy(sourcePath, targetPath, { overwrite: true });
          
          // Load command mới
          await clear();
          const module = await import(`file://${targetPath}`);
          const moduleExport = module.default || module;
          
          if (!moduleExport.config || !moduleExport.config.name) {
            throw new Error("Invalid module structure");
          }
          
          // Xóa command cũ nếu có
          commands.delete(cmdName);
          if (moduleExport.config.aliases) {
            moduleExport.config.aliases.forEach(alias => {
              const oldCmd = commands.get(alias);
              if (oldCmd && oldCmd.config.name === cmdName) {
                commands.delete(alias);
              }
            });
          }
          
          // Thêm command mới
          commands.set(moduleExport.config.name, moduleExport);
          
          return response.reply(t("installSuccess", moduleExport.config.name));
        } catch (error) {
          return response.reply(t("installError", error.message));
        }
      }
    }

    return response.reply(t("invalidSyntax"));
  }
};
