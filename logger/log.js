const { colors } = require('../func/colors.js');
const moment = require("moment-timezone");

const characters = '';

const getCurrentTime = () =>
  colors.gray(moment().tz("Asia/Ho_Chi_Minh").format("HH:mm:ss DD/MM/YYYY"));

// 👇 Format dữ liệu trước khi in ra console
function formatLogData(data) {
  if (Buffer.isBuffer(data)) {
    const utf8 = data.toString("utf8");
    // Nếu buffer in ra được UTF-8 thì log UTF-8
    if (/^[\x09\x0A\x0D\x20-\x7EÀ-ỹ\s]+$/.test(utf8)) {
      return utf8;
    }
    // Nếu không thì log dạng hex
    return `<Buffer ${data.toString("hex")}>`;
  }

  if (data instanceof Uint8Array) {
    return `<Uint8Array ${Buffer.from(data).toString("hex")}>`;
  }

  if (typeof data === "object" && data !== null) {
    if (data.stack) return data.stack;
    return JSON.stringify(data, null, 2);
  }

  return data;
}

// Hàm in log theo màu + prefix
function logWithColor(prefix, colorFn, ...args) {
  for (let arg of args) {
    console.log(
      `${getCurrentTime()} ${colorFn(`${characters} ${prefix}:`)}`,
      formatLogData(arg)
    );
  }
}

// Các cấp độ log
function logError(prefix, message, ...rest) {
  if (message === undefined) {
    message = prefix;
    prefix = "ERROR";
  }
  logWithColor(prefix, colors.redBright, message, ...rest);
}

function logWarn(prefix, message, ...rest) {
  if (message === undefined) {
    message = prefix;
    prefix = "WARN";
  }
  logWithColor(prefix, colors.yellowBright, message, ...rest);
}

function logInfo(prefix, message, ...rest) {
  if (message === undefined) {
    message = prefix;
    prefix = "INFO";
  }
  logWithColor(prefix, colors.greenBright, message, ...rest);
}

function logSuccess(prefix, message, ...rest) {
  if (message === undefined) {
    message = prefix;
    prefix = "SUCCES";
  }
  logWithColor(prefix, colors.cyanBright, message, ...rest);
}

function logMaster(prefix, message, ...rest) {
  if (message === undefined) {
    message = prefix;
    prefix = "MASTER";
  }
  logWithColor(prefix, (txt) => colors.hex("#eb6734", txt), message, ...rest);
}

// Chỉ log khi NODE_ENV phù hợp
function logDev(...args) {
  if (!["development", "production"].includes(process.env.NODE_ENV)) return;
  try {
    throw new Error();
  } catch (err) {
    const at = err.stack.split("\n")[2];
    let position = at.slice(at.indexOf(process.cwd()) + process.cwd().length + 1);
    if (position.endsWith(")")) position = position.slice(0, -1);
    console.log(`\x1b[36m${position} =>\x1b[0m`, ...args.map(formatLogData));
  }
}

module.exports = {
  err: logError,
  error: logError,
  warn: logWarn,
  info: logInfo,
  success: logSuccess,
  master: logMaster,
  dev: logDev,
};
