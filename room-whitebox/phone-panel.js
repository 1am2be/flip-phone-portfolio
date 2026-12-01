export function mountPhone() {
  const dialog = document.querySelector("#phonePanel");
  const error = document.querySelector("#phoneError");
  const closeButton = document.querySelector("#phoneErrorClose");
  let opener = null;
  let frame = null;
  let ready = false;
  let loadingTimeout = 0;

  function send(action) {
    frame?.contentWindow?.postMessage(
      { channel: "00s-room-phone", action },
      location.origin,
    );
  }

  /* iframe 只创建一次并长期保留，关闭弹窗时不销毁。
     第一次打开之后 CSS / JS / 大图都在内存里，翻盖动画不必重新解码，
     也彻底消除「第一次打不开、第二次才行」的缓存竞态。 */
  function ensureFrame() {
    if (frame) return frame;
    frame = document.createElement("iframe");
    frame.title = "翻盖手机和作品目录";
    frame.src = "./phone/index.html?room=1";
    frame.style.visibility = "hidden";
    dialog.append(frame);
    /* 加载页阶段已把手机页与大图放进缓存，通常几百毫秒内 ready；
       这里只留宽松兜底，不再用 10 秒超时把访客挡在门外。 */
    loadingTimeout = window.setTimeout(() => {
      if (!ready && dialog.open) error.hidden = false;
    }, 20000);
    return frame;
  }

  function show(trigger) {
    if (dialog.open) return;
    opener = trigger;
    error.hidden = true;
    dialog.showModal();
    ensureFrame();
    if (ready) {
      frame.style.visibility = "";
      send("open");
    }
  }

  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.source !== frame?.contentWindow) return;
    if (event.data?.channel !== "00s-room-phone") return;
    if (event.data.action === "ready") {
      window.clearTimeout(loadingTimeout);
      if (!ready) {
        ready = true;
        frame.style.visibility = "";
        error.hidden = true;
        /* 即使访客在兜底提示里提前关掉了弹窗，也记下 ready，
           下次点手机就能直接翻开。 */
        if (dialog.open) send("open");
      }
    } else if (event.data.action === "closed" && dialog.open) {
      dialog.close();
    }
  });

  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    /* 直接按 ESC 关掉会让 iframe 停在「已翻开」状态，下次打开状态不一致；
       统一走手机上的「盖上手机」按钮，由 iframe 发 closed 回来。 */
    event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    window.clearTimeout(loadingTimeout);
    error.hidden = true;
    if (frame) frame.style.visibility = "hidden";
    opener?.focus({ preventScroll: true });
    opener = null;
  });

  return {
    show,
    get open() { return dialog.open; },
  };
}
