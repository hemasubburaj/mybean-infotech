const crypto = require("crypto");
const { ADMIN_USER, ADMIN_PASS, GITHUB_TOKEN, GITHUB_BRANCH = "main" } = process.env;
const GITHUB_REPO = process.env.GITHUB_REPO || "hemasubburaj/mybean-infotech";
const json = (c, b) => ({ statusCode: c, headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const gh = (path, opt = {}) => fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${path}` + (opt.method ? "" : `?ref=${GITHUB_BRANCH}`), {
  ...opt, headers: { Authorization: "Bearer " + GITHUB_TOKEN, Accept: "application/vnd.github+json", "Content-Type": "application/json", "User-Agent": "mybean-admin" }
}).then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.message || r.status); return d; });

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "POST only" });
  let b; try { b = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Bad request" }); }
  const miss = ["ADMIN_USER","ADMIN_PASS","GITHUB_TOKEN"].filter(k => !process.env[k]); if (miss.length) return json(500, { error: "Missing Netlify environment variable(s): " + miss.join(", "), seenNames: Object.keys(process.env).filter(k => /GIT|REPO|ADMIN/i.test(k)).map(k => JSON.stringify(k)) });
  if (!eq(b.user || "", ADMIN_USER) || !eq(b.pass || "", ADMIN_PASS)) { await new Promise(r => setTimeout(r, 1200)); return json(401, { error: "Wrong username or password" }); }
  try {
    if (b.action === "load") { const d = await gh("content.js"); return json(200, { sha: d.sha, content: Buffer.from(d.content, "base64").toString("utf8") }); }
    if (b.action === "save") {
      if (typeof b.content !== "string" || !b.content.startsWith("window.MB = {") || b.content.length > 300000) return json(400, { error: "Invalid content" });
      const d = await gh("content.js", { method: "PUT", body: JSON.stringify({ message: "content: update via admin panel", content: Buffer.from(b.content, "utf8").toString("base64"), sha: b.sha, branch: GITHUB_BRANCH }) });
      return json(200, { sha: d.content.sha });
    }
    if (b.action === "upload") {
      const name = String(b.name || "").toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-80);
      if (!/\.(png|jpe?g|webp|gif|svg)$/.test(name) || typeof b.data !== "string" || b.data.length > 5500000) return json(400, { error: "Invalid image (png, jpg, webp, gif or svg under 4 MB)" });
      const path = `images/${Date.now()}-${name}`;
      await gh(path, { method: "PUT", body: JSON.stringify({ message: "admin: upload " + path, content: b.data, branch: GITHUB_BRANCH }) });
      return json(200, { path });
    }
    return json(400, { error: "Unknown action" });
  } catch (e) { return json(502, { error: e.message }); }
};
