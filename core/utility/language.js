const fs = require("fs-extra");
const log = require("../../logger/log.js");
const path = require("path");

const langDir = path.join(process.cwd(), 'language');

// Determine language safely even if global.settings is not ready
let initialLang = 'en';
try {
  if (global.settings && typeof global.settings.language === 'string') {
    initialLang = global.settings.language;
  } else {
    const settingsPath = path.join(process.cwd(), 'setup', 'settings.json');
    if (fs.existsSync(settingsPath)) {
      const cfg = fs.readJsonSync(settingsPath);
      if (cfg && typeof cfg.language === 'string') initialLang = cfg.language;
    }
  }
} catch (_) {}

let pathLanguageFile = path.join(langDir, `${initialLang}.lang`);
if (!fs.existsSync(pathLanguageFile)) {
	log.warn("LANGUAGE", `Can't find language file ${global.settings.language}.lang, using default language file "${path.join(langDir, 'en.lang')}"`);
	pathLanguageFile = path.join(langDir, 'en.lang');
}
const readLanguage = fs.readFileSync(pathLanguageFile, "utf-8");
const languageData = readLanguage
	.split(/\r?\n|\r/)
	.filter(line => line && !line.trim().startsWith("#") && !line.trim().startsWith("//") && line != "");

global.language = convertLangObj(languageData);

function reloadLanguage() {
  try {
    let langPath = path.join(langDir, `${global.settings.language}.lang`);
    if (!fs.existsSync(langPath)) {
      log.warn("LANGUAGE", `Can't find language file ${global.settings.language}.lang, using default language file "${path.join(langDir, 'en.lang')}"`);
      langPath = path.join(langDir, 'en.lang');
    }
    const readLanguage = fs.readFileSync(langPath, "utf-8");
    const languageData = readLanguage
      .split(/\r?\n|\r/)
      .filter(line => line && !line.trim().startsWith("#") && !line.trim().startsWith("//") && line != "");
    global.language = convertLangObj(languageData);
    return true;
  } catch (e) {
    log.error("LANGUAGE", `Reload failed: ${e.message}`);
    return false;
  }
}

function convertLangObj(languageData) {
	const obj = {};
	for (const sentence of languageData) {
		const getSeparator = sentence.indexOf('=');
		const itemKey = sentence.slice(0, getSeparator).trim();
		const itemValue = sentence.slice(getSeparator + 1, sentence.length).trim();
		const head = itemKey.slice(0, itemKey.indexOf('.'));
		const key = itemKey.replace(head + '.', '');
		const value = itemValue.replace(/\\n/gi, '\n');
		if (!obj[head])
			obj[head] = {};
		obj[head][key] = value;
	}

	return obj;
}

function getText(head, key, ...args) {
	let langObj;
	if (typeof head == "object") {
		let pathLanguageFile = path.join(langDir, `${head.lang}.lang`);
		head = head.head;
		if (!fs.existsSync(pathLanguageFile)) {
			log.warn("LANGUAGE", `Can't find language file ${pathLanguageFile}, using default language file "${path.join(langDir, 'en.lang')}"`);
			pathLanguageFile = path.join(langDir, 'en.lang');
		}
		const readLanguage = fs.readFileSync(pathLanguageFile, "utf-8");
		const languageData = readLanguage
			.split(/\r?\n|\r/)
			.filter(line => line && !line.trim().startsWith("#") && !line.trim().startsWith("//") && line != "");
		langObj = convertLangObj(languageData);
	}
	else {
		langObj = global.language;
	}
	if (!langObj[head]?.hasOwnProperty(key))
		return `Can't find text: "${head}.${key}"`;
	let text = langObj[head][key];
	for (let i = args.length - 1; i >= 0; i--)
		text = text.replace(new RegExp(`%${i + 1}`, 'g'), args[i]);

	return text;
}

// Export as callable function with helpers
getText.reload = reloadLanguage;
getText.setLanguage = function setLanguage(lang) {
  if (typeof lang === 'string') {
    global.settings.language = lang;
  }
  return reloadLanguage();
};

module.exports = getText;