import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  HdriPresetId,
  SNEAKER_PANELS,
  SneakerConfig,
  SneakerPanelId,
  StageEnvironmentId,
  TurntableSpeed,
} from '../types/sneaker';
import { SneakerMaterialManager } from './materialFactory';
import { createProceduralTextures } from './proceduralTextures';
import { buildSneakerModel } from './sneakerGeometry';

export interface StudioController {
  updateConfig: (config: SneakerConfig) => void;
  setCameraPreset: (presetId: CameraPresetId) => void;
  setExplodeAmount: (amount: number) => void;
  setTurntable: (active: boolean, speed: TurntableSpeed) => void;
  setEnvironmentMap: (enabled: boolean, preset?: HdriPresetId) => void;
  setStageEnvironment: (mode: StageEnvironmentId) => void;
  highlightPanel: (panelId: SneakerPanelId) => void;
  captureSnapshot: () => string;
  dispose: () => void;
}

export interface StudioCallbacks {
  onPanelPicked: (panelId: SneakerPanelId) => void;
  onCameraPresetCleared: () => void;
  onContextLost: (lost: boolean) => void;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const TURNTABLE_RAD_PER_SEC: Record<TurntableSpeed, number> = {
  slow: 0.22,
  standard: 0.48,
  fast: 0.88,
};

export function createSneakerStudio(
  container: HTMLElement,
  initialConfig: SneakerConfig,
  callbacks: StudioCallbacks,
): StudioController {
  const isSoftwareGl = detectSoftwareWebGL();

  const width = Math.max(1, container.clientWidth || window.innerWidth || 1);
  const height = Math.max(1, container.clientHeight || window.innerHeight || 1);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    callbacks.onContextLost(true);
    return {
      updateConfig: () => {},
      setCameraPreset: () => {},
      setExplodeAmount: () => {},
      setTurntable: () => {},
      setEnvironmentMap: () => {},
      setStageEnvironment: () => {},
      highlightPanel: () => {},
      captureSnapshot: () => '',
      dispose: () => {},
    };
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const loftBgColor = new THREE.Color(0x1b1d21);
  const solidBgColor = new THREE.Color(0x181a1e);
  const loftFog = new THREE.FogExp2(0x1b1d21, 0.044);
  scene.background = loftBgColor;
  scene.fog = loftFog;

  // High-Dynamic-Range Studio Environment Maps (Concrete Loft & Showroom Strip HDRI)
  const buildStudioHdriTarget = (
    pmrem: THREE.PMREMGenerator,
    preset: HdriPresetId,
  ): THREE.WebGLRenderTarget => {
    const hdriScene = new THREE.Scene();
    const disposables: Array<{ dispose: () => void }> = [];

    const addPanel = (
      w: number,
      h: number,
      pos: [number, number, number],
      look: [number, number, number],
      hex: number,
      intensity: number,
    ) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const col = new THREE.Color(hex).multiplyScalar(intensity);
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      mesh.lookAt(...look);
      hdriScene.add(mesh);
      disposables.push(geo, mat);
    };

    // Ambient studio enclosure dome
    const domeGeo = new THREE.SphereGeometry(20, 32, 20);
    const domeCol =
      preset === 'chrome'
        ? new THREE.Color(0x14171c).multiplyScalar(0.55)
        : new THREE.Color(0x282d36).multiplyScalar(0.85);
    const domeMat = new THREE.MeshBasicMaterial({ color: domeCol, side: THREE.BackSide });
    hdriScene.add(new THREE.Mesh(domeGeo, domeMat));
    disposables.push(domeGeo, domeMat);

    // Subtle concrete floor bounce panel
    addPanel(24, 24, [0, -6, 0], [0, 0, 0], 0x3b3d42, preset === 'chrome' ? 0.35 : 0.7);

    if (preset === 'chrome') {
      // High-contrast crisp light strips for dramatic specular reflections on leather & metal
      addPanel(10, 3.2, [0, 9.5, 1.5], [0, 0, 0], 0xfff9f0, 11.5);
      addPanel(1.4, 9.5, [8.5, 3.2, 5.5], [0, 0, 0], 0xfff2dc, 13.0);
      addPanel(1.4, 9.5, [-8.5, 3.8, -5.0], [0, 0, 0], 0xd2e4ff, 10.5);
      addPanel(1.2, 8.0, [-7.0, 2.5, 6.5], [0, 0, 0], 0xe8f0ff, 8.5);
      addPanel(6.0, 0.9, [5.5, 1.2, -7.5], [0, 0, 0], 0xf59e0b, 4.2);
    } else {
      // Balanced architectural concrete loft softboxes
      addPanel(11, 7, [1.0, 9.5, 1.5], [0, 0, 0], 0xfff8ee, 6.8);
      addPanel(6.5, 5.5, [8.0, 4.2, 6.0], [0, 0, 0], 0xffefd6, 6.2);
      addPanel(7.5, 5.5, [-8.5, 4.0, -4.5], [0, 0, 0], 0xcce0ff, 4.6);
      addPanel(6.0, 4.5, [-6.5, 2.5, 6.5], [0, 0, 0], 0xdde8f8, 3.4);
      addPanel(4.5, 1.8, [6.5, 1.5, -7.0], [0, 0, 0], 0xd97706, 2.6);
    }

    const target = pmrem.fromScene(hdriScene, preset === 'chrome' ? 0.015 : 0.035);
    disposables.forEach((d) => d.dispose());
    return target;
  };

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTargets: Record<HdriPresetId, THREE.WebGLRenderTarget> = {
    loft: buildStudioHdriTarget(pmremGenerator, 'loft'),
    chrome: buildStudioHdriTarget(pmremGenerator, 'chrome'),
  };
  pmremGenerator.dispose();

  let hdriEnabled = true;
  let hdriPreset: HdriPresetId = 'loft';
  scene.environment = envTargets.loft.texture;
  scene.environmentIntensity = 1.08;

  // Responsive camera FOV & vertical framing so portrait phones/tablets frame the full sneaker above the dock
  const getResponsiveViewMetrics = (w: number, h: number) => {
    const aspect = Math.max(0.4, w / Math.max(1, h));
    if (aspect < 1.05) {
      // Preserve a comfortable horizontal FOV (~50-54 deg) on portrait phones and tablets
      const minHorizRad = THREE.MathUtils.degToRad(aspect < 0.65 ? 50 : 54);
      const vFovRad = 2 * Math.atan(Math.tan(minHorizRad / 2) / aspect);
      const fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vFovRad), 36, 62);
      const targetYOffset = aspect < 0.7 ? -0.22 : -0.10;
      const distanceScale = aspect < 0.7 ? 1.18 : 1.08;
      return { fov, targetYOffset, distanceScale };
    }
    return { fov: 36, targetYOffset: 0, distanceScale: 1.0 };
  };

  let viewMetrics = getResponsiveViewMetrics(width, height);

  // Camera
  const camera = new THREE.PerspectiveCamera(viewMetrics.fov, width / height, 0.1, 60);
  const heroPreset = CAMERA_PRESETS[0];
  camera.position.set(
    heroPreset.position[0] * viewMetrics.distanceScale,
    heroPreset.position[1] * viewMetrics.distanceScale,
    heroPreset.position[2] * viewMetrics.distanceScale,
  );

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(
    heroPreset.target[0],
    heroPreset.target[1] + viewMetrics.targetYOffset,
    heroPreset.target[2],
  );
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.065;
  controls.minDistance = 1.75;
  controls.maxDistance = 7.4;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.enablePan = false;
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_ROTATE,
  };
  renderer.domElement.style.touchAction = 'none';
  controls.update();

  // Procedural Textures & Materials
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures = createProceduralTextures(maxAniso);
  const materialManager = new SneakerMaterialManager(textures, initialConfig);

  // Studio Lighting Rig (Warm Key + Cool Hemi Fill + Rim + Softboxes)
  const hemiLight = new THREE.HemisphereLight(0xc8d5e8, 0x26282e, 1.08);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.75);
  keyLight.position.set(4.2, 6.0, 4.4);
  keyLight.target.position.set(0, 0.15, 0);
  scene.add(keyLight.target);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 16;
  const d = 3.0;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.015;
  keyLight.shadow.radius = 3.2;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc8d9f0, 1.48);
  rimLight.position.set(-4.5, 3.6, -4.2);
  scene.add(rimLight);

  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    const overheadSoftbox = new THREE.RectAreaLight(0xfffaf2, 3.4, 4.5, 2.2);
    overheadSoftbox.position.set(0.4, 4.2, 0.8);
    overheadSoftbox.lookAt(0, 0.35, 0);
    scene.add(overheadSoftbox);

    const sideSoftbox = new THREE.RectAreaLight(0xd9e6f6, 2.2, 3.0, 2.2);
    sideSoftbox.position.set(-3.6, 1.8, 2.8);
    sideSoftbox.lookAt(0, 0.35, 0);
    scene.add(sideSoftbox);
  }

  // Brushed Architectural Concrete Loft Environment
  const studioGeometries: THREE.BufferGeometry[] = [];
  const studioMaterials: THREE.Material[] = [];

  const floorGeo = new THREE.CircleGeometry(28, 64);
  floorGeo.rotateX(-Math.PI / 2);
  studioGeometries.push(floorGeo);
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.concreteColor,
    bumpMap: textures.concreteBump,
    bumpScale: 0.015,
    roughness: 0.86,
    metalness: 0.06,
  });
  studioMaterials.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -0.22;
  floorMesh.receiveShadow = false;
  scene.add(floorMesh);

  // Architectural Concrete Loft Perimeter Ribs (background depth fading into fog)
  const ribGeo = new THREE.BoxGeometry(0.95, 7.2, 0.55);
  studioGeometries.push(ribGeo);
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x262930,
    bumpMap: textures.concreteBump,
    bumpScale: 0.02,
    roughness: 0.9,
    metalness: 0.04,
  });
  studioMaterials.push(ribMat);

  const ribCount = 12;
  const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, ribCount);
  const ribDummy = new THREE.Object3D();
  for (let i = 0; i < ribCount; i++) {
    const angle = (i / ribCount) * Math.PI * 2;
    const radius = 10.2;
    ribDummy.position.set(Math.cos(angle) * radius, 3.38, Math.sin(angle) * radius);
    ribDummy.rotation.set(0, -angle + Math.PI / 2, 0);
    ribDummy.updateMatrix();
    ribInst.setMatrixAt(i, ribDummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  ribInst.computeBoundingSphere();
  scene.add(ribInst);

  // Turntable Concrete Plinth + Sneaker Group
  const turntableGroup = new THREE.Group();
  turntableGroup.name = 'TurntableStage';
  scene.add(turntableGroup);

  // Plinth Cylinder (top surface sits cleanly at y = 0.0)
  const plinthGeo = new THREE.CylinderGeometry(1.92, 2.02, 0.22, 64);
  studioGeometries.push(plinthGeo);
  const plinthSideMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d34,
    bumpMap: textures.concreteBump,
    bumpScale: 0.015,
    roughness: 0.82,
    metalness: 0.08,
  });
  const plinthTopMat = new THREE.MeshStandardMaterial({
    map: textures.plinthColor,
    bumpMap: textures.concreteBump,
    bumpScale: 0.01,
    roughness: 0.72,
    metalness: 0.1,
  });
  studioMaterials.push(plinthSideMat, plinthTopMat);

  const plinthMesh = new THREE.Mesh(plinthGeo, [plinthSideMat, plinthTopMat, plinthSideMat]);
  plinthMesh.position.y = -0.11;
  plinthMesh.receiveShadow = false;
  plinthMesh.castShadow = true;
  turntableGroup.add(plinthMesh);

  // Anodized Steel Rim Bezel around plinth top
  const rimGeo = new THREE.TorusGeometry(1.92, 0.014, 12, 80);
  rimGeo.rotateX(Math.PI / 2);
  studioGeometries.push(rimGeo);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0x525761,
    roughness: 0.26,
    metalness: 0.88,
    anisotropy: 0.7,
  });
  studioMaterials.push(rimMat);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.position.y = -0.002;
  turntableGroup.add(rimMesh);

  // Subtle machined ochre index mark on plinth rim (shows rotation crisply)
  const notchGeo = new THREE.BoxGeometry(0.11, 0.018, 0.028);
  studioGeometries.push(notchGeo);
  const notchMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.35,
    metalness: 0.3,
  });
  studioMaterials.push(notchMat);
  const notchMesh = new THREE.Mesh(notchGeo, notchMat);
  notchMesh.position.set(1.86, 0.001, 0);
  turntableGroup.add(notchMesh);

  // Plinth ambient contact shadow + real-time ShadowMaterial catcher on studio floor
  const plinthShadowGeo = new THREE.PlaneGeometry(5.2, 5.2);
  plinthShadowGeo.rotateX(-Math.PI / 2);
  studioGeometries.push(plinthShadowGeo);
  const plinthShadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    alphaMap: textures.contactShadowAlpha,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  studioMaterials.push(plinthShadowMat);
  const plinthShadow = new THREE.Mesh(plinthShadowGeo, plinthShadowMat);
  plinthShadow.position.y = -0.219;
  plinthShadow.renderOrder = 1;
  scene.add(plinthShadow);

  const floorShadowCatcherGeo = new THREE.CircleGeometry(8.5, 64);
  floorShadowCatcherGeo.rotateX(-Math.PI / 2);
  studioGeometries.push(floorShadowCatcherGeo);
  const floorShadowCatcherMat = new THREE.ShadowMaterial({
    color: 0x04060a,
    opacity: 0.40,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  studioMaterials.push(floorShadowCatcherMat);
  const floorShadowCatcher = new THREE.Mesh(floorShadowCatcherGeo, floorShadowCatcherMat);
  floorShadowCatcher.position.y = -0.217;
  floorShadowCatcher.receiveShadow = true;
  floorShadowCatcher.castShadow = false;
  floorShadowCatcher.renderOrder = 2;
  scene.add(floorShadowCatcher);

  // Subtle ambient contact AO directly beneath sole + dedicated real-time ShadowMaterial catcher plane
  const shoeShadowGeo = new THREE.PlaneGeometry(2.95, 1.25);
  shoeShadowGeo.rotateX(-Math.PI / 2);
  studioGeometries.push(shoeShadowGeo);
  const shoeShadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    alphaMap: textures.contactShadowAlpha,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  studioMaterials.push(shoeShadowMat);
  const shoeShadow = new THREE.Mesh(shoeShadowGeo, shoeShadowMat);
  shoeShadow.position.set(0, 0.0008, 0);
  shoeShadow.renderOrder = 1;
  turntableGroup.add(shoeShadow);

  const shoeShadowCatcherGeo = new THREE.CircleGeometry(1.89, 72);
  shoeShadowCatcherGeo.rotateX(-Math.PI / 2);
  studioGeometries.push(shoeShadowCatcherGeo);
  const shoeShadowCatcherMat = new THREE.ShadowMaterial({
    color: 0x05070c,
    opacity: 0.54,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  studioMaterials.push(shoeShadowCatcherMat);
  const shoeShadowCatcher = new THREE.Mesh(shoeShadowCatcherGeo, shoeShadowCatcherMat);
  shoeShadowCatcher.name = 'SneakerShadowCatcher';
  shoeShadowCatcher.position.set(0, 0.0018, 0);
  shoeShadowCatcher.receiveShadow = true;
  shoeShadowCatcher.castShadow = false;
  shoeShadowCatcher.renderOrder = 2;
  scene.add(shoeShadowCatcher);

  // Build Composite 12-Panel Sneaker Model
  let sneaker = buildSneakerModel(materialManager, textures, initialConfig.silhouette);
  sneaker.root.position.y = 0.006;
  turntableGroup.add(sneaker.root);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Interactive Animation State
  let disposed = false;
  let rafId = 0;
  let syncTimerId = 0;
  let renderBusy = false;
  let renderDirty = false;
  let lastTime = performance.now();

  let cameraAnimating = false;
  let isDraggingOrbit = false;
  let targetExplode = 0;
  let currentExplode = 0;
  let turntableActive = false;
  let turntableSpeed: TurntableSpeed = 'standard';

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      syncTimerId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        syncTimerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        syncTimerId = window.setTimeout(cb, 80);
      }
    };
    syncTimerId = window.setTimeout(poll, 5);
  }

  function stepScene(now: number): boolean {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    let needsMoreFrames = false;

    // 1. Damped Camera Preset Transition
    if (cameraAnimating) {
      const alpha = 1 - Math.exp(-7.5 * dt);
      camera.position.lerp(_camGoalPos, alpha);
      controls.target.lerp(_camGoalTarget, alpha);
      if (
        camera.position.distanceTo(_camGoalPos) < 0.006 &&
        controls.target.distanceTo(_camGoalTarget) < 0.006
      ) {
        camera.position.copy(_camGoalPos);
        controls.target.copy(_camGoalTarget);
        cameraAnimating = false;
      } else {
        needsMoreFrames = true;
      }
    }

    // 2. Damped Exploded Layer Separation
    if (Math.abs(currentExplode - targetExplode) > 0.001) {
      currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 9.0, dt);
      if (Math.abs(currentExplode - targetExplode) <= 0.001) {
        currentExplode = targetExplode;
      } else {
        needsMoreFrames = true;
      }
      applyExplodeOffsets(currentExplode);
    }

    // 3. Live Turntable Showcase Mode (pauses momentarily while user drags orbit)
    if (turntableActive && !isDraggingOrbit) {
      turntableGroup.rotation.y += dt * TURNTABLE_RAD_PER_SEC[turntableSpeed];
      needsMoreFrames = true;
    }

    // 4. Panel Selection Highlight Decay
    if (materialManager.stepHighlights(dt)) {
      needsMoreFrames = true;
    }

    // 5. OrbitControls Damping Update
    const dampingMoved = controls.update();
    if (dampingMoved && !isSoftwareGl) {
      needsMoreFrames = true;
    }

    return needsMoreFrames;
  }

  function requestRender() {
    if (disposed) return;
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    rafId = requestAnimationFrame((now) => {
      if (disposed) return;
      renderDirty = false;
      const keepGoing = stepScene(now);
      renderer.render(scene, camera);

      const done = () => {
        renderBusy = false;
        if (disposed) return;
        if (renderDirty || keepGoing) {
          requestRender();
        }
      };

      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    });
  }

  // Controls Interaction Listeners
  const onControlsStart = () => {
    isDraggingOrbit = true;
    if (cameraAnimating) {
      cameraAnimating = false;
      callbacks.onCameraPresetCleared();
    }
  };
  const onControlsEnd = () => {
    isDraggingOrbit = false;
    if (turntableActive) {
      lastTime = performance.now();
      requestRender();
    }
  };
  const onControlsChange = () => {
    requestRender();
  };
  controls.addEventListener('start', onControlsStart);
  controls.addEventListener('end', onControlsEnd);
  controls.addEventListener('change', onControlsChange);

  // Pointer Raycast Picking (click threshold < 5px to avoid picking after orbit drags)
  let pointerDownX = 0;
  let pointerDownY = 0;

  const onPointerDown = (e: PointerEvent) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  };

  const onPointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dist > 5) return;

    const rect = renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    _raycaster.setFromCamera(_pointerNdc, camera);
    const hits = _raycaster.intersectObjects(sneaker.root.children, true);
    for (const hit of hits) {
      const panelId = hit.object.userData.panelId as SneakerPanelId | undefined;
      if (panelId) {
        materialManager.triggerHighlight(panelId);
        callbacks.onPanelPicked(panelId);
        requestRender();
        break;
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    // Lightweight cursor hint over pickable shoe panels
    if (e.buttons !== 0) return;
    const rect = renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, camera);
    const hits = _raycaster.intersectObjects(sneaker.root.children, true);
    renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointermove', onPointerMove);

  // Context Loss Guard
  const onContextLost = (e: Event) => {
    e.preventDefault();
    callbacks.onContextLost(true);
  };
  const onContextRestored = () => {
    callbacks.onContextLost(false);
    requestRender();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  // Resize Listener & Container ResizeObserver
  const onResize = () => {
    if (disposed) return;
    const w = Math.max(1, container.clientWidth || window.innerWidth || 1);
    const h = Math.max(1, container.clientHeight || window.innerHeight || 1);
    viewMetrics = getResponsiveViewMetrics(w, h);
    camera.fov = viewMetrics.fov;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    requestRender();
  };
  window.addEventListener('resize', onResize);
  const resizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => onResize()) : null;
  resizeObserver?.observe(container);

  // Initial Draw
  lastTime = performance.now();
  requestRender();

  let stageMode: StageEnvironmentId = 'loft';

  function applyExplodeOffsets(amount: number) {
    for (const meta of SNEAKER_PANELS) {
      const grp = sneaker.panelGroups[meta.id];
      const base = sneaker.basePositions[meta.id];
      const [ox, oy, oz] = meta.explodeOffset;
      grp.position.set(
        base.x + ox * amount,
        base.y + oy * amount,
        base.z + oz * amount,
      );
    }
    sneaker.root.position.y = 0.006 + amount * 0.52;
    const baseAo = stageMode === 'solid' ? 0.18 : 0.28;
    shoeShadowMat.opacity = Math.max(0.04, baseAo * (1 - amount * 0.82));
    shoeShadowCatcherMat.opacity =
      stageMode === 'solid' ? 0.62 - amount * 0.14 : 0.54 - amount * 0.12;
  }

  return {
    updateConfig: (config: SneakerConfig) => {
      materialManager.applyConfig(config);
      if (config.silhouette !== sneaker.silhouette) {
        turntableGroup.remove(sneaker.root);
        sneaker.dispose();
        sneaker = buildSneakerModel(materialManager, textures, config.silhouette);
        sneaker.root.position.y = 0.006;
        turntableGroup.add(sneaker.root);
        if (currentExplode > 0.001) {
          applyExplodeOffsets(currentExplode);
        }
      }
      requestRender();
    },
    setCameraPreset: (presetId: CameraPresetId) => {
      const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const w = Math.max(1, container.clientWidth || window.innerWidth || 1);
      const h = Math.max(1, container.clientHeight || window.innerHeight || 1);
      viewMetrics = getResponsiveViewMetrics(w, h);
      _camGoalPos.set(
        preset.position[0] * viewMetrics.distanceScale,
        preset.position[1] * viewMetrics.distanceScale,
        preset.position[2] * viewMetrics.distanceScale,
      );
      _camGoalTarget.set(
        preset.target[0],
        preset.target[1] + viewMetrics.targetYOffset,
        preset.target[2],
      );
      cameraAnimating = true;
      lastTime = performance.now();
      requestRender();
    },
    setExplodeAmount: (amount: number) => {
      targetExplode = THREE.MathUtils.clamp(amount, 0, 1);
      lastTime = performance.now();
      requestRender();
    },
    setTurntable: (active: boolean, speed: TurntableSpeed) => {
      turntableActive = active;
      turntableSpeed = speed;
      lastTime = performance.now();
      requestRender();
    },
    setEnvironmentMap: (enabled: boolean, preset?: HdriPresetId) => {
      hdriEnabled = enabled;
      if (preset) {
        hdriPreset = preset;
      }
      scene.environment = hdriEnabled ? envTargets[hdriPreset].texture : null;
      scene.environmentIntensity = hdriEnabled
        ? hdriPreset === 'chrome'
          ? 1.25
          : 1.08
        : 0;
      requestRender();
    },
    setStageEnvironment: (mode: StageEnvironmentId) => {
      stageMode = mode;
      const isLoft = mode === 'loft';
      floorMesh.visible = isLoft;
      ribInst.visible = isLoft;
      plinthMesh.visible = isLoft;
      rimMesh.visible = isLoft;
      notchMesh.visible = isLoft;
      plinthShadow.visible = isLoft;
      floorShadowCatcher.visible = isLoft;
      scene.background = isLoft ? loftBgColor : solidBgColor;
      scene.fog = isLoft ? loftFog : null;
      const baseAo = isLoft ? 0.28 : 0.18;
      shoeShadowMat.opacity = Math.max(0.04, baseAo * (1 - currentExplode * 0.82));
      shoeShadowCatcherMat.opacity = isLoft
        ? 0.54 - currentExplode * 0.12
        : 0.62 - currentExplode * 0.14;
      requestRender();
    },
    highlightPanel: (panelId: SneakerPanelId) => {
      materialManager.triggerHighlight(panelId);
      lastTime = performance.now();
      requestRender();
    },
    captureSnapshot: () => {
      if (disposed || renderer.getContext().isContextLost()) {
        return '';
      }
      // Render synchronously right before export so drawing buffer is crisp
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(syncTimerId);

      window.removeEventListener('resize', onResize);
      resizeObserver?.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('end', onControlsEnd);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();

      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      sneaker.dispose();
      materialManager.dispose();
      textures.dispose();
      studioGeometries.forEach((g) => g.dispose());
      studioMaterials.forEach((m) => m.dispose());
      envTargets.loft.dispose();
      envTargets.chrome.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
