const { existsSync, writeJsonSync, readJSONSync } = require("fs-extra");
const moment = require("moment-timezone");
const path = require("path");
const _ = require("lodash");
const { CustomError, TaskQueue, getType } = global.utils || {
	CustomError: class CustomError extends Error { constructor(obj) { super(obj.message); Object.assign(this, obj); } },
	TaskQueue: class TaskQueue { constructor(fn) { this.queue = []; this.fn = fn; } push(task) { return new Promise((resolve, reject) => { this.queue.push(() => { this.fn(task, (err, result) => err ? reject(err) : resolve(result)); }); if (this.queue.length === 1) this.process(); }); } async process() { while (this.queue.length > 0) { const task = this.queue.shift(); await task(); } } },
	getType: (val) => typeof val
};

const optionsWriteJSON = {
	spaces: 2,
	EOL: "\n"
};

const taskQueue = new TaskQueue(function (task, callback) {
	if (getType(task) === "AsyncFunction") {
		task()
			.then(result => callback(null, result))
			.catch(err => callback(err));
	}
	else {
		try {
			const result = task();
			callback(null, result);
		}
		catch (err) {
			callback(err);
		}
	}
});

const creatingChatData = global.client?.database?.creatingChatData || [];

// Helper: Get Telegram Chat Info và format thành cấu trúc dữ liệu của chúng ta
async function getTelegramChatInfo(bot, chatID) {
	try {
		const chat = await bot.getChat(chatID);
		let adminIDs = [];
		let members = [];
		
		// Nếu là group/supergroup, lấy danh sách administrators
		if (['group', 'supergroup'].includes(chat.type)) {
			try {
				const administrators = await bot.getChatAdministrators(chatID);
				adminIDs = administrators.map(admin => admin.user.id.toString());
				// Lấy thông tin members từ administrators
				members = administrators.map(admin => ({
					userID: admin.user.id.toString(),
					firstName: admin.user.first_name || '',
					lastName: admin.user.last_name || '',
					username: admin.user.username || null,
					isAdmin: true,
					status: admin.status,
					inGroup: true,
					count: 0
				}));
			} catch (err) {
				// Nếu không lấy được administrators (có thể không có quyền), chỉ lấy chat info
				console.warn(`Cannot get administrators for chat ${chatID}:`, err.message);
			}
		}

		return {
			chatID: chat.id.toString(),
			chatName: chat.title || `${chat.first_name || ''} ${chat.last_name || ''}`.trim() || `Chat ${chat.id}`,
			chatType: chat.type,
			description: chat.description || null,
			username: chat.username || null,
			inviteLink: chat.invite_link || null,
			adminIDs,
			members,
			isGroup: ['group', 'supergroup', 'channel'].includes(chat.type)
		};
	} catch (err) {
		throw new CustomError({
			name: "TELEGRAM_API_ERROR",
			message: `Failed to get chat info from Telegram: ${err.message}`
		});
	}
}

module.exports = async function (databaseType, chatModel, bot, parseQuery) {
	let Chats = [];
	const pathChatsData = path.join(__dirname, "..", "data/chatsData.json");

	switch (databaseType) {
		case "sqlite": {
			Chats = (await chatModel.findAll()).map(chat => chat.get({ plain: true }));
			break;
		}
		case "json": {
			if (!existsSync(pathChatsData))
				writeJsonSync(pathChatsData, [], optionsWriteJSON);
			Chats = readJSONSync(pathChatsData);
			break;
		}
		default: {
			// Default to sqlite
			Chats = (await chatModel.findAll()).map(chat => chat.get({ plain: true }));
			break;
		}
	}

	global.db.allChatData = Chats;

	async function save(chatID, chatData, mode, path) {
		try {
			let index = _.findIndex(global.db.allChatData, { chatID });
			if (index === -1 && mode === "update") {
				try {
					await create_(chatID);
					index = _.findIndex(global.db.allChatData, { chatID });
				}
				catch (err) {
					throw new CustomError({
						name: "CHAT_NOT_EXIST",
						message: `Can't find chat with chatID: ${chatID} in database`
					});
				}
			}

			switch (mode) {
				case "create": {
					switch (databaseType) {
						case "sqlite": {
							let dataCreated = await chatModel.create(chatData);
							dataCreated = dataCreated.get({ plain: true });
							global.db.allChatData.push(dataCreated);
							return _.cloneDeep(dataCreated);
						}
						case "json": {
							const timeCreate = moment.tz().format();
							chatData.createdAt = timeCreate;
							chatData.updatedAt = timeCreate;
							global.db.allChatData.push(chatData);
							writeJsonSync(pathChatsData, global.db.allChatData, optionsWriteJSON);
							return _.cloneDeep(chatData);
						}
						default: {
							break;
						}
					}
					break;
				}
				case "update": {
					const oldChatData = global.db.allChatData[index];
					const dataWillChange = {};

					if (Array.isArray(path) && Array.isArray(chatData)) {
						path.forEach((p, idx) => {
							const key = p.split(".")[0];
							dataWillChange[key] = oldChatData[key];
							_.set(dataWillChange, p, chatData[idx]);
						});
					}
					else
						if (path && typeof path === "string" || Array.isArray(path)) {
							const key = Array.isArray(path) ? path[0] : path.split(".")[0];
							dataWillChange[key] = oldChatData[key];
							_.set(dataWillChange, path, chatData);
						}
						else
							for (const key in chatData)
								dataWillChange[key] = chatData[key];

					switch (databaseType) {
						case "sqlite": {
							const chat = await chatModel.findOne({ where: { chatID } });
							const dataUpdated = (await chat.update(dataWillChange)).get({ plain: true });
							global.db.allChatData[index] = dataUpdated;
							return _.cloneDeep(dataUpdated);
						}
						case "json": {
							dataWillChange.updatedAt = moment.tz().format();
							global.db.allChatData[index] = {
								...oldChatData,
								...dataWillChange
							};
							writeJsonSync(pathChatsData, global.db.allChatData, optionsWriteJSON);
							return _.cloneDeep(global.db.allChatData[index]);
						}
						default:
							break;
					}
					break;
				}
				case "delete": {
					if (index != -1) {
						global.db.allChatData.splice(index, 1);
						switch (databaseType) {
							case "sqlite":
								await chatModel.destroy({ where: { chatID } });
								break;
							case "json":
								writeJsonSync(pathChatsData, global.db.allChatData, optionsWriteJSON);
								break;
							default:
								break;
						}
					}
					break;
				}
				default: {
					break;
				}
			}
			return null;
		}
		catch (err) {
			throw err;
		}
	}

	async function create_(chatID, chatInfo) {
		const findInCreatingData = creatingChatData.find(c => c.chatID == chatID);
		if (findInCreatingData)
			return findInCreatingData.promise;

		const queue = new Promise(async function (resolve_, reject_) {
			try {
				if (global.db.allChatData.some(c => c.chatID == chatID)) {
					throw new CustomError({
						name: "DATA_ALREADY_EXISTS",
						message: `Chat with id "${chatID}" already exists in the data`
					});
				}
				
				// Get chat info from Telegram API
				const telegramChatInfo = chatInfo || await getTelegramChatInfo(bot, chatID);
				
				let chatData = {
					chatID: telegramChatInfo.chatID,
					chatName: telegramChatInfo.chatName,
					chatType: telegramChatInfo.chatType,
					description: telegramChatInfo.description,
					username: telegramChatInfo.username,
					inviteLink: telegramChatInfo.inviteLink,
					adminIDs: telegramChatInfo.adminIDs,
					members: telegramChatInfo.members,
					banned: {},
					settings: {
						sendWelcomeMessage: true,
						sendLeaveMessage: true,
						sendRankupMessage: false,
						customCommand: true
					},
					data: {},
					isGroup: telegramChatInfo.isGroup
				};
				chatData = await save(chatID, chatData, "create");
				resolve_(_.cloneDeep(chatData));
			}
			catch (err) {
				reject_(err);
			}
			const findIndex = creatingChatData.findIndex(c => c.chatID == chatID);
			if (findIndex != -1)
				creatingChatData.splice(findIndex, 1);
		});
		creatingChatData.push({
			chatID,
			promise: queue
		});
		return queue;
	}

	async function create(chatID, chatInfo) {
		return new Promise(function (resolve, reject) {
			taskQueue.push(async function () {
				create_(chatID, chatInfo)
					.then(resolve)
					.catch(reject);
			});
		});
	}

	async function refreshInfo(chatID, newChatInfo) {
		return new Promise(function (resolve, reject) {
			taskQueue.push(async function () {
				try {
					const chatInfo = await get_(chatID);
					newChatInfo = newChatInfo || await getTelegramChatInfo(bot, chatID);
					
					let oldMembers = chatInfo.members || [];
					const newMembers = [];
					
					// Update members from new chat info
					if (newChatInfo.members && newChatInfo.members.length > 0) {
						for (const user of newChatInfo.members) {
							const userID = user.userID || user.user_id;
							const indexUser = _.findIndex(oldMembers, { userID });
							const oldDataUser = oldMembers[indexUser] || {};
							const data = {
								userID,
								...oldDataUser,
								firstName: user.firstName || user.first_name || '',
								lastName: user.lastName || user.last_name || '',
								username: user.username || null,
								isAdmin: user.isAdmin || false,
								status: user.status || 'member',
								inGroup: true,
								count: oldDataUser.count || 0
							};
							if (indexUser != -1) oldMembers[indexUser] = data;
							else oldMembers.push(data);
							newMembers.push(data);
						}
					}
					
					// Mark old members as not in group
					oldMembers = oldMembers.map(user => {
						if (!newMembers.find(m => m.userID == user.userID)) {
							user.inGroup = false;
						}
						return user;
					});

					let chatData = {
						...chatInfo,
						chatName: newChatInfo.chatName,
						chatType: newChatInfo.chatType,
						description: newChatInfo.description,
						username: newChatInfo.username,
						inviteLink: newChatInfo.inviteLink,
						adminIDs: newChatInfo.adminIDs,
						members: oldMembers
					};

					chatData = await save(chatID, chatData, "update");
					return resolve(_.cloneDeep(chatData));
				}
				catch (err) {
					return reject(err);
				}
			});
		});
	}

	function getAll(path, defaultValue, query) {
		return new Promise(async function (resolve, reject) {
			taskQueue.push(async function () {
				try {
					let dataReturn = _.cloneDeep(global.db.allChatData);

					if (query)
						if (typeof query !== "string")
							throw new CustomError({
								name: "INVALID_QUERY",
								message: `The third argument (query) must be a string, not a ${typeof query}`
							});
						else
							dataReturn = dataReturn.map(cData => parseQuery(query, cData));

					if (path)
						if (!["string", "object"].includes(typeof path))
							throw new CustomError({
								name: "INVALID_PATH",
								message: `The first argument (path) must be a string or an object, not a ${typeof path}`
							});
						else
							if (typeof path === "string")
								return resolve(dataReturn.map(cData => _.get(cData, path, defaultValue)));
							else
								return resolve(dataReturn.map(cData => _.times(path.length, i => _.get(cData, path[i], defaultValue[i]))));

					return resolve(dataReturn);
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	async function get_(chatID, path, defaultValue, query) {
		if (!chatID || (typeof chatID !== "string" && typeof chatID !== "number")) {
			throw new CustomError({
				name: "INVALID_CHAT_ID",
				message: `The first argument (chatID) must be a string or number, not a ${typeof chatID}`
			});
		}
		chatID = chatID.toString();
		let chatData;

		const index = global.db.allChatData.findIndex(c => c.chatID == chatID);
		if (index === -1)
			chatData = await create_(chatID);
		else
			chatData = global.db.allChatData[index];

		if (query)
			if (typeof query != "string")
				throw new CustomError({
					name: "INVALID_QUERY",
					message: `The fourth argument (query) must be a string, not a ${typeof query}`
				});
			else
				chatData = parseQuery(query, chatData);

		if (path)
			if (!["string", "object"].includes(typeof path))
				throw new CustomError({
					name: "INVALID_PATH",
					message: `The second argument (path) must be a string or an object, not a ${typeof path}`
				});
			else
				if (typeof path === "string")
					return _.cloneDeep(_.get(chatData, path, defaultValue));
				else
					return _.cloneDeep(_.times(path.length, i => _.get(chatData, path[i], defaultValue[i])));

		return _.cloneDeep(chatData);
	}

	async function get(chatID, path, defaultValue, query) {
		return new Promise(async function (resolve, reject) {
			taskQueue.push(function () {
				get_(chatID, path, defaultValue, query)
					.then(resolve)
					.catch(reject);
			});
		});
	}

	async function set(chatID, updateData, path, query) {
		return new Promise(async function (resolve, reject) {
			taskQueue.push(async function () {
				try {
					if (!chatID || (typeof chatID !== "string" && typeof chatID !== "number")) {
						throw new CustomError({
							name: "INVALID_CHAT_ID",
							message: `The first argument (chatID) must be a string or number, not a ${typeof chatID}`
						});
					}
					chatID = chatID.toString();
					if (!path && (typeof updateData != "object" || Array.isArray(updateData)))
						throw new CustomError({
							name: "INVALID_UPDATE_DATA",
							message: `The second argument (updateData) must be an object, not a ${typeof updateData}`
						});
					const chatData = await save(chatID, updateData, "update", path);
					if (query)
						if (typeof query !== "string")
							throw new CustomError({
								name: "INVALID_QUERY",
								message: `The fourth argument (query) must be a string, not a ${typeof query}`
							});
						else
							return resolve(_.cloneDeep(parseQuery(query, chatData)));
					return resolve(_.cloneDeep(chatData));
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	async function deleteKey(chatID, path, query) {
		return new Promise(async function (resolve, reject) {
			taskQueue.push(async function () {
				try {
					if (!chatID || (typeof chatID !== "string" && typeof chatID !== "number")) {
						throw new CustomError({
							name: "INVALID_CHAT_ID",
							message: `The first argument (chatID) must be a string or number, not a ${typeof chatID}`
						});
					}
					chatID = chatID.toString();
					if (typeof path !== "string")
						throw new CustomError({
							name: "INVALID_PATH",
							message: `The second argument (path) must be a string, not a ${typeof path}`
						});
					const spitPath = path.split(".");
					if (spitPath.length == 1)
						throw new CustomError({
							name: "INVALID_PATH",
							message: `Can't delete key "${path}" because it's a root key`
						});
					const parent = spitPath.slice(0, spitPath.length - 1).join(".");
					const parentData = await get_(chatID, parent);
					if (!parentData)
						throw new CustomError({
							name: "KEY_NOT_FOUND",
							message: `Can't find key "${parent}" in chat with chatID: ${chatID}`
						});

					_.unset(parentData, spitPath[spitPath.length - 1]);
					const setData = await save(chatID, parentData, "update", parent);
					if (query)
						if (typeof query !== "string")
							throw new CustomError({
								name: "INVALID_QUERY",
								message: `The fourth argument (query) must be a string, not a ${typeof query}`
							});
						else
							return resolve(_.cloneDeep(parseQuery(query, setData)));
					return resolve(_.cloneDeep(setData));
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	async function remove(chatID) {
		return new Promise(async function (resolve, reject) {
			taskQueue.push(async function () {
				try {
					if (!chatID || (typeof chatID !== "string" && typeof chatID !== "number")) {
						throw new CustomError({
							name: "INVALID_CHAT_ID",
							message: `The first argument (chatID) must be a string or number, not a ${typeof chatID}`
						});
					}
					chatID = chatID.toString();
					await save(chatID, { chatID }, "delete");
					return resolve(true);
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	return {
		existsSync: function existsSync(chatID) {
			return global.db.allChatData.some(c => c.chatID == chatID);
		},
		create,
		refreshInfo,
		getAll,
		get,
		set,
		deleteKey,
		remove
	};
};

