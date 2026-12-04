const axios = require("axios");

async function downloadMediaFire(pageUrl) {
  // MediaFire pages expose a direct download URL in the page HTML for many public files.
  // This intentionally does not bypass login, password, region, or other access controls.
  const response = await axios.get(pageUrl, {
    timeout: 20000,
    maxRedirects: 5,
    headers: { "User-Agent": "Mozilla/5.0 (compatible; KING-DULA-BOT/1.0)" }
  });
  const html = String(response.data || "");
  const match = html.match(/href=["'](https?:\/\/download\d+\.mediafire\.com\/[^"']+)["']/i)
    || html.match(/(https?:\/\/download\d+\.mediafire\.com\/[^"'\\\s]+)/i);
  if (!match) {
    throw new Error("No public direct download URL found. The file may require a password, login, or additional permission.");
  }
  const directUrl = match[1] || match[0];
  const nameMatch = html.match(/(?:og:title|title)["'][^>]*content=["']([^"']+)/i)
    || html.match(/<title>([^<]+)/i);
  const fileName = (nameMatch?.[1] || "mediafire-file").replace(/ \| MediaFire.*$/i, "").trim().slice(0, 180);
  let size = 0, mimeType = "application/octet-stream";
  try {
    const head = await axios.head(directUrl, { timeout: 15000, maxRedirects: 5 });
    size = Number(head.headers["content-length"] || 0);
    mimeType = head.headers["content-type"] || mimeType;
  } catch {}
  return { url: directUrl, fileName, size, mimeType };
}

module.exports = { downloadMediaFire };
