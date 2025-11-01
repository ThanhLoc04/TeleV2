const ora = require("ora");
const { isHexColor, colors } = require("../../func/colors.js");
const log = require("../../logger/log.js");

const defaultStderrClearLine = process.stderr.clearLine || (() => {});

class CustomError extends Error {
	constructor(obj) {
		if (typeof obj === 'string')
			obj = { message: obj };
		if (typeof obj !== 'object' || obj === null)
			throw new TypeError('Object required');
		obj.message ? super(obj.message) : super();
		Object.assign(this, obj);
	}
}

class TaskQueue {
	constructor(callback) {
		this.queue = [];
		this.running = null;
		this.callback = callback;
	}
	
	push(task) {
		this.queue.push(task);
		if (this.queue.length == 1)
			this.next();
	}
	
	next() {
		if (this.queue.length > 0) {
			const task = this.queue[0];
			this.running = task;
			this.callback(task, async (err, result) => {
				this.running = null;
				this.queue.shift();
				this.next();
			});
		}
	}
	
	length() {
		return this.queue.length;
	}
}

function getType(value) {
	return Object.prototype.toString.call(value).slice(8, -1);
}

function enableStderrClearLine(isEnable = true) {
	process.stderr.clearLine = isEnable ? defaultStderrClearLine : () => { };
}

function createOraDots(text) {
	const spin = new ora({
		text: text,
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
	spin._start = () => {
		enableStderrClearLine(false);
		spin.start();
	};
	spin._stop = () => {
		enableStderrClearLine(true);
		spin.stop();
	};
	return spin;
}

const utils = {
	CustomError,
	TaskQueue,
	getType,
	log,
    logColor: require("../../logger/logColor.js"),
    loading: require("../../logger/loading.js"),
    isHexColor,
    colors,
	createOraDots,
	enableStderrClearLine,
	defaultStderrClearLine,
};

module.exports = utils;