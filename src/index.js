
require("dotenv").config();
const express = require("express");
const pino = require("pino");
const fs = require("fs");
const path = require("path");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require("@whiskeysockets/baileys");
const { downloadMediaFire } = require("./mediafire");

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 25851);
const OWNER_NAME = process.env.OWNER_NAME || "KING DULA BOT";
const OWNER_AGE = process.env.OWNER_AGE || "20";
const OWNER_NUMBER = process.env.OWNER_NUMBER || "0787535242";
let sock;
let latestPairCode = "";
let connectionStatus = "disconnected";
let starting = false;

app.get("/", (_req, res) => {
  res.type("html").send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${OWNER_NAME}</title><style>body{margin:0;background:#100d18;color:#fff;font:16px Arial;display:grid;place-items:center;min-height:100vh}.card{max-width:440px;margin:20px;padding:28px;border:1px solid #69469b;border-radius:20px;background:#21182e;text-align:center}h1{color:#d8b5ff}input,button{box-sizing:border-box;width:100%;padding:14px;margin-top:12px;border-radius:10px;border:0}button{background:#8c55d9;color:white;font-weight:bold}small{color:#c8bbd9}</style></head><body><main class="card"><h1>👑 ${OWNER_NAME}</h1><p>WhatsApp Connect</p><form method="post" action="/pair"><input name="number" placeholder="WhatsApp number e.g. 9477XXXXXXX" required><button>Get Pair Code</button></form><p><small>Status: ${connectionStatus}</small></p><p><small>Use your own WhatsApp account. Never share your pairing code.</small></p></main></body></html>`);
});

app.post("/pair", async (req, res) => {
  const number = String(req.body.number || "").replace(/\D/g, "");
  if (number.length < 8 || number.length > 15) return res.status(400).send("Enter a valid international phone number without +.");
  try {
    await startBot(number);
    const code = await waitForPairCode();
    res.type("html").send(`<body style="background:#100d18;color:white;font:18px Arial;text-align:center;padding:40px"><h2>👑 ${OWNER_NAME}</h2><p>Your WhatsApp pairing code:</p><h1 style="letter-spacing:8px;color:#d8b5ff">${code || "Please refresh in a moment"}</h1><p>WhatsApp → Linked devices → Link a device → Link with phone number</p><p>Do not share this code.</p><a style="color:#d8b5ff" href="/">Back</a></body>`);
  } catch (e) {
    console.error(e);
    res.status(500).send("Could not create pairing code. Check server logs and try again.");
  }
});

app.get("/status", (_req, res) => res.json({ name: OWNER_NAME, status: connectionStatus, pairCodeAvailable: Boolean(latestPairCode) }));

app.listen(PORT, "0.0.0.0", () => console.log(`${OWNER_NAME} web server listening on ${PORT}`));

function waitForPairCode() {
  return new Promise(resolve => {
    if (latestPairCode) return resolve(latestPairCode);
    const start = Date.now();
    const timer = setInterval(() => {
      if (latestPairCode || Date.now() - start > 25000) {
        clearInterval(timer);
        resolve(latestPairCode);
      }
    }, 500);
  });
}

async function startBot(number) {
  if (starting) return;
  starting = true;
  try {
    const authDir = path.join(process.cwd(), "auth_info");
    fs.mkdirSync(authDir, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const { version } = await fetchLatestBaileysVersion();
    sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      browser: ["KING DULA BOT", "Chrome", "1.0.0"]
    });
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", async update => {
      const { connection, lastDisconnect } = update;
      if (connection === "open") {
        connectionStatus = "connected";
        latestPairCode = "";
        console.log("WhatsApp connected.");
      } else if (connection === "close") {
        connectionStatus = "disconnected";
        console.error("WhatsApp disconnect:", lastDisconnect?.error);
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        if (statusCode !== DisconnectReason.loggedOut) {
          starting = false;
          setTimeout(() => startBot(number).catch(console.error), 3000);
        }
      }
    });
    if (!state.creds.registered) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      latestPairCode = await sock.requestPairingCode(number);
      console.log("Pairing code generated. Keep it private.");
    }
    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;
      for (const msg of messages) {
        try { await handleMessage(msg); }
        catch (e) { console.error("Message handling error:", e.message); }
      }
    });
  } finally {
    starting = false;
  }
}

async function handleMessage(msg) {
  if (!msg.message || msg.key.fromMe) return;
  const jid = msg.key.remoteJid;
  if (!jid || jid === "status@broadcast") return;
  const text = msg.message.conversation ||
    msg.message.extendedTextMessage?.text || "";
  const command = text.trim();

  if (command.toLowerCase() === ".menu") {
    const bannerPath = path.join(process.cwd(), "assets", "banner.jpg");
    const caption = `👑 OWNER : ${OWNER_NAME}\n🎂 AGE : ${OWNER_AGE}\n📞 OWNER NUMBER : ${OWNER_NUMBER}\n💙 POWERED BY ${OWNER_NAME}`;
    if (fs.existsSync(bannerPath)) {
      await sock.sendMessage(jid, { image: fs.readFileSync(bannerPath), caption }, { quoted: msg });
    } else {
      await sock.sendMessage(jid, { text: caption }, { quoted: msg });
    }
    return;
  }

  if (command.toLowerCase().startsWith(".mediafire")) {
    const url = command.slice(".mediafire".length).trim();
    if (!/^https?:\/\/(www\.)?mediafire\.com\//i.test(url)) {
      await sock.sendMessage(jid, { text: "කරුණාකර නිවැරදි MediaFire URL එකක් එවන්න.\nඋදා: .mediafire https://www.mediafire.com/file/..." }, { quoted: msg });
      return;
    }
    await sock.sendMessage(jid, { text: "🔎 MediaFire link එක පරීක්ෂා කරනවා..." }, { quoted: msg });
    const result = await downloadMediaFire(url);
    const maxBytes = Number(process.env.MAX_DOWNLOAD_MB || 200) * 1024 * 1024;
    if (result.size && result.size > maxBytes) {
      await sock.sendMessage(jid, { text: `📦 File size ${(result.size/1024/1024).toFixed(1)} MB. Server limit is ${process.env.MAX_DOWNLOAD_MB || 200} MB. Download link: ${result.url}` }, { quoted: msg });
      return;
    }
    await sock.sendMessage(jid, { document: { url: result.url }, fileName: result.fileName, mimetype: result.mimeType || "application/octet-stream", caption: `👑 ${OWNER_NAME}\n📄 ${result.fileName}` }, { quoted: msg });
  }
}
