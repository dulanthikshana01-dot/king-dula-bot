
require("dotenv").config();
const express = require("express");
const pino = require("pino");
const fs = require("fs");
const path = require("path");
const QRCode = require("qrcode");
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
let latestQrImage = "";
let connectionStatus = "disconnected";
let starting = false;

app.get("/", (_req, res) => {
  res.type("html").send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${OWNER_NAME}</title><style>body{margin:0;background:#100d18;color:#fff;font:16px Arial;display:grid;place-items:center;min-height:100vh}.card{max-width:440px;margin:20px;padding:28px;border:1px solid #69469b;border-radius:20px;background:#21182e;text-align:center}h1,h2{color:#d8b5ff}button{box-sizing:border-box;width:100%;padding:14px;margin-top:12px;border-radius:10px;border:0;background:#8c55d9;color:white;font-weight:bold}small{color:#c8bbd9}</style></head><body><main class="card"><h1>👑 ${OWNER_NAME}</h1><p>WhatsApp Connect</p><form method="post" action="/connect"><button>Start WhatsApp & Show QR</button></form><p><small>Status: ${connectionStatus}</small></p><p><small>Use your own WhatsApp account. Never share your QR code.</small></p></main></body></html>`);
});

app.post("/connect", async (_req, res) => {
  try {
    await startBot();
    res.type("html").send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect ${OWNER_NAME}</title><style>body{margin:0;background:#100d18;color:#fff;font:16px Arial;display:grid;place-items:center;min-height:100vh}.card{max-width:440px;margin:20px;padding:28px;border:1px solid #69469b;border-radius:20px;background:#21182e;text-align:center}h2{color:#d8b5ff}img{width:100%;max-width:300px;background:#fff;padding:10px;border-radius:12px;box-sizing:border-box}small{color:#c8bbd9}</style></head><body><main class="card"><h2>👑 ${OWNER_NAME}</h2><p id="message">Waiting for WhatsApp QR code...</p><img id="qr" alt="WhatsApp QR code" hidden><p id="status">Status: connecting</p><small>Use another device to open WhatsApp → Linked Devices → Link a Device, then scan this QR code. Never share this QR code.</small><p><a style="color:#d8b5ff" href="/">Back</a></p></main><script>async function refresh(){try{const r=await fetch('/qr');const d=await r.json();const img=document.getElementById('qr');document.getElementById('status').textContent='Status: '+d.status;if(d.qr){img.src=d.qr;img.hidden=false;document.getElementById('message').textContent='Scan this QR code with WhatsApp';}else if(d.status==='connected'){img.hidden=true;document.getElementById('message').textContent='WhatsApp connected successfully!';}else{img.hidden=true;document.getElementById('message').textContent='Waiting for QR code...';}}catch(e){document.getElementById('message').textContent='Could not load QR. Refresh this page.';}}refresh();setInterval(refresh,1500);</script></body></html>`);
  } catch (e) {
    console.error("Could not start WhatsApp:", e);
    res.status(500).send("Could not start WhatsApp. Check server logs.");
  }
});

app.get("/qr", (_req, res) => {
  res.json({ qr: latestQrImage, status: connectionStatus });
});

app.get("/status", (_req, res) => res.json({
  name: OWNER_NAME,
  status: connectionStatus,
  qrAvailable: Boolean(latestQrImage)
}));

app.listen(PORT, "0.0.0.0", () => console.log(`${OWNER_NAME} web server listening on ${PORT}`));

async function startBot() {
  if (starting) return;
  starting = true;
  latestQrImage = "";
  connectionStatus = "connecting";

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
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          latestQrImage = await QRCode.toDataURL(qr, {
            errorCorrectionLevel: "M",
            margin: 2,
            width: 320
          });
          connectionStatus = "waiting_for_scan";
          console.log("WhatsApp QR code generated. Keep it private.");
        } catch (e) {
          console.error("QR generation error:", e);
        }
      }

      if (connection === "open") {
        connectionStatus = "connected";
        latestQrImage = "";
        console.log("WhatsApp connected.");
      } else if (connection === "close") {
        connectionStatus = "disconnected";
        latestQrImage = "";
        console.error("WhatsApp disconnect:", lastDisconnect?.error);

        const statusCode = lastDisconnect?.error?.output?.statusCode;
        if (statusCode === DisconnectReason.loggedOut) {
          console.log("WhatsApp session logged out. A fresh QR login is required.");
        } else {
          starting = false;
          setTimeout(() => startBot().catch(console.error), 3000);
        }
      }
    });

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
