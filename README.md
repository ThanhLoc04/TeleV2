# TeleV2

A powerful, modular Telegram bot framework built in Node.js.

## Features
- Multi-bot support: manage several Telegram bots at once
- Modular: custom commands, events, callbacks, and replies
- Admin/VIP support with JSON configuration
- Localization (multi-language, hot-reload at runtime)
- SQLite (default) or external database support
- Graceful logging and colorful CLI

## Setup
1. **Clone the repository**
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure the bot:**
   - Edit your settings in `setup/settings.json`
   - Place your Telegram bot tokens in `setup/states.json` under a `tokens` array
4. **Start the bot:**
   ```bash
   npm start
   ```

## Configuration
- `setup/settings.json`: Main config (language, timezone, database, owner, prefix, etc.)
- `setup/vip.json`: List of VIP users/features
- `setup/states.json`: Bot tokens and states
- `language/`: Localization files (EN/VI)

## Adding Commands
Add custom command files to `scripts/commands/`. Example: `autodown.js`, `uptime.js`

## License
ISC

---
**Created by LocDev with ♡**
