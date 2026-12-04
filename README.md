# KING DULA BOT

A starter WhatsApp bot project with:
- `.menu` — sends `assets/banner.jpg` with owner name and age as the caption.
- `.mediafire <url>` — attempts to resolve a public MediaFire download and sends it as a WhatsApp document when within the configured server limit.
- A simple `/` page that requests a WhatsApp pairing code.

## Important limitations
- This is a starter project, not a deployed bot. You must deploy it to a Node.js host before the Connect page has a public URL.
- Baileys is an unofficial WhatsApp Web client. Use a separate number if possible, follow WhatsApp terms, and understand that unofficial automation may lead to account restrictions.
- Pairing codes are private. Never post them in GitHub, screenshots, or chats.
- MediaFire page structure can change. Some links require passwords, login, or permissions and will not resolve. This bot does not bypass access controls.
- WhatsApp document size, hosting memory/storage, and host bandwidth limits apply. `MAX_DOWNLOAD_MB` defaults to 200 MB; this is deliberately below WhatsApp's maximum to avoid exhausting a small server. Increase only if your host can handle it.
- Do not commit `auth_info/` or `.env`; they contain private credentials.

## Setup
1. Upload this project to a **private** GitHub repository.
2. On your Node.js hosting service, connect the repository and set the start command to `npm start`.
3. Set environment variables:
   - `OWNER_NAME=KING DULA BOT`
   - `OWNER_AGE=20`
   - `OWNER_NUMBER=0787535242`
   - `MAX_DOWNLOAD_MB=200`
4. Deploy. Open the public service URL and enter your WhatsApp number in international format without `+` (Sri Lanka example format: `94XXXXXXXXX`).
5. In WhatsApp: Settings → Linked devices → Link a device → Link with phone number, then enter the code shown by your own Connect page.
6. Send `.menu` or `.mediafire https://www.mediafire.com/file/...` to the bot.

## Local run
```bash
npm install
cp .env.example .env
npm start
```
Open `http://localhost:3000`.

## Banner
Put your own image at `assets/banner.jpg`. Use an image you own or have permission to use.
