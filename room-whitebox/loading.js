/* 00s Room 加载阶段
   把房间纹理、翻盖手机弹窗的大图与页面提前取回并解码，进度到 100% 才交给
   room.js 启动 Three.js 场景。这样移动端第一次点手机时资源已在缓存里，
   也不会在翻盖动画开始的那一帧集中解码 1~2 MB 的 PNG。 */
const boot = document.querySelector("#boot");
const percentEl = document.querySelector("#bootPercent");
const countEl = document.querySelector("#bootCount");
const fillEl = document.querySelector("#bootFill");
const stageEl = document.querySelector("#bootStage");

const delay = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

/* 清单与 CSS / HTML 中实际请求的 URL 保持一致（含 ?v=3 缓存版本号），
   否则浏览器会当成另一份资源，预加载就白做了。 */
/* 翻盖手机的两张首屏大图放最前面：慢速网络下浏览器并发有限，
   优先保证「第一次点手机」所需资源先落地，房间贴图随后补齐。 */
const IMAGES = [
  "./phone/assets/phone-closed.png",
  "./phone/assets/phone-open.png?v=3",
  "./phone/assets/dialog.png",
  "./phone/assets/directory.png",
  "./assets/room-front.jpg",
  "./assets/wall.webp",
  "./assets/wood.webp",
  "./assets/crt.webp",
  "./assets/phone-lid.webp",
  "./assets/ccd.webp",
  "./assets/resume-cover.webp",
  "./assets/incoming-call.webp",
  "./assets/resume.png",
  "./assets/pixel-me-sample.png",
];

const DOCUMENTS = ["./phone/index.html?room=1"];

/* 内联握手脚本会先把进度缓慢推到 18%，这里读取它作为起点，进度只增不减 */
let current = Number.parseInt(percentEl?.textContent || "0", 10) || 0;

export function setBootProgress(value, stage) {
  current = Math.max(current, Math.max(0, Math.min(100, Math.round(value))));
  if (percentEl) percentEl.textContent = `${current}%`;
  if (countEl) countEl.textContent = `${current}%`;
  if (fillEl) fillEl.style.width = `${current}%`;
  if (stage && stageEl) stageEl.textContent = stage;
  boot?.setAttribute("aria-label", `正在加载 00s Room，${current}%`);
}

function loadImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      /* decode() 把大图解码提前到加载阶段，避免点击翻盖时主线程被阻塞。
         个别 Chrome 上 decode() 不会 resolve，加超时兜底保证加载页一定会走完。 */
      if (typeof image.decode !== "function") return resolve();
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      image.decode().then(done, done);
      setTimeout(done, 1200);
    };
    image.onerror = resolve;
    image.src = src;
  });
}

function loadDocument(src) {
  return fetch(src, { credentials: "same-origin" }).then(
    (response) => response.arrayBuffer(),
    () => null,
  );
}

/* 用一个离屏 iframe 完整跑一遍手机页，让它的 CSS / JS / 字体 / 图片进入缓存。
   必须与正式弹窗使用完全相同的 URL，否则文档缓存无法复用、首次点击仍要重下 HTML；
   父页面会按 event.source 忽略它发来的 ready 消息。 */
function warmPhoneFrame() {
  return new Promise((resolve) => {
    const warm = document.createElement("iframe");
    warm.setAttribute("aria-hidden", "true");
    warm.tabIndex = -1;
    warm.title = "资源预热";
    warm.src = "./phone/index.html?room=1";
    Object.assign(warm.style, {
      position: "fixed", left: "-9999px", top: "0",
      width: "1px", height: "1px", opacity: "0",
      border: "0", pointerEvents: "none",
    });
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      /* 保留这个 iframe：浏览器可直接复用已解码的资源，不必重新栅格化 */
      resolve();
    };
    const timer = window.setTimeout(finish, 15000);
    warm.addEventListener("load", finish, { once: true });
    warm.addEventListener("error", finish, { once: true });
    document.body.append(warm);
  });
}

export async function preload() {
  window.__bootHandshake?.();
  /* 预热 iframe 立刻启动，与图片预加载并行，不排到队列末尾 */
  const warmJob = warmPhoneFrame();
  const tasks = [
    ...IMAGES.map((src) => () => loadImage(src)),
    ...DOCUMENTS.map((src) => () => loadDocument(src)),
    () => warmJob,
  ];
  /* 最后 8% 留给 Three.js 场景初始化与首帧渲染 */
  const total = tasks.length + 1;
  let done = 0;
  setBootProgress(current, "正在接通来电…");

  const advance = () => {
    done += 1;
    const ratio = Math.min(0.92, done / total * 0.92);
    setBootProgress(ratio * 100, ratio < 0.5 ? "正在装载房间贴图…" : "正在准备翻盖手机…");
  };
  const jobs = tasks.map((task) =>
    Promise.resolve().then(task).catch(() => {}).finally(advance));

  /* 保底：任何资源卡住都不让访客永远停在加载页 */
  await Promise.race([Promise.all(jobs), delay(22000)]);
  setBootProgress(94, "正在布置 00s Room…");
}

export async function finishBoot() {
  setBootProgress(100, "来电已接通 ✦");
  await delay(360);
  boot?.classList.add("is-leaving");
  await delay(620);
  boot?.remove();
}
