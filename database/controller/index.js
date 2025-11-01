const { log } = global.utils;
const databaseType = global.settings?.database?.type;

function parseQuery(query, data, obj = {}) {
	if (typeof query != "string" && typeof query != "object")
		throw new Error(`The "query" argument must be of type string or object, got ${typeof query}`);
	if (query == "{}" || !data)
		return data;
	if (typeof query == "string") {
		try {
			query = JSON.parse(query);
		} catch {
			const keys = query.split(".");
			let result = data;
			for (const key of keys) {
				if (result && typeof result === 'object' && key in result) {
					result = result[key];
				} else {
					return null;
				}
			}
			return result;
		}
	}
	const keys = query ? Object.keys(query) : [];
	for (const key of keys) {
		if (typeof query[key] === 'object') {
			if (!Array.isArray(data[key]))
				obj[key] = data.hasOwnProperty(key) ? parseQuery(query[key], data[key] || {}, obj[key]) : null;
			else
				obj[key] = data.hasOwnProperty(key) ? data[key].map(item => parseQuery(query[key], item, {})) : null;
		}
		else
			obj[key] = data.hasOwnProperty(key) ? data[key] : null;
	}
	return obj;
}

module.exports = async function (bot) {
	var chatModel, userModel, globalModel, sequelize = null;
	
	let dbError = null;
	
	switch (databaseType) {
		case "sqlite": {
			// Dynamic import cho ora v8 (ESM module)
			let spin = null;
			try {
				const oraModule = await import("ora");
				const ora = oraModule.default || oraModule;
				spin = ora({
					text: "Connecting to SQLite database...",
					spinner: {
						interval: 80,
						frames: [
							'⠋', '⠙', '⠹',
							'⠸', '⠼', '⠴',
							'⠦', '⠧', '⠇',
							'⠏'
						]
					}
				});
				const defaultClearLine = process.stderr.clearLine;
				process.stderr.clearLine = function () { };
				spin.start();
				try {
					var { chatModel, userModel, globalModel, sequelize } = await require("../connectDB/connectSqlite.js")();
					process.stderr.clearLine = defaultClearLine;
					spin.stop();
					// Log sẽ được hiển thị trong login.js sau dòng SUCCESS
				}
				catch (err) {
					process.stderr.clearLine = defaultClearLine;
					spin.stop();
					dbError = err;
					log.error("SQLITE", "Failed to connect to SQLite database", err);
					// Không exit, để login.js xử lý hiển thị lỗi
				}
			} catch (oraErr) {
				// Nếu không load được ora, bỏ qua spinner
				log.warn("DATABASE", "Could not load ora spinner, continuing without spinner");
				try {
					var { chatModel, userModel, globalModel, sequelize } = await require("../connectDB/connectSqlite.js")();
					// Log sẽ được hiển thị trong login.js sau dòng SUCCESS
				}
				catch (err) {
					dbError = err;
					log.error("SQLITE", "Failed to connect to SQLite database", err);
				}
			}
			break;
		}
		default:
			log?.warn?.(`Database type "${databaseType}" not supported for Telegram. Using SQLite.`) || console.warn(`Database type "${databaseType}" not supported. Using SQLite.`);
			try {
				var { chatModel, userModel, globalModel, sequelize } = await require("../connectDB/connectSqlite.js")();
			} catch (err) {
				dbError = err;
			}
			break;
	}
	
	// Nếu có lỗi, throw để login.js bắt (không khởi tạo data controllers)
	if (dbError) {
		// Khởi tạo global.db với giá trị mặc định để tránh lỗi khi code khác truy cập
		global.db = global.db || {
			allChatData: [],
			allUserData: [],
			allGlobalData: [],
			chatModel: null,
			userModel: null,
			globalModel: null,
			chatsData: null,
			usersData: null,
			globalData: null,
			sequelize: null
		};
		throw dbError;
	}

	const chatsData = await require("./chatsData.js")(databaseType, chatModel, bot, parseQuery);
	const usersData = await require("./usersData.js")(databaseType, userModel, bot, parseQuery);
	const globalData = await require("./globalData.js")(databaseType, globalModel, parseQuery);

	global.db = global.db || {
		allChatData: [],
		allUserData: [],
		allGlobalData: []
	};
	
	global.db = {
		...global.db,
		chatModel,
		userModel,
		globalModel,
		chatsData,
		usersData,
		globalData,
		sequelize
	};

	return {
		chatModel,
		userModel,
		globalModel,
		chatsData,
		usersData,
		globalData,
		sequelize,
		databaseType
	};
};

