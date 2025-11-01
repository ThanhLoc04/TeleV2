module.exports = async function () {
	const { Sequelize } = require("sequelize");
	const path = __dirname + "/../data/data.sqlite";
	const sequelize = new Sequelize({
		dialect: "sqlite",
		host: path,
		logging: false
	});

	const chatModel = require("../models/sqlite/chat.js")(sequelize);
	const userModel = require("../models/sqlite/user.js")(sequelize);
	const globalModel = require("../models/sqlite/global.js")(sequelize);

	await sequelize.sync({ force: false });

	return {
		chatModel,
		userModel,
		globalModel,
		sequelize
	};
};

