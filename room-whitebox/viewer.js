import * as THREE from "./vendor/three.module.js";
import { buildRoom } from "./model.js";
import { frameRoom } from "./camera-fit.js";

const stage = document.querySelector("#stage");
const canvas = document.querySelector("#room");
const notice = document.querySelector("#notice");
const buttons = [...document.querySelectorAll("[data-view]")];

const views = {
  front: {
    azimuth: -4, elevation: 17, targetY: 2.70,
    description: "白模正面，显示器在左后，手机、线圈本和相机在桌前",
  },
  left: {
    azimuth: -33, elevation: 19, targetY: 2.55,
    description: "白模左侧，展示 CRT 后壳、书桌厚度和桌上物件的前后关系",
  },
  right: {
    azimuth: 32, elevation: 19, targetY: 2.53,
    description: "白模右侧，展示相机镜头、光盘盒和线圈本的侧面",
  },
  top: {
    azimuth: 5, elevation: 65, targetY: 1.98,
    description: "白模俯视，展示键盘、手机、线圈本、相机与光盘盒的间距",
  },
};

function startViewer() {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const bounds = buildRoom(scene);
  const camera = new THREE.PerspectiveCamera(33, 1, 0.15, 90);

  scene.add(new THREE.HemisphereLight(0xfff9f2, 0x767681, 2.15));
  const key = new THREE.DirectionalLight(0xfff8ef, 1.8);
  key.position.set(-4.6, 9, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.camera.far = 28;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 2.5;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xe2e7f6, 0.8);
  fill.position.set(6, 5, 3);
  scene.add(fill);

  let active = "front";

  function render() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;

    frameRoom(camera, bounds, views[active]);
    renderer.render(scene, camera);
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      active = button.dataset.view;
      for (const candidate of buttons) {
        candidate.setAttribute("aria-pressed", String(candidate === button));
      }
      canvas.setAttribute("aria-label", views[active].description);
      render();
    });
  }
  new ResizeObserver(render).observe(stage);
  render();
}

try {
  startViewer();
} catch (error) {
  console.error(error);
  notice.textContent = "三维白模加载失败。请用已启用 WebGL 的浏览器打开预览。";
  notice.hidden = false;
  buttons.forEach((button) => { button.disabled = true; });
}
