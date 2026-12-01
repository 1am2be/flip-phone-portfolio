// 合照墙的云端持久备份。SDK 不可用或云端失败时静默降级，
// 主链路仍由 /api/pixel-me/* 的服务端 SQLite 提供。
import { publicConfig } from "./cloud-config.js";

const SDK_URL = "https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@dev/lib/index.global.js";
const TABLE = "pixel_wall_entries";

let sdkPromise = null;
let client = null;

function loadSdk() {
  if (window.WorkBuddyCloud) return Promise.resolve(window.WorkBuddyCloud);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      let settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(value);
      };
      const timer = setTimeout(() => finish(new Error("cloud sdk timeout")), 4000);
      script.src = SDK_URL;
      script.async = true;
      script.onload = () => {
        if (window.WorkBuddyCloud) finish(null, window.WorkBuddyCloud);
        else finish(new Error("cloud sdk unavailable"));
      };
      script.onerror = () => finish(new Error("cloud sdk load failed"));
      document.head.append(script);
    }).catch((error) => {
      sdkPromise = null;
      throw error;
    });
  }
  return sdkPromise;
}

async function getClient() {
  if (client) return client;
  const sdk = await loadSdk();
  client = sdk.createWorkBuddyCloud({
    endpoint: publicConfig.endpoint,
    oauthRelayBaseUrl: publicConfig.oauthRelayBaseUrl,
    publishableKey: publicConfig.publishableKey,
  });
  return client;
}

// 返回合照条目；云端的 image 是透明 PNG 的 base64，直接作为 data URL 展示。
export async function cloudList(after = 0, limit = 72) {
  const cloud = await getClient();
  const { data, error } = await cloud.database
    .from(TABLE)
    .select("position, id, nickname, image")
    .gt("position", after)
    .order("position", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data || []).map((row) => ({
    position: Number(row.position),
    id: row.id,
    nickname: row.nickname,
    src: "data:image/png;base64," + row.image,
  }));
}

// 只在服务端 /api/pixel-me/wall 校验通过后调用；失败不影响主流程。
export async function cloudAdd({ id, nickname, image }) {
  const cloud = await getClient();
  const { error } = await cloud.database
    .from(TABLE)
    .insert({ id, nickname, image })
    .select("position, id");
  if (error) throw error;
}
