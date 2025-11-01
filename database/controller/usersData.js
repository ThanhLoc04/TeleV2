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

const creatingUserData = global.client?.database?.creatingUserData || [];

// Helper: Get Telegram User Info từ Bot API
async function getTelegramUserInfo(bot, userID) {
	try {
		// Thử lấy từ chat private trước (nếu có)
		try {
			const chat = await bot.getChat(userID);
			return {
				userID: userID.toString(),
				firstName: chat.first_name || '',
				lastName: chat.last_name || '',
				username: chat.username || null,
				languageCode: chat.language_code || null
			};
		} catch {
			// Nếu không lấy được, trả về thông tin cơ bản
			return {
				userID: userID.toString(),
				firstName: '',
				lastName: '',
				username: null,
				languageCode: null
			};
		}
	} catch (err) {
		throw new CustomError({
			name: "TELEGRAM_API_ERROR",
			message: `Failed to get user info from Telegram: ${err.message}`
		});
	}
}

module.exports = async function (databaseType, userModel, bot, parseQuery) {
	let Users = [];
	const pathUsersData = path.join(__dirname, "..", "data/usersData.json");

	switch (databaseType) {
		case "sqlite": {
			Users = (await userModel.findAll()).map(user => user.get({ plain: true }));
			break;
		}
		case "json": {
			if (!existsSync(pathUsersData))
				writeJsonSync(pathUsersData, [], optionsWriteJSON);
			Users = readJSONSync(pathUsersData);
			break;
		}
		default: {
			Users = (await userModel.findAll()).map(user => user.get({ plain: true }));
			break;
		}
	}
	global.db.allUserData = Users;

	async function save(userID, userData, mode, path) {
		try {
			let index = _.findIndex(global.db.allUserData, { userID });
			if (index === -1 && mode === "update") {
				try {
					await create_(userID);
					index = _.findIndex(global.db.allUserData, { userID });
				}
				catch (err) {
					throw new CustomError({
						name: "USER_NOT_FOUND",
						message: `Can't find user with userID: ${userID} in database`
					});
				}
			}

			switch (mode) {
				case "create": {
					switch (databaseType) {
						case "sqlite": {
							let dataCreated = await userModel.create(userData);
							dataCreated = dataCreated.get({ plain: true });
							global.db.allUserData.push(dataCreated);
							return _.cloneDeep(dataCreated);
						}
						case "json": {
							const timeCreate = moment.tz().format();
							userData.createdAt = timeCreate;
							userData.updatedAt = timeCreate;
							global.db.allUserData.push(userData);
							writeJsonSync(pathUsersData, global.db.allUserData, optionsWriteJSON);
							return _.cloneDeep(userData);
						}
						default: {
							break;
						}
					}
					break;
				}
				case "update": {
					const oldUserData = global.db.allUserData[index];
					const dataWillChange = {};

					if (Array.isArray(path) && Array.isArray(userData)) {
						path.forEach((p, idx) => {
							const key = p.split(".")[0];
							dataWillChange[key] = oldUserData[key];
							_.set(dataWillChange, p, userData[idx]);
						});
					}
					else
						if (path && typeof path === "string" || Array.isArray(path)) {
							const key = Array.isArray(path) ? path[0] : path.split(".")[0];
							dataWillChange[key] = oldUserData[key];
							_.set(dataWillChange, path, userData);
						}
						else
							for (const key in userData)
								dataWillChange[key] = userData[key];

					switch (databaseType) {
						case "sqlite": {
							const user = await userModel.findOne({ where: { userID } });
							const dataUpdated = (await user.update(dataWillChange)).get({ plain: true });
							global.db.allUserData[index] = dataUpdated;
							return _.cloneDeep(dataUpdated);
						}
						case "json": {
							dataWillChange.updatedAt = moment.tz().format();
							global.db.allUserData[index] = {
								...oldUserData,
								...dataWillChange
							};
							writeJsonSync(pathUsersData, global.db.allUserData, optionsWriteJSON);
							return _.cloneDeep(global.db.allUserData[index]);
						}
					}
					break;
				}
				case "remove": {
					if (index != -1) {
						global.db.allUserData.splice(index, 1);
						switch (databaseType) {
							case "sqlite":
								await userModel.destroy({ where: { userID } });
								break;
							case "json":
								writeJsonSync(pathUsersData, global.db.allUserData, optionsWriteJSON);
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

	function getNameInDB(userID) {
		const userData = global.db.allUserData.find(u => u.userID == userID);
		if (userData) {
			const firstName = userData.firstName || '';
			const lastName = userData.lastName || '';
			return `${firstName} ${lastName}`.trim() || userData.username || `User ${userID}`;
		}
		return null;
	}

	async function getName(userID, checkData = true) {
		if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
			throw new CustomError({
				name: "INVALID_USER_ID",
				message: `The first argument (userID) must be a string or number, not ${typeof userID}`
			});
		}
		userID = userID.toString();

		if (checkData)
			return getNameInDB(userID);

		try {
			const userInfo = await getTelegramUserInfo(bot, userID);
			const firstName = userInfo.firstName || '';
			const lastName = userInfo.lastName || '';
			return `${firstName} ${lastName}`.trim() || userInfo.username || `User ${userID}`;
		}
		catch (error) {
			return getNameInDB(userID);
		}
	}

	async function getAvatarUrl(userID) {
		if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
			throw new CustomError({
				name: "INVALID_USER_ID",
				message: `The first argument (userID) must be a string or number, not ${typeof userID}`
			});
		}
		userID = userID.toString();
		try {
			// Lấy profile photos từ Telegram
			const photos = await bot.getUserProfilePhotos(userID, { limit: 1 });
			if (photos.total_count > 0 && photos.photos.length > 0) {
				const file = await bot.getFile(photos.photos[0][0].file_id);
				// Trả về URL của file từ Telegram
				return `https://api.telegram.org/file/bot${bot.token}/${file.file_path}`;
			}
			// Default avatar nếu không có
			return null;
		}
		catch (err) {
			// Return null if can't get avatar
			return null;
		}
	}

	async function create_(userID, userInfo) {
		const findInCreatingData = creatingUserData.find(u => u.userID == userID);
		if (findInCreatingData)
			return findInCreatingData.promise;

		const queue = new Promise(async function (resolve_, reject_) {
			try {
				if (global.db.allUserData.some(u => u.userID == userID)) {
					throw new CustomError({
						name: "DATA_ALREADY_EXISTS",
						message: `User with id "${userID}" already exists in the data`
					});
				}
				userID = userID.toString();
				
				// Get user info from Telegram API
				userInfo = userInfo || await getTelegramUserInfo(bot, userID);
				
				let userData = {
					userID,
					firstName: userInfo.firstName || '',
					lastName: userInfo.lastName || '',
					username: userInfo.username || null,
					languageCode: userInfo.languageCode || null,
					exp: 0,
					money: 0,
					banned: {},
					settings: {},
					data: {}
				};
				userData = await save(userID, userData, "create");
				resolve_(_.cloneDeep(userData));
			}
			catch (err) {
				reject_(err);
			}
			const findIndex = creatingUserData.findIndex(u => u.userID == userID);
			if (findIndex != -1)
				creatingUserData.splice(findIndex, 1);
		});
		creatingUserData.push({
			userID,
			promise: queue
		});
		return queue;
	}

	async function create(userID, userInfo) {
		return new Promise(function (resolve, reject) {
			taskQueue.push(function () {
				create_(userID, userInfo)
					.then(resolve)
					.catch(reject);
			});
		});
	}

	async function refreshInfo(userID, updateInfoUser) {
		return new Promise(async function (resolve, reject) {
			taskQueue.push(async function () {
				try {
					if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
						throw new CustomError({
							name: "INVALID_USER_ID",
							message: `The first argument (userID) must be a string or number, not ${typeof userID}`
						});
					}
					userID = userID.toString();
					const infoUser = await get_(userID);
					updateInfoUser = updateInfoUser || await getTelegramUserInfo(bot, userID);

					const newData = {
						firstName: updateInfoUser.firstName || '',
						lastName: updateInfoUser.lastName || '',
						username: updateInfoUser.username || null,
						languageCode: updateInfoUser.languageCode || null
					};
					let userData = {
						...infoUser,
						...newData
					};

					userData = await save(userID, userData, "update");
					resolve(_.cloneDeep(userData));
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	function getAll(path, defaultValue, query) {
		return new Promise((resolve, reject) => {
			taskQueue.push(function () {
				try {
					let dataReturn = _.cloneDeep(global.db.allUserData);

					if (query)
						if (typeof query !== "string")
							throw new CustomError({
								name: "INVALID_QUERY",
								message: `The third argument (query) must be a string, not ${typeof query}`
							});
						else
							dataReturn = dataReturn.map(uData => parseQuery(query, uData));

					if (path)
						if (!["string", "object"].includes(typeof path))
							throw new CustomError({
								name: "INVALID_PATH",
								message: `The first argument (path) must be a string or object, not ${typeof path}`
							});
						else
							if (typeof path === "string")
								return resolve(dataReturn.map(uData => _.get(uData, path, defaultValue)));
							else
								return resolve(dataReturn.map(uData => _.times(path.length, i => _.get(uData, path[i], defaultValue[i]))));

					return resolve(dataReturn);
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	async function get_(userID, path, defaultValue, query) {
		if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
			throw new CustomError({
				name: "INVALID_USER_ID",
				message: `The first argument (userID) must be a string or number, not ${typeof userID}`
			});
		}
		userID = userID.toString();
		let userData;

		const index = global.db.allUserData.findIndex(u => u.userID == userID);
		if (index === -1)
			userData = await create_(userID);
		else
			userData = global.db.allUserData[index];

		if (query)
			if (typeof query !== "string")
				throw new CustomError({
					name: "INVALID_QUERY",
					message: `The fourth argument (query) must be a string, not ${typeof query}`
				});

			else
				userData = parseQuery(query, userData);

		if (path)
			if (!["string", "array"].includes(typeof path))
				throw new CustomError({
					name: "INVALID_PATH",
					message: `The second argument (path) must be a string or array, not ${typeof path}`
				});
			else
				if (typeof path === "string")
					return _.cloneDeep(_.get(userData, path, defaultValue));
				else
					return _.cloneDeep(_.times(path.length, i => _.get(userData, path[i], defaultValue[i])));

		return _.cloneDeep(userData);
	}

	async function get(userID, path, defaultValue, query) {
		return new Promise((resolve, reject) => {
			taskQueue.push(function () {
				get_(userID, path, defaultValue, query)
					.then(resolve)
					.catch(reject);
			});
		});
	}

	async function set(userID, updateData, path, query) {
		return new Promise((resolve, reject) => {
			taskQueue.push(async function () {
				try {
					if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
						throw new CustomError({
							name: "INVALID_USER_ID",
							message: `The first argument (userID) must be a string or number, not ${typeof userID}`
						});
					}
					userID = userID.toString();

					if (!path && (typeof updateData != "object" || typeof updateData == "object" && Array.isArray(updateData)))
						throw new CustomError({
							name: "INVALID_UPDATE_DATA",
							message: `The second argument (updateData) must be an object, not ${typeof updateData}`
						});

					const userData = await save(userID, updateData, "update", path);
					if (query)
						if (typeof query !== "string")
							throw new CustomError({
								name: "INVALID_QUERY",
								message: `The fourth argument (query) must be a string, not ${typeof query}`
							});
						else
							return resolve(_.cloneDeep(parseQuery(query, userData)));

					return resolve(_.cloneDeep(userData));
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	async function deleteKey(userID, path, query) {
		return new Promise(async function (resolve, reject) {
			taskQueue.push(async function () {
				try {
					if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
						throw new CustomError({
							name: "INVALID_USER_ID",
							message: `The first argument (userID) must be a string or number, not a ${typeof userID}`
						});
					}
					userID = userID.toString();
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
					const parentData = await get_(userID, parent);
					if (!parentData)
						throw new CustomError({
							name: "INVALID_PATH",
							message: `Can't find key "${parent}" in user with userID: ${userID}`
						});

					_.unset(parentData, spitPath[spitPath.length - 1]);
					const setData = await save(userID, parentData, "update", parent);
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

	async function getMoney(userID) {
		return new Promise((resolve, reject) => {
			taskQueue.push(async function () {
				try {
					if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
						throw new CustomError({
							name: "INVALID_USER_ID",
							message: `The first argument (userID) must be a string or number, not ${typeof userID}`
						});
					}
					userID = userID.toString();
					const money = await get_(userID, "money");
					resolve(money);
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	async function addMoney(userID, money, query) {
		return new Promise((resolve, reject) => {
			taskQueue.push(async function () {
				try {
					if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
						throw new CustomError({
							name: "INVALID_USER_ID",
							message: `The first argument (userID) must be a string or number, not ${typeof userID}`
						});
					}
					userID = userID.toString();
					if (isNaN(money)) {
						throw new CustomError({
							name: "INVALID_MONEY",
							message: `The second argument (money) must be a number, not ${typeof money}`
						});
					}
					if (!global.db.allUserData.some(u => u.userID == userID))
						await create_(userID);
					const currentMoney = await get_(userID, "money");
					const newMoney = currentMoney + money;
					const userData = await save(userID, newMoney, "update", "money");
					if (query)
						if (typeof query !== "string")
							throw new CustomError({
								name: "INVALID_QUERY",
								message: `The third argument (query) must be a string, not ${typeof query}`
							});
						else
							return resolve(_.cloneDeep(parseQuery(query, userData)));

					return resolve(_.cloneDeep(userData));
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	async function subtractMoney(userID, money, query) {
		return new Promise((resolve, reject) => {
			taskQueue.push(async function () {
				try {
					if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
						throw new CustomError({
							name: "INVALID_USER_ID",
							message: `The first argument (userID) must be a string or number, not ${typeof userID}`
						});
					}
					userID = userID.toString();
					if (isNaN(money)) {
						throw new CustomError({
							name: "INVALID_MONEY",
							message: `The second argument (money) must be a number, not ${typeof money}`
						});
					}
					if (!global.db.allUserData.some(u => u.userID == userID))
						await create_(userID);
					const currentMoney = await get_(userID, "money");
					const newMoney = currentMoney - money;
					const userData = await save(userID, newMoney, "update", "money");
					if (query)
						if (typeof query !== "string")
							throw new CustomError({
								name: "INVALID_QUERY",
								message: `The third argument (query) must be a string, not ${typeof query}`
							});
						else
							return resolve(_.cloneDeep(parseQuery(query, userData)));
					return resolve(_.cloneDeep(userData));
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	async function remove(userID) {
		return new Promise((resolve, reject) => {
			taskQueue.push(async function () {
				try {
					if (!userID || (typeof userID !== "string" && typeof userID !== "number")) {
						throw new CustomError({
							name: "INVALID_USER_ID",
							message: `The first argument (userID) must be a string or number, not ${typeof userID}`
						});
					}
					userID = userID.toString();
					await save(userID, { userID }, "remove");
					return resolve(true);
				}
				catch (err) {
					reject(err);
				}
			});
		});
	}

	return {
		existsSync: function existsSync(userID) {
			return global.db.allUserData.some(u => u.userID == userID);
		},
		getName,
		getNameInDB,
		getAvatarUrl,
		create,
		refreshInfo,
		getAll,
		get,
		set,
		deleteKey,
		getMoney,
		addMoney,
		subtractMoney,
		remove
	};
};

