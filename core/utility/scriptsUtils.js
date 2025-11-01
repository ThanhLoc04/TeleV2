const fs = require('fs-extra');
const path = require('path');
const { create, clear } = require('./cache.js');
const getText = require('./language.js');

/**
 * Initialize and clear the cache
 */
const cacheReady = async () => {
  await create();
  await clear();
};

/**
 * Validates a module has required properties
 * @param {Object} module - The module to validate
 * @param {string} moduleType - Type of the module ('command' or 'event')
 * @throws {Error} If module is invalid
 */
const validateModule = (module, moduleType) => {
  if (!module) {
    throw new Error(getText('module', 'noExport'));
  }
  if (!module.config) {
    throw new Error(getText('module', 'missingConfig'));
  }
  if (!module.config.name || typeof module.config.name !== 'string') {
    throw new Error(getText('module', 'invalidName'));
  }
  if (moduleType === 'command' && module.config.aliases) {
    if (!Array.isArray(module.config.aliases) || !module.config.aliases.every(alias => typeof alias === 'string')) {
      throw new Error(getText('module', 'invalidAliases'));
    }
    const aliasesSet = new Set(module.config.aliases);
    if (aliasesSet.size !== module.config.aliases.length) {
      throw new Error(getText('module', 'duplicateAliases'));
    }
    if (aliasesSet.has(module.config.name)) {
      throw new Error(getText('module', 'nameInAliases'));
    }
  }
  if (!module.onStart) {
    throw new Error(getText('module', 'missingOnStart'));
  }
};

/**
 * Loads modules from a directory into a collection
 * @param {string} directory - Directory path to load from
 * @param {string} moduleType - Type of modules being loaded ('command' or 'event')
 * @param {Map} collection - Collection to store loaded modules
 * @returns {Object} Object containing any errors encountered
 */
const loadDirectory = async (directory, moduleType, collection) => {
  const errors = {};
  const usedIdentifiers = new Set();

  try {
    const files = await fs.readdir(directory);
    const jsFiles = files.filter(file => file.endsWith('.js'));

    for (const file of jsFiles) {
      try {
        const modulePath = path.join(directory, file);
        const module = await import(`file://${modulePath}`);
        const moduleExport = module.default || module;

        // validate the module as before
        validateModule(moduleExport, moduleType);

        // Validate identifiers and store full config without trimming.
        if (moduleType === 'command') {
          const { name, aliases = [] } = moduleExport.config;
          if (usedIdentifiers.has(name)) {
            throw new Error(getText('module', 'duplicateCommandName', name));
          }
          for (const alias of aliases) {
            if (usedIdentifiers.has(alias)) {
              throw new Error(getText('module', 'duplicateAliasForCommand', alias, name));
            }
          }
          usedIdentifiers.add(name);
          aliases.forEach(alias => usedIdentifiers.add(alias));
        } else {
          const { name } = moduleExport.config;
          if (usedIdentifiers.has(name)) {
            throw new Error(getText('module', 'duplicateEventName', name));
          }
          usedIdentifiers.add(name);
        }

        // store the full module (with full config) in the collection keyed by name
        collection.set(moduleExport.config.name, moduleExport);
      } catch (error) {
        // Không log lỗi ngay, sẽ hiển thị trong login.js
        errors[file] = error;
      }
    }
  } catch (error) {
    // Không log lỗi ngay, sẽ hiển thị trong login.js
    errors.directory = error;
  }

  return errors;
};

/**
 * Loads all commands and events from their respective directories
 * @returns {Object|false} Object containing errors if any occurred, false otherwise
 */
const scriptsUtils = async () => {
  await cacheReady();

  const errors = {};
  const commandsPath = path.join(process.cwd(), 'scripts', 'commands');
  const eventsPath = path.join(process.cwd(), 'scripts', 'events');

  const [commandErrors, eventErrors] = await Promise.all([
    loadDirectory(commandsPath, 'command', global.tele.commands),
    loadDirectory(eventsPath, 'event', global.tele.events)
  ]);
  Object.assign(errors, commandErrors, eventErrors);

  // Không log ở đây, sẽ hiển thị trong login.js ngay dưới dòng LOADED

  return Object.keys(errors).length === 0 ? false : errors;
};

module.exports = {
  scriptsUtils
};
