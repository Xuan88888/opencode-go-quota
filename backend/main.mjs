import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const USAGE_URL = "https://opencode.ai/inference/go/v1/usage";
let cached = null;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function readKey() {
  if (process.env.OPENCODE_GO_API_KEY) return process.env.OPENCODE_GO_API_KEY;

  const home = os.homedir();
  const stateDirs = [
    process.env.CODEXPP_STATE_DIR,
    path.join(home, ".codex-session-delete"),
    path.join(process.env.LOCALAPPDATA || "", "Codex++"),
    path.join(process.env.APPDATA || "", "Codex++"),
  ].filter(Boolean);
  for (const dir of stateDirs) {
    const key = readJson(path.join(dir, "settings.json"))?.relayApiKey;
    if (key) return key;
  }

  try {
    const match = fs.readFileSync(path.join(home, ".codex", "config.toml"), "utf8")
      .match(/experimental_bearer_token\s*=\s*["']([^"']+)["']/);
    if (match) return match[1];
  } catch {}

  const authFiles = [
    path.join(home, ".local", "share", "opencode", "auth.json"),
    path.join(process.env.LOCALAPPDATA || "", "share", "opencode", "auth.json"),
  ];
  for (const file of authFiles) {
    const auth = readJson(file);
    const key = auth?.["opencode-go"]?.key || auth?.opencode?.key;
    if (key) return key;
  }
  return "";
}

export default (ctx) => ({
  async usage({ force = false } = {}) {
    const now = Date.now();
    if (!force && cached && now - cached.at < 60_000) return cached.data;

    const key = ctx?.config?.apiKey || readKey();
    if (!key) return { error: "未找到 OpenCode Go 密钥" };

    try {
      const res = await fetch(USAGE_URL, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 401) return { error: "密钥无效（401）" };
      if (res.status === 403) return { error: "无 Go 订阅权限（403）" };
      if (!res.ok) return { error: `额度接口返回 ${res.status}` };

      const json = await res.json();
      const u = json?.usage || {};
      const data = {
        rolling: u.rolling ?? null,
        weekly: u.weekly ?? null,
        monthly: u.monthly ?? null,
        fetchedAt: now,
      };
      cached = { at: now, data };
      return data;
    } catch (e) {
      return { error: "额度接口请求失败", detail: String(e?.message || e) };
    }
  },
});
