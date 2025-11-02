module.exports = {
    config: {
        name: "help",
        aliases: ["h"],
        version: "0.0.2",
        author: "LocDev",
        description: "Hiển thị danh sách lệnh và hướng dẫn sử dụng.",
        prefix: true,
        guide: [
            "",
            "help <command> - Hiển thị hướng dẫn sử dụng của lệnh cụ thể",
            "help all - Hiển thị tất cả lệnh và hướng dẫn sử dụng"
        ],
        cooldown: 5,
        type: "anyone",
        category: "system"
    },

    lang: {
        vi: {
            listHeader: '❏───DANH SÁCH LỆNH─── ⭓',
            categories: {
                'system': 'HỆ THỐNG',
                'utility': 'TIỆN ÍCH',
                'fun': 'GIẢI TRÍ',
                'admin': 'QUẢN TRỊ',
                'tool': 'CÔNG CỤ',
                'info': 'THÔNG TIN',
                'media': 'MEDIA',
                'game': 'GAME',
                'other': 'KHÁC'
            },
            footer1: (count) => `\n⭓─────────────⭔\n  » Hiện tại bot có ${count} lệnh có thể sử dụng`,
            footer2: (prefix) => `  » Gõ ${prefix}help &lt;tên lệnh&gt; để xem chi tiết cách sử dụng lệnh đó`,
            footer3: '  &gt;&gt;&gt;NiioTeam&lt;&lt;&lt;\n⭔─────────────⭓',
            allHeader: (sym) => `${sym} <b>Tất cả lệnh và hướng dẫn</b>\n\n`,
            notFound: (name) => `❌ Không tìm thấy lệnh "<code>${name}</code>" trong hệ thống.`,
            noPerm: (name) => `❌ Bạn không có quyền truy cập lệnh "<code>${name}</code>".`,
            cmdInfo: (sym, name) => `${sym} <b>Thông tin lệnh: ${name}</b>\n\n`,
            desc: '📝 <b>Mô tả:</b> ',
            author: '👤 <b>Tác giả:</b> ',
            version: '📦 <b>Phiên bản:</b> ',
            category: '📂 <b>Danh mục:</b> ',
            type: '👥 <b>Quyền:</b> ',
            cooldown: '⏱️ <b>Cooldown:</b> ',
            aliases: '🏷️ <b>Aliases:</b> ',
            guideTitle: '📖 <b>Hướng dẫn sử dụng:</b>',
            prefixLabel: '🔧 <b>Prefix:</b> '
        },
        en: {
            listHeader: '❏───COMMANDS─── ⭓',
            categories: {
                'system': 'SYSTEM',
                'utility': 'UTILITY',
                'fun': 'FUN',
                'admin': 'ADMIN',
                'tool': 'TOOLS',
                'info': 'INFO',
                'media': 'MEDIA',
                'game': 'GAME',
                'other': 'OTHER'
            },
            footer1: (count) => `\n⭓─────────────⭔\n  » There are ${count} available commands`,
            footer2: (prefix) => `  » Type ${prefix}help &lt;command&gt; for command usage`,
            footer3: '  &gt;&gt;&gt;NiioTeam&lt;&lt;&lt;\n⭔─────────────⭓',
            allHeader: (sym) => `${sym} <b>All commands and guides</b>\n\n`,
            notFound: (name) => `❌ Command "<code>${name}</code>" not found.`,
            noPerm: (name) => `❌ You are not allowed to use "<code>${name}</code>".`,
            cmdInfo: (sym, name) => `${sym} <b>Command info: ${name}</b>\n\n`,
            desc: '📝 <b>Description:</b> ',
            author: '👤 <b>Author:</b> ',
            version: '📦 <b>Version:</b> ',
            category: '📂 <b>Category:</b> ',
            type: '👥 <b>Type:</b> ',
            cooldown: '⏱️ <b>Cooldown:</b> ',
            aliases: '🏷️ <b>Aliases:</b> ',
            guideTitle: '📖 <b>Guide:</b>',
            prefixLabel: '🔧 <b>Prefix:</b> '
        }
    },

    onStart: async ({ bot, response, msg, chatId, args }) => {
        try {
            const esc = (v) => String(v)
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
            const { commands } = global.tele;
            const { prefix } = global.settings;
            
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
            
            const text = module.exports.lang[language] || module.exports.lang.vi;

            const senderID = String(msg.from.id);
            const ownersList = Array.isArray(global.settings.owner) ? global.settings.owner : [];
            const isOwner = ownersList.map(String).includes(senderID);
            const isVIP = global.vip?.uid?.includes(senderID);

            // Nếu không có args => hiển thị danh sách cơ bản
            if (!args || args.length === 0) {
                const categories = {};

                for (const cmd of commands.values()) {
                    const category = cmd.config.category || 'other';
                    if (!categories[category]) categories[category] = [];

                    // Kiểm tra quyền
                    let canAccess = true;
                    if (cmd.config.type === 'owner' && !isOwner) canAccess = false;
                    if (cmd.config.type === 'vip' && !isVIP && !isOwner) canAccess = false;
                    if (cmd.config.type === 'administrator' && !isOwner) canAccess = false;

                    if (canAccess) categories[category].push(cmd);
                }

                let helpText = `${text.listHeader}\n`;

                for (const [cat, cmds] of Object.entries(categories)) {
                    if (cmds.length > 0) {
                        const catName = text.categories[cat] || cat.toUpperCase();
                        helpText += `\n❏───${catName}─── ⭔\n`;

                        const names = cmds.map(cmd => cmd.config.name);
                        for (let i = 0; i < names.length; i += 3)
                            helpText += `⎔${names.slice(i, i + 3).join(' ⎔')}\n`;
                    }
                }

                helpText += text.footer1(commands.size);
                helpText += `\n${text.footer2(prefix)}\n${text.footer3}`;
                return response.reply(helpText, { parse_mode: "HTML" });
            }

            // Nếu là help all
            const name = args[0].toLowerCase();
            if (name === "all") {
                let allHelp = text.allHeader(''); // Bỏ ký hiệu symbols
                for (const cmd of commands.values()) {
                    let canAccess = true;
                    if (cmd.config.type === 'owner' && !isOwner) canAccess = false;
                    if (cmd.config.type === 'vip' && !isVIP && !isOwner) canAccess = false;
                    if (cmd.config.type === 'administrator' && !isOwner) canAccess = false;
                    if (!canAccess) continue;

                    allHelp += `🔹 <b>${cmd.config.name}</b>\n`;
                    allHelp += `📝 ${esc(cmd.config.description || 'No description')}\n`;
                    if (cmd.config.aliases?.length) {
                        const aliasEsc = cmd.config.aliases.map(esc).join(', ');
                        allHelp += `🏷️ Aliases: <code>${aliasEsc}</code>\n`;
                    }

                    if (cmd.config.guide) {
                        allHelp += `📖 ${text.guideTitle}\n`;
                        const pfx = cmd.config.prefix === false ? "" : prefix;
                        const guides = Array.isArray(cmd.config.guide) ? cmd.config.guide : [cmd.config.guide];
                        for (const g of guides) if (g && String(g).trim()) allHelp += `<code>${esc(pfx + cmd.config.name + ' ' + g)}</code>\n`;
                    }

                    allHelp += `⏱️ Cooldown: ${cmd.config.cooldown || 1}s\n`;
                    allHelp += `👥 ${text.type}${cmd.config.type || 'anyone'}\n`;
                    allHelp += `📂 ${text.category}${cmd.config.category || 'other'}\n\n`;
                }
                return response.reply(allHelp, { parse_mode: "HTML" });
            }

            // Tìm lệnh cụ thể
            let target = commands.get(name);
            if (!target) {
                for (const cmd of commands.values()) {
                    if (cmd.config.aliases?.includes(name)) target = cmd;
                }
            }

            if (!target)
                return response.reply(text.notFound(name), { parse_mode: "HTML" });

            // Kiểm tra quyền
            let canAccess = true;
            if (target.config.type === 'owner' && !isOwner) canAccess = false;
            if (target.config.type === 'vip' && !isVIP && !isOwner) canAccess = false;
            if (target.config.type === 'administrator' && !isOwner) canAccess = false;

            if (!canAccess)
                return response.reply(text.noPerm(name), { parse_mode: "HTML" });

            // Hiển thị chi tiết
            let out = text.cmdInfo(prefix, target.config.name);
            out += `${text.desc}${esc(target.config.description || 'Không có mô tả')}\n`;
            out += `${text.author}${target.config.author || 'Không xác định'}\n`;
            out += `${text.version}${target.config.version || '1.0.0'}\n`;
            out += `${text.category}${target.config.category || 'other'}\n`;
            out += `${text.type}${target.config.type || 'anyone'}\n`;
            out += `${text.cooldown}${target.config.cooldown || 1}s\n`;

            if (target.config.aliases?.length) {
                const aliasEsc = target.config.aliases.map(esc).join(', ');
                out += `${text.aliases}<code>${aliasEsc}</code>\n`;
            }

            const prefixInfo = target.config.prefix === false ? 'Không cần' :
                               target.config.prefix === 'both' ? 'Tùy chọn' : 'Bắt buộc';
            out += `${text.prefixLabel}${prefixInfo}\n\n`;

            if (target.config.guide) {
                out += `${text.guideTitle}\n`;
                const pfx = target.config.prefix === false ? "" : prefix;
                const guides = Array.isArray(target.config.guide) ? target.config.guide : [target.config.guide];
                for (const g of guides) if (g && String(g).trim()) out += `<code>${esc(pfx + target.config.name + ' ' + g)}</code>\n`;
            }

            return response.reply(out, { parse_mode: "HTML" });
        } catch (e) {
            console.error(e);
            return response.reply("❌ Lỗi khi hiển thị trợ giúp.");
        }
    }
};
