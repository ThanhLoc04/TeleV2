module.exports = {
  config: {
    name: "vietqr",
    aliases: ["vq", "qr"],
    version: "1.0.0",
    author: "LocDev",
    description: "Tạo mã QR thanh toán qua VietQR với các thông tin ngân hàng.",
    prefix: true,
    guide: [
      "",
      "vietqr <BANK_ID> <ACCOUNT_NO> - Tạo QR code cơ bản",
      "vietqr <BANK_ID> <ACCOUNT_NO> <AMOUNT> - Thêm số tiền",
      "vietqr <BANK_ID> <ACCOUNT_NO> <AMOUNT> <DESCRIPTION> - Thêm mô tả",
      "vietqr <BANK_ID> <ACCOUNT_NO> amount=<AMOUNT> addInfo=<DESCRIPTION> accountName=<NAME> template=<TEMPLATE> - Dùng options",
      "",
      "Ví dụ:",
      "vietqr VCB 1234567890",
      "vietqr VCB 1234567890 100000",
      "vietqr VCB 1234567890 100000 \"Thanh toan\"",
      "vietqr VCB 1234567890 amount=100000 addInfo=Thanh%20toan accountName=Nguyen%20Van%20A template=compact2"
    ],
    cooldown: 3,
    type: "anyone",
    category: "utility"
  },

  lang: {
    vi: {
      missingParams: "❌ Vui lòng nhập BANK_ID và ACCOUNT_NO.\nVí dụ: vietqr VCB 1234567890",
      generating: "🔄 Đang tạo QR code...",
      success: "✅ Đã tạo QR code thành công!",
      error: "❌ Đã xảy ra lỗi khi tạo QR code.",
      invalidUrl: "❌ URL QR code không hợp lệ."
    },
    en: {
      missingParams: "❌ Please enter BANK_ID and ACCOUNT_NO.\nExample: vietqr VCB 1234567890",
      generating: "🔄 Generating QR code...",
      success: "✅ QR code generated successfully!",
      error: "❌ An error occurred while generating QR code.",
      invalidUrl: "❌ Invalid QR code URL."
    }
  },

  onStart: async ({ response, msg, chatId, args }) => {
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
      // Kiểm tra tham số tối thiểu
      if (!args || args.length < 2) {
        return response.reply(cur.missingParams);
      }

      // Lấy BANK_ID và ACCOUNT_NO (2 tham số đầu tiên)
      const bankId = args[0].toUpperCase().trim();
      const accountNo = args[1].trim();

      // Khởi tạo các biến tùy chọn
      let amount = null;
      let addInfo = null;
      let accountName = null;
      let template = "compact2"; // Mặc định

      // Phân tích các tham số còn lại
      // Có thể là format đơn giản: momo VCB 1234567890 100000 "Thanh toan"
      // Hoặc format options: momo VCB 1234567890 amount=100000 addInfo=Thanh%20toan
      
      let remainingArgs = args.slice(2);
      let hasOptions = false;

      // Kiểm tra xem có sử dụng format options không (có dấu =)
      if (remainingArgs.length > 0 && remainingArgs.some(arg => arg.includes('='))) {
        hasOptions = true;
      }

      if (hasOptions) {
        // Parse format options: amount=100000 addInfo=Description accountName=Name template=compact2
        for (const arg of remainingArgs) {
          if (arg.includes('=')) {
            const [key, ...valueParts] = arg.split('=');
            const value = valueParts.join('='); // Trường hợp value có chứa dấu =
            const lowerKey = key.toLowerCase().trim();

            if (lowerKey === 'amount') {
              amount = value.trim();
            } else if (lowerKey === 'addinfo' || lowerKey === 'add_info' || lowerKey === 'description') {
              addInfo = decodeURIComponent(value.trim());
            } else if (lowerKey === 'accountname' || lowerKey === 'account_name' || lowerKey === 'name') {
              accountName = decodeURIComponent(value.trim());
            } else if (lowerKey === 'template') {
              template = value.trim();
            }
          }
        }
      } else {
        // Parse format đơn giản: momo VCB 1234567890 [AMOUNT] [DESCRIPTION] [ACCOUNT_NAME] [TEMPLATE]
        if (remainingArgs.length >= 1) {
          // Tham số thứ 3 có thể là amount hoặc description (nếu không phải số)
          const arg3 = remainingArgs[0];
          if (/^\d+$/.test(arg3)) {
            amount = arg3;
            if (remainingArgs.length >= 2) {
              addInfo = remainingArgs[1];
              if (remainingArgs.length >= 3) {
                accountName = remainingArgs[2];
                if (remainingArgs.length >= 4) {
                  template = remainingArgs[3];
                }
              }
            }
          } else {
            // Không phải số, coi như là description
            addInfo = arg3;
            if (remainingArgs.length >= 2) {
              accountName = remainingArgs[1];
              if (remainingArgs.length >= 3) {
                template = remainingArgs[2];
              }
            }
          }
        }
      }

      // Tạo URL VietQR
      // Format: https://img.vietqr.io/image/<BANK_ID>-<ACCOUNT_NO>-<TEMPLATE>.png?amount=<AMOUNT>&addInfo=<DESCRIPTION>&accountName=<ACCOUNT_NAME>
      
      let qrUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-${template}.png`;
      
      const params = [];
      if (amount) {
        params.push(`amount=${encodeURIComponent(amount)}`);
      }
      if (addInfo) {
        params.push(`addInfo=${encodeURIComponent(addInfo)}`);
      }
      if (accountName) {
        params.push(`accountName=${encodeURIComponent(accountName)}`);
      }

      if (params.length > 0) {
        qrUrl += `?${params.join('&')}`;
      }

      // Kiểm tra URL hợp lệ
      if (!qrUrl || !qrUrl.startsWith('https://img.vietqr.io/image/')) {
        return response.reply(cur.invalidUrl);
      }

      // Gửi thông báo đang xử lý
      const waitMsg = await response.reply(cur.generating);

      // Tạo caption
      let caption = `${cur.success}\n\n`;
      caption += `🏦 <b>Ngân hàng:</b> ${bankId}\n`;
      caption += `💳 <b>Số tài khoản:</b> ${accountNo}\n`;
      if (amount) {
        caption += `💰 <b>Số tiền:</b> ${parseInt(amount).toLocaleString('vi-VN')} VNĐ\n`;
      }
      if (addInfo) {
        caption += `📝 <b>Nội dung:</b> ${addInfo}\n`;
      }
      if (accountName) {
        caption += `👤 <b>Tên tài khoản:</b> ${accountName}\n`;
      }
      caption += `\n<i>VietQR By LocDev</i>`;

      // Gửi QR code
      try {
        await response.photo(qrUrl, {
          caption: caption,
          parse_mode: 'HTML',
          reply_to_message_id: msg.message_id
        });

        // Xóa tin nhắn "đang xử lý" nếu có
        try {
          if (waitMsg && waitMsg.message_id) {
            await response.bot.deleteMessage(chatId, waitMsg.message_id);
          }
        } catch {}

      } catch (photoError) {
        console.error('Error sending photo:', photoError);
        // Nếu không gửi được ảnh, thử gửi URL
        await response.reply(
          `${cur.error}\n\n🔗 <b>URL QR Code:</b>\n<code>${qrUrl}</code>`,
          { parse_mode: 'HTML' }
        );
      }

    } catch (err) {
      console.error("Momo command error:", err);
      await response.reply(cur.error || "❌ Error");
    }
  }
};

