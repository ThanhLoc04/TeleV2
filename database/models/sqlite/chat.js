module.exports = function (sequelize) {
	const { Model, DataTypes } = require("sequelize");
	class chatModel extends Model { }
	chatModel.init({
		chatID: {
			type: DataTypes.STRING,
			primaryKey: true
		},
		chatName: DataTypes.STRING,
		chatType: DataTypes.STRING, // "private", "group", "supergroup", "channel"
		description: DataTypes.STRING,
		username: DataTypes.STRING,
		inviteLink: DataTypes.STRING,
		adminIDs: {
			type: DataTypes.JSON,
			defaultValue: []
		},
		members: {
			type: DataTypes.JSON,
			defaultValue: []
		},
		banned: {
			type: DataTypes.JSON,
			defaultValue: {}
		},
		settings: {
			type: DataTypes.JSON,
			defaultValue: {}
		},
		data: {
			type: DataTypes.JSON,
			defaultValue: {}
		},
		isGroup: DataTypes.BOOLEAN
	}, {
		sequelize,
		modelName: "chats"
	});

	return chatModel;
};

