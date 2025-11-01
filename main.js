process.noDeprecation = true;
process.env.NTBA_FIX_350 = '1';

const fs = require('fs');
const path = require('path');
const { scriptsUtils } = require('./core/utility/scriptsUtils.js');
const log = require('./logger/log.js');
const { login } = require('./core/system/login.js');
const language = require('./core/utility/language.js');

const settingsPath = path.join(process.cwd(), 'setup/settings.json');
const vipPath = path.join(process.cwd(), 'setup/vip.json');
const statesPath = path.join(process.cwd(), 'setup/states.json');

const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
const vip = JSON.parse(fs.readFileSync(vipPath, 'utf8'));
const states = JSON.parse(fs.readFileSync(statesPath, 'utf8'));

const utils = require("./core/utility/utils.js");
global.utils = utils;

global.settings = settings;
global.vip = vip;
global.states = states;
global.i18n = language;

global.tele = {
  commands: new Map(),
  cooldowns: new Map(),
  replies: new Map(),
  callbacks: new Map(),
  events: new Map()
};

global.db = {
	allChatData: [],        // Tất cả dữ liệu chat 
	allUserData: [],        // Tất cả dữ liệu user
	allGlobalData: [],      // Tất cả dữ liệu global

	chatModel: null,        // Chat model 
	userModel: null,        // User model
	globalModel: null,      // Global model

	chatsData: null,        // Chat data controller 
	usersData: null,        // User data controller
	globalData: null,       // Global data controller

	receivedTheFirstMessage: {} 
};

global.client = {
	cache: {},              
	database: {
		creatingChatData: [],      // Mảng đang tạo chat data
		creatingUserData: [],      // Mảng đang tạo user data
		creatingGlobalData: []     // Mảng đang tạo global data
	}
};

global.temp = {
	createChatData: [],         
	createUserData: [],          
	createChatDataError: []
};

global.scripts = scriptsUtils;

(async () => {
  const scriptErrors = await scriptsUtils();
  login(scriptErrors || {});
})().catch(err => {
  log.error(err);
  process.exit(1);
});

// Watch settings.json for external changes and hot-reload language
try {
  const settingsPathAbs = path.join(process.cwd(), 'setup', 'settings.json');
  let timer;
  fs.watch(settingsPathAbs, { persistent: false }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        const latest = JSON.parse(fs.readFileSync(settingsPathAbs, 'utf8'));
        const oldLang = global.settings.language;
        global.settings = latest;
        if (latest.language && latest.language !== oldLang && global.i18n && typeof global.i18n.setLanguage === 'function') {
          global.i18n.setLanguage(latest.language);
          log.info('LANGUAGE', `Reloaded language => ${latest.language}`);
        }
      } catch (e) {
        log.warn('SETTINGS', `Failed to reload settings: ${e.message}`);
      }
    }, 150);
  });
} catch (_) {}