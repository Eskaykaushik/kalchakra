/**
 * KALCHAKRA — The Wheel of Time
 *
 * A three-lane endless village runner. You are the Time Runner, sprinting
 * down a North Indian street as the afternoon turns to monsoon and dusk.
 * Collect chakras to charge a Time Slip that slows the wheel — briefly.
 *
 * Skeleton scope: lanes, jump, slide, obstacles, chakras, time slip,
 * escalating speed, era palettes, death + restart, best distance.
 */

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { Village } from "./village";

// — tuning ————————————————————————————————————————————————

const LANES = [-2.3, 0, 2.3];
const START_SPEED = 13;
const MAX_SPEED = 30;
const SPEED_GAIN = 0.012;
const SPAWN_Z = -75;
const DESPAWN_Z = 10;
const JUMP_VELOCITY = 8.6;
const GRAVITY = 24;
const SLIDE_TIME = 0.72;
const CHAKRA_GOAL = 8;
const SLIP_TIME = 2.8;
const ERA_LENGTH = 400;

type State = "menu" | "running" | "dead";

/** How the runner has to react to clear an obstacle. */
type CollisionKind = "jump" | "slide" | "dodge";

/** The themed prop that represents a collision kind on the track. */
type ObstacleVariant =
  | "sleeping-cow"
  | "haystack"
  | "handcart"
  | "laundry"
  | "bunting"
  | "buffalo"
  | "tractor"
  | "vendor"
  | "motorcycle";

// — dom ————————————————————————————————————————————————————

const stage = document.querySelector<HTMLDivElement>("#stage")!;
const distanceEl = document.querySelector<HTMLSpanElement>("#distance")!;
const chakraCountEl = document.querySelector<HTMLSpanElement>("#chakraCount")!;
const bestEl = document.querySelector<HTMLSpanElement>("#best")!;
const eraEl = document.querySelector<HTMLDivElement>("#era")!;
const meterFillEl = document.querySelector<HTMLDivElement>("#meterFill")!;
const slipHintEl = document.querySelector<HTMLSpanElement>("#slipHint")!;
const slipBtn = document.querySelector<HTMLButtonElement>("#slipBtn")!;
const slipFab = document.querySelector<HTMLButtonElement>("#slipFab")!;
const overlayEl = document.querySelector<HTMLDivElement>("#overlay")!;
const gameoverEl = document.querySelector<HTMLDivElement>("#gameover")!;
const startBtn = document.querySelector<HTMLButtonElement>("#startBtn")!;
const retryBtn = document.querySelector<HTMLButtonElement>("#retryBtn")!;
const finalDistanceEl = document.querySelector<HTMLElement>("#finalDistance")!;
const finalChakrasEl = document.querySelector<HTMLElement>("#finalChakras")!;
const finalBestEl = document.querySelector<HTMLElement>("#finalBest")!;

// — renderer ——————————————————————————————————————————————

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const BASE_FOV = 58;
const BASE_CAMERA_Z = 6.9;
const BASE_CAMERA_Y = 3.65;
let baseFov = BASE_FOV;
let cameraZ = BASE_CAMERA_Z;

const camera = new THREE.PerspectiveCamera(
  BASE_FOV,
  window.innerWidth / Math.max(1, window.innerHeight),
  0.1,
  400,
);

/** Widens FOV and pulls camera slightly back on portrait screens so all 3 lanes stay visible. */
function updateViewportLayout() {
  const width = window.innerWidth;
  const height = Math.max(1, window.innerHeight);
  const aspect = width / height;

  if (aspect < 1) {
    const t = Math.min(1, Math.max(0, (1 - aspect) / 0.58));
    baseFov = BASE_FOV + t * 24;
    cameraZ = BASE_CAMERA_Z + t * 2.1;
  } else {
    baseFov = BASE_FOV;
    cameraZ = BASE_CAMERA_Z;
  }

  camera.fov = baseFov;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
}

updateViewportLayout();
camera.position.set(0, BASE_CAMERA_Y, cameraZ);
camera.lookAt(0, 1.35, -13);

// The street, sky, lighting and weather are all owned by the village.
const village = new Village(scene, renderer, camera);

function makeGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255, 240, 200, 1)");
  grad.addColorStop(0.35, "rgba(255, 170, 70, 0.85)");
  grad.addColorStop(1, "rgba(255, 120, 20, 0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoftRadialTexture(
  innerColor: string,
  outerColor: string,
  size = 64,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const mid = size / 2;
  const grad = g.createRadialGradient(mid, mid, 1, mid, mid, mid - 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.55, outerColor);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const glowTex = makeGlowTexture();
const softShadowTex = makeSoftRadialTexture(
  "rgba(10, 6, 4, 0.75)",
  "rgba(10, 6, 4, 0.28)",
);
const dustTex = makeSoftRadialTexture(
  "rgba(222, 192, 148, 0.55)",
  "rgba(195, 162, 118, 0.16)",
);

const goldMat = new THREE.MeshStandardMaterial({
  color: 0xd9a441,
  metalness: 0.85,
  roughness: 0.32,
  emissive: 0x3a2200,
  emissiveIntensity: 0.6,
});

const chakraMat = new THREE.MeshStandardMaterial({
  color: 0xffc94d,
  metalness: 0.9,
  roughness: 0.25,
  emissive: 0xff9d1a,
  emissiveIntensity: 0.85,
});

const chakraGlowMat = new THREE.SpriteMaterial({
  map: glowTex,
  color: 0xffd27a,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

// — shared prop geometry ——————————————————————————————————

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitSphere = new THREE.SphereGeometry(1, 14, 10);
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 14);
const unitCone = new THREE.ConeGeometry(1, 1, 12);

function addBox(
  parent: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(unitBox, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addSphere(
  parent: THREE.Object3D,
  mat: THREE.Material,
  rx: number,
  ry: number,
  rz: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(unitSphere, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(rx, ry, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCylinder(
  parent: THREE.Object3D,
  mat: THREE.Material,
  radius: number,
  height: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(unitCylinder, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(radius, height, radius);
  mesh.rotation.set(rx, 0, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCone(
  parent: THREE.Object3D,
  mat: THREE.Material,
  radius: number,
  height: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(unitCone, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(radius, height, radius);
  mesh.rotation.set(rx, 0, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Collapse a prop's direct child meshes into one mesh per material. Props are
 * rigid, so this cuts hundreds of draws without changing their silhouette.
 * Nested groups (animated arm pivots, the cricket bat) are left alone.
 */
function mergeDirectMeshes(group: THREE.Group): void {
  const batches = new Map<
    THREE.Material,
    { geometries: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }
  >();

  for (const child of group.children) {
    if (!(child as THREE.Mesh).isMesh) continue;
    const mesh = child as THREE.Mesh;
    if (Array.isArray(mesh.material)) continue;
    mesh.updateMatrix();
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrix);
    const batch = batches.get(mesh.material);
    if (batch) {
      batch.geometries.push(geometry);
      batch.meshes.push(mesh);
    } else {
      batches.set(mesh.material, { geometries: [geometry], meshes: [mesh] });
    }
  }

  for (const [material, batch] of batches) {
    const merged = mergeGeometries(batch.geometries, false);
    for (const geometry of batch.geometries) geometry.dispose();
    if (!merged) continue;
    for (const mesh of batch.meshes) group.remove(mesh);
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.userData.ownedGeometry = true;
    group.add(mesh);
  }
}

/** Release the per-spawn merged geometry while leaving shared materials alone. */
function disposeProp(group: THREE.Group): void {
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.userData.ownedGeometry) {
      mesh.geometry.dispose();
    }
  });
}

// — runners ————————————————————————————————————————————————

type RunnerArchetype = "arjun" | "drona" | "bheema";

interface RunnerStyle {
  id: RunnerArchetype;
  name: string;
  role: string;
  swatch: string;
  skin: number;
  tunic: number;
  pants: number;
  sash: number;
  hair: number;
  scale: number;
  shoulderScale: number;
  chestScale: number;
  limbScale: number;
  bareChest?: boolean;
}

const RUNNERS: RunnerStyle[] = [
  {
    id: "arjun",
    name: "ARJUN",
    role: "archer warrior",
    swatch: "#2a9d8f",
    skin: 0xb3744b,
    tunic: 0x155d6e,
    pants: 0xe8d9b8,
    sash: 0xf2a93b,
    hair: 0x181014,
    scale: 1.0,
    shoulderScale: 1.06,
    chestScale: 0.98,
    limbScale: 0.98,
  },
  {
    id: "drona",
    name: "DRONA",
    role: "sadhu sage",
    swatch: "#e8842c",
    skin: 0xb87c56,
    tunic: 0xd96b27,
    pants: 0xc8581c,
    sash: 0xf2a849,
    hair: 0x3b2c26,
    scale: 0.98,
    shoulderScale: 0.92,
    chestScale: 0.9,
    limbScale: 0.9,
  },
  {
    id: "bheema",
    name: "BHEEMA",
    role: "mighty hulk",
    swatch: "#52a34e",
    skin: 0x4d8f48,
    tunic: 0x4d8f48,
    pants: 0x5c2c6e,
    sash: 0xf2b93c,
    hair: 0x161214,
    scale: 1.13,
    shoulderScale: 1.38,
    chestScale: 1.28,
    limbScale: 1.32,
    bareChest: true,
  },
];

interface RunnerMaterialSet {
  skinMat: THREE.MeshStandardMaterial;
  tunicMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  sashMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  sandalMat: THREE.MeshStandardMaterial;
}

const runnerMatCache = new Map<RunnerArchetype, RunnerMaterialSet>();

/** Wrap a 2D canvas into a color/data CanvasTexture pair for runner PBR materials. */
function canvasToMaps(canvas: HTMLCanvasElement): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(canvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, bumpMap };
}

function makeClothMaps(
  baseHex: number,
  trimHex?: number,
  dustHem = false,
) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const base = new THREE.Color(baseHex);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, size, size);

  // Subtle vertical garment folds.
  for (let x = 0; x < size; x += 16) {
    const grad = g.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, "rgba(0,0,0,0.14)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.06)");
    grad.addColorStop(1, "rgba(0,0,0,0.14)");
    g.fillStyle = grad;
    g.fillRect(x, 0, 16, size);
  }

  // Khadi weave crosshatch.
  g.fillStyle = "rgba(255,255,255,0.045)";
  for (let y = 0; y < size; y += 3) g.fillRect(0, y, size, 1);
  g.fillStyle = "rgba(0,0,0,0.055)";
  for (let x = 0; x < size; x += 3) g.fillRect(x, 0, 1, size);

  if (trimHex !== undefined) {
    const trim = new THREE.Color(trimHex);
    g.fillStyle = `#${trim.getHexString()}`;
    g.fillRect(0, size - 14, size, 5);
    g.fillStyle = "rgba(255,240,180,0.6)";
    g.fillRect(0, size - 16, size, 1.5);
  }

  if (dustHem) {
    const dust = g.createLinearGradient(0, size - 28, 0, size);
    dust.addColorStop(0, "rgba(130, 96, 62, 0)");
    dust.addColorStop(1, "rgba(130, 96, 62, 0.35)");
    g.fillStyle = dust;
    g.fillRect(0, size - 28, size, 28);
  }

  return canvasToMaps(canvas);
}

function makeSkinMaps(baseHex: number) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const base = new THREE.Color(baseHex);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, size, size);

  // Subtle organic tonal variation so skin doesn't read like flat plastic.
  for (let i = 0; i < 90; i++) {
    const x = (i * 47) % size;
    const y = (i * 83) % size;
    const r = 6 + (i % 10);
    g.fillStyle =
      i % 2 === 0 ? "rgba(255,215,175,0.05)" : "rgba(45,20,10,0.06)";
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  return canvasToMaps(canvas);
}

function makeStrandMaps(baseHex: number) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const base = new THREE.Color(baseHex);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 2) {
    g.fillStyle =
      x % 4 === 0 ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.16)";
    g.fillRect(x, 0, 1, size);
  }
  return canvasToMaps(canvas);
}

function getRunnerMaterials(style: RunnerStyle): RunnerMaterialSet {
  const cached = runnerMatCache.get(style.id);
  if (cached) return cached;

  const skinMaps = makeSkinMaps(style.skin);
  const tunicMaps = style.bareChest
    ? skinMaps
    : makeClothMaps(style.tunic, style.sash, false);
  const pantsMaps = makeClothMaps(style.pants, style.sash, true);
  const sashMaps = makeClothMaps(style.sash, 0xffe49e, false);
  const hairMaps = makeStrandMaps(style.hair);
  const sandalMaps = makeStrandMaps(0x472d1c);

  const set: RunnerMaterialSet = {
    skinMat: new THREE.MeshStandardMaterial({
      map: skinMaps.map,
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.008,
      roughness: 0.72,
    }),
    tunicMat: new THREE.MeshStandardMaterial({
      map: tunicMaps.map,
      bumpMap: tunicMaps.bumpMap,
      bumpScale: style.bareChest ? 0.008 : 0.018,
      roughness: style.bareChest ? 0.72 : 0.84,
    }),
    pantsMat: new THREE.MeshStandardMaterial({
      map: pantsMaps.map,
      bumpMap: pantsMaps.bumpMap,
      bumpScale: 0.018,
      roughness: 0.88,
    }),
    sashMat: new THREE.MeshStandardMaterial({
      map: sashMaps.map,
      bumpMap: sashMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.65,
      emissive: new THREE.Color(style.sash).multiplyScalar(0.14),
      emissiveIntensity: 0.5,
      side: THREE.DoubleSide,
    }),
    hairMat: new THREE.MeshStandardMaterial({
      map: hairMaps.map,
      bumpMap: hairMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.9,
    }),
    sandalMat: new THREE.MeshStandardMaterial({
      map: sandalMaps.map,
      bumpMap: sandalMaps.bumpMap,
      bumpScale: 0.015,
      roughness: 0.86,
    }),
  };

  runnerMatCache.set(style.id, set);
  return set;
}

/** Build a smooth anatomical LatheGeometry from [radius, y] profile pairs. */
function makeLathe(
  profile: Array<[number, number]>,
  segments = 14,
): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
}

type ModelClipKey = "run" | "jump" | "slide" | "idle";

interface ModelActor {
  pivot: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<ModelClipKey, THREE.AnimationAction>>;
  activeKey: ModelClipKey | null;
  emblem: THREE.Mesh;
}

interface PlayerRig {
  group: THREE.Group;
  rig: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  scarfRibbon?: { mesh: THREE.Mesh; base: Float32Array };
  emblem: THREE.Mesh;
  shadow: THREE.Mesh;
  model?: ModelActor;
}

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

const modelAssetCache = new Map<RunnerArchetype, Promise<GLTF | null>>();

function loadRunnerAsset(id: RunnerArchetype): Promise<GLTF | null> {
  const existing = modelAssetCache.get(id);
  if (existing) return existing;

  const url = `${import.meta.env.BASE_URL}models/${id}.glb`;
  const promise = gltfLoader
    .loadAsync(url)
    .then((gltf) => gltf)
    .catch(() => null);
  modelAssetCache.set(id, promise);
  return promise;
}

function findClip(
  clips: THREE.AnimationClip[],
  patterns: RegExp[],
): THREE.AnimationClip | undefined {
  for (const pat of patterns) {
    const match = clips.find((clip) => pat.test(clip.name.toLowerCase()));
    if (match) return match;
  }
  return undefined;
}

/** Swap the procedural fallback rig for a rigged .glb character once loaded. */
function attachGltfActor(
  targetRig: PlayerRig,
  style: RunnerStyle,
  gltf: GLTF,
): void {
  if (rig !== targetRig || targetRig.model) return;

  const clone = SkeletonUtils.clone(gltf.scene);
  clone.rotation.y = Math.PI; // Standard glTF/Mixamo +Z forward -> Kalchakra -Z forward.
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const targetHeight = 2.04 * style.scale;
  const scale = size.y > 0.05 ? targetHeight / size.y : style.scale;
  clone.scale.multiplyScalar(scale);
  clone.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(clone);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  clone.position.x -= scaledCenter.x;
  clone.position.z -= scaledCenter.z;
  clone.position.y -= scaledBox.min.y;

  clone.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const pivot = new THREE.Group();
  pivot.add(clone);

  const emblem = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.024, 6, 16),
    goldMat,
  );
  emblem.position.set(0, 1.32 * style.scale, 0.22 * style.scale);
  pivot.add(emblem);

  const mixer = new THREE.AnimationMixer(clone);
  const clips = gltf.animations;
  const actions: Partial<Record<ModelClipKey, THREE.AnimationAction>> = {};

  const runClip =
    findClip(clips, [/run|sprint/, /jog/, /walk/]) ?? clips[0];
  const jumpClip = findClip(clips, [/jump|leap|air/]);
  const slideClip = findClip(clips, [/slide|roll/, /duck|crouch/]);
  const idleClip = findClip(clips, [/idle|stand|breath/]);

  if (runClip) actions.run = mixer.clipAction(runClip);
  if (idleClip) actions.idle = mixer.clipAction(idleClip);
  if (jumpClip) {
    const act = mixer.clipAction(jumpClip);
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    actions.jump = act;
  }
  if (slideClip) {
    const act = mixer.clipAction(slideClip);
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    actions.slide = act;
  }

  targetRig.rig.visible = false;
  targetRig.group.add(pivot);
  targetRig.model = {
    pivot,
    mixer,
    actions,
    activeKey: null,
    emblem,
  };
}

/** Build the curved bow and feathered quiver for Arjun. */
function attachArjunGear(
  rig: THREE.Group,
  leftForearm: THREE.Group,
  sashMat: THREE.Material,
  hairMat: THREE.Material,
) {
  const woodBowMaps = makeStrandMaps(0x6b3e1f);
  const woodBowMat = new THREE.MeshStandardMaterial({
    map: woodBowMaps.map,
    bumpMap: woodBowMaps.bumpMap,
    bumpScale: 0.015,
    roughness: 0.65,
  });
  const leatherMaps = makeSkinMaps(0x4a2c17);
  const leatherMat = new THREE.MeshStandardMaterial({
    map: leatherMaps.map,
    bumpMap: leatherMaps.bumpMap,
    bumpScale: 0.018,
    roughness: 0.85,
  });
  const stringMat = new THREE.MeshStandardMaterial({
    color: 0xf5ecd9,
    roughness: 0.4,
    emissive: 0x222018,
  });
  const fletchMat = new THREE.MeshStandardMaterial({
    color: 0xe64d2e,
    roughness: 0.65,
  });

  // Diagonal quiver strapped across the back (+z faces the chase camera).
  const quiver = new THREE.Group();
  quiver.position.set(0.06, 1.38, 0.22);
  quiver.rotation.set(0.14, 0, -0.45);
  addCylinder(quiver, leatherMat, 0.068, 0.56, 0, 0, 0);
  addCylinder(quiver, goldMat, 0.074, 0.045, 0, 0.26, 0);
  addCylinder(quiver, goldMat, 0.072, 0.04, 0, -0.24, 0);

  for (const offset of [-0.025, 0, 0.025]) {
    addCylinder(quiver, goldMat, 0.011, 0.24, offset, 0.37, offset * 0.4);
    addCone(quiver, fletchMat, 0.026, 0.08, offset, 0.47, offset * 0.4, Math.PI);
  }
  rig.add(quiver);

  // Warrior headband & tied hair bun at the back.
  addCylinder(rig, goldMat, 0.218, 0.05, 0, 1.94, 0);
  addSphere(rig, hairMat, 0.085, 0.085, 0.1, 0, 1.88, 0.21);
  addBox(rig, sashMat, 0.07, 0.16, 0.03, 0.04, 1.83, 0.22, 0.18, 0, -0.2);

  // Curved bow held in the left forearm/hand.
  const bow = new THREE.Group();
  bow.position.set(-0.04, -0.24, -0.04);
  bow.rotation.set(0.25, Math.PI * 0.5, 0.12);

  const stave = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.024, 6, 18, Math.PI * 1.15),
    woodBowMat,
  );
  stave.rotation.z = -Math.PI * 0.075;
  stave.castShadow = true;
  bow.add(stave);

  addSphere(bow, goldMat, 0.032, 0.032, 0.032, 0.41, -0.09, 0);
  addSphere(bow, goldMat, 0.032, 0.032, 0.032, -0.41, -0.09, 0);
  addCylinder(bow, stringMat, 0.007, 0.82, 0, -0.09, 0, 0, Math.PI / 2);
  // Nocked arrow resting across the bow.
  addCylinder(bow, goldMat, 0.01, 0.62, 0, 0.08, 0.02, Math.PI / 2, 0);
  addCone(bow, goldMat, 0.024, 0.07, 0, 0.08, -0.3, -Math.PI / 2, 0);
  leftForearm.add(bow);
}

/** Build the sadhu jata bun, flowing beard, rudraksha mala, and brass kamandal for Drona. */
function attachDronaGear(
  rig: THREE.Group,
  rightForearm: THREE.Group,
  hairMat: THREE.Material,
  sashMat: THREE.Material,
) {
  const beardMaps = makeStrandMaps(0xe6dfd3);
  const beardMat = new THREE.MeshStandardMaterial({
    map: beardMaps.map,
    bumpMap: beardMaps.bumpMap,
    bumpScale: 0.022,
    roughness: 0.88,
  });
  const rudrakshaMat = new THREE.MeshStandardMaterial({
    color: 0x4e2918,
    roughness: 0.85,
  });
  const kamandalMat = new THREE.MeshStandardMaterial({
    color: 0xcf8434,
    metalness: 0.72,
    roughness: 0.34,
  });
  const tilakMat = new THREE.MeshStandardMaterial({
    color: 0xf6efe2,
    roughness: 0.6,
  });

  // Jata (topknot bun) + silver hair strands + white tilak on brow.
  addSphere(rig, hairMat, 0.115, 0.12, 0.115, 0, 2.13, 0.03);
  addCylinder(rig, sashMat, 0.075, 0.035, 0, 2.05, 0.03);
  addBox(rig, tilakMat, 0.12, 0.022, 0.02, 0, 1.93, -0.2);

  // Flowing sage moustache and beard.
  addBox(rig, beardMat, 0.16, 0.035, 0.04, 0, 1.81, -0.2);
  addCone(rig, beardMat, 0.11, 0.28, 0, 1.69, -0.18, Math.PI + 0.12, 0);

  // Rudraksha bead necklace (mala) around collar.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addSphere(
      rig,
      rudrakshaMat,
      0.03,
      0.03,
      0.03,
      Math.sin(a) * 0.17,
      1.63 + Math.cos(a) * 0.02,
      Math.cos(a) * 0.17,
    );
  }

  // Brass kamandal carried by its arched handle in Drona's right hand.
  const kamandal = new THREE.Group();
  kamandal.position.set(0.02, -0.31, -0.02);
  addSphere(kamandal, kamandalMat, 0.11, 0.09, 0.11, 0, -0.15, 0);
  addCylinder(kamandal, kamandalMat, 0.045, 0.06, 0, -0.06, 0);
  addCylinder(kamandal, kamandalMat, 0.062, 0.02, 0, -0.03, 0);
  addCylinder(kamandal, kamandalMat, 0.018, 0.08, 0, -0.11, -0.11, -0.7, 0);
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.085, 0.013, 6, 14, Math.PI),
    kamandalMat,
  );
  handle.position.y = -0.03;
  handle.castShadow = true;
  kamandal.add(handle);
  rightForearm.add(kamandal);
}

/** Build Hulk-style muscular traps, brow, armlets, and torn dhoti accents for Bheema. */
function attachBheemaDetails(
  rig: THREE.Group,
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  pantsMat: THREE.Material,
  sashMat: THREE.Material,
  leftArm: THREE.Group,
  rightArm: THREE.Group,
) {
  // Sculpted Hulk traps, deltoids, and chest bulk visible from behind and sides.
  addSphere(rig, skinMat, 0.18, 0.13, 0.16, -0.22, 1.56, 0.02);
  addSphere(rig, skinMat, 0.18, 0.13, 0.16, 0.22, 1.56, 0.02);
  addSphere(rig, skinMat, 0.22, 0.14, 0.16, 0, 1.62, 0.04);
  addSphere(rig, skinMat, 0.17, 0.14, 0.14, -0.15, 1.44, -0.14);
  addSphere(rig, skinMat, 0.17, 0.14, 0.14, 0.15, 1.44, -0.14);

  // Heavy brow + fierce wild hair + curled moustache.
  addBox(rig, hairMat, 0.24, 0.042, 0.06, 0, 1.94, -0.19);
  addBox(rig, hairMat, 0.11, 0.03, 0.035, -0.065, 1.81, -0.2, 0, 0, 0.24);
  addBox(rig, hairMat, 0.11, 0.03, 0.035, 0.065, 1.81, -0.2, 0, 0, -0.24);
  addSphere(rig, hairMat, 0.24, 0.15, 0.24, 0, 1.98, 0.02);

  // Torn warrior dhoti hem + golden waist buckle.
  addCylinder(rig, pantsMat, 0.34, 0.24, 0, 0.85, 0);
  addBox(rig, sashMat, 0.16, 0.16, 0.06, 0, 0.98, 0.2);

  // Gold bajuband armlets on Bheema's thick upper arms.
  for (const arm of [leftArm, rightArm]) {
    addCylinder(arm, goldMat, 0.105, 0.055, 0, -0.14, 0);
  }
}

function makePlayer(style: RunnerStyle): PlayerRig {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(style.scale);
  group.add(rig);

  // Soft gradient ground contact shadow that shrinks and fades as the runner leaps.
  const shadowMat = new THREE.MeshBasicMaterial({
    map: softShadowTex,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15 * style.scale, 1.15 * style.scale),
    shadowMat,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  const { skinMat, tunicMat, pantsMat, sashMat, hairMat, sandalMat } =
    getRunnerMaterials(style);

  // Sculpted anatomical torso (flared hem -> waist -> broad chest -> collar).
  const torsoProfile: Array<[number, number]> = style.bareChest
    ? [
        [0.21, 0.9],
        [0.2, 1.08],
        [0.25, 1.28],
        [0.29, 1.48],
        [0.18, 1.6],
      ]
    : [
        [0.3, 0.78],
        [0.27, 0.92],
        [0.22, 1.1],
        [0.26, 1.4],
        [0.24, 1.54],
        [0.14, 1.62],
      ];
  const torso = new THREE.Mesh(makeLathe(torsoProfile, 16), tunicMat);
  torso.scale.set(style.chestScale, 1, style.bareChest ? 0.92 : 0.84);
  torso.castShadow = true;
  rig.add(torso);

  // Anatomical neck + kurta collar connecting torso cleanly to the head.
  addCylinder(rig, skinMat, 0.088, 0.22, 0, 1.67, 0);
  if (!style.bareChest) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.026, 6, 16),
      sashMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.62;
    rig.add(collar);
    addBox(rig, sashMat, 0.13, 0.62, 0.045, -0.13, 1.34, -0.18, 0, 0, -0.34);
  }

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(
      0.24 * style.chestScale,
      0.26 * style.chestScale,
      0.11,
      14,
    ),
    sashMat,
  );
  belt.scale.z = 0.85;
  belt.position.y = 0.98;
  rig.add(belt);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.205, 18, 14), skinMat);
  head.position.y = 1.88;
  head.scale.set(0.95, 1.04, 1.0);
  head.castShadow = true;
  rig.add(head);

  addSphere(rig, skinMat, 0.046, 0.045, 0.036, 0.19, 1.88, 0);
  addSphere(rig, skinMat, 0.046, 0.045, 0.036, -0.19, 1.88, 0);
  addSphere(rig, skinMat, 0.038, 0.052, 0.056, 0, 1.85, -0.195);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.214,
      16,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.56,
    ),
    hairMat,
  );
  hairCap.position.y = 1.9;
  hairCap.scale.set(0.96, 1.02, 1.01);
  rig.add(hairCap);

  const thighGeo = makeLathe(
    [
      [0.066 * style.limbScale, -0.36],
      [0.082 * style.limbScale, -0.18],
      [0.098 * style.limbScale, 0],
    ],
    12,
  );
  const shinGeo = makeLathe(
    [
      [0.046 * style.limbScale, -0.36],
      [0.068 * style.limbScale, -0.22],
      [0.075 * style.limbScale, -0.12],
      [0.064 * style.limbScale, 0],
    ],
    12,
  );
  const kneeCapGeo = new THREE.SphereGeometry(0.066 * style.limbScale, 10, 8);
  const footGeo = new THREE.CapsuleGeometry(
    0.052 * style.limbScale,
    0.15 * style.limbScale,
    4,
    8,
  );

  function makeLeg(side: number) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13 * style.chestScale, 0.84, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;

    const knee = new THREE.Group();
    knee.position.set(0, -0.36, 0);

    const shinMat = style.bareChest ? skinMat : pantsMat;
    const kneeCap = new THREE.Mesh(kneeCapGeo, shinMat);
    const shin = new THREE.Mesh(shinGeo, shinMat);
    shin.castShadow = true;

    const footMat = style.bareChest ? skinMat : sandalMat;
    const shoe = new THREE.Mesh(footGeo, footMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.15, 1, 0.72);
    shoe.position.set(0, -0.38, -0.05);
    shoe.castShadow = true;

    knee.add(kneeCap, shin, shoe);

    if (!style.bareChest) {
      // Sandal ankle/instep strap for realism.
      const strap = new THREE.Mesh(
        new THREE.TorusGeometry(0.055 * style.limbScale, 0.012, 6, 12),
        sashMat,
      );
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, -0.355, -0.04);
      knee.add(strap);
    }

    hip.add(thigh, knee);
    rig.add(hip);
    return { hip, knee };
  }

  const leftLegParts = makeLeg(-1);
  const rightLegParts = makeLeg(1);

  const upperArmGeo = makeLathe(
    [
      [0.054 * style.limbScale, -0.29],
      [0.068 * style.limbScale, -0.14],
      [0.082 * style.limbScale, 0],
    ],
    12,
  );
  const forearmGeo = makeLathe(
    [
      [0.042 * style.limbScale, -0.27],
      [0.058 * style.limbScale, -0.11],
      [0.062 * style.limbScale, -0.05],
      [0.054 * style.limbScale, 0],
    ],
    12,
  );
  const shoulderCapGeo = new THREE.SphereGeometry(
    0.082 * style.limbScale,
    10,
    8,
  );
  const elbowCapGeo = new THREE.SphereGeometry(
    0.055 * style.limbScale,
    10,
    8,
  );

  function makeArm(side: number) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31 * style.shoulderScale, 1.5, 0);

    const shoulderCap = new THREE.Mesh(shoulderCapGeo, tunicMat);
    const upperArm = new THREE.Mesh(upperArmGeo, tunicMat);
    upperArm.castShadow = true;

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.29, 0);

    const forearmMat = style.id === "arjun" ? tunicMat : skinMat;
    const elbowCap = new THREE.Mesh(elbowCapGeo, forearmMat);
    const forearm = new THREE.Mesh(forearmGeo, forearmMat);
    forearm.castShadow = true;

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.066 * style.limbScale, 10, 8),
      skinMat,
    );
    hand.scale.set(0.88, 1.15, 0.95);
    hand.position.y = -0.29;

    if (style.id === "arjun") {
      // Gold archery bracer on forearm.
      addCylinder(elbow, goldMat, 0.062, 0.14, 0, -0.17, 0);
    }

    elbow.add(elbowCap, forearm, hand);
    shoulder.add(shoulderCap, upperArm, elbow);
    rig.add(shoulder);
    return { shoulder, elbow };
  }

  const leftArmParts = makeArm(-1);
  const rightArmParts = makeArm(1);

  if (style.id === "arjun") {
    attachArjunGear(rig, leftArmParts.elbow, sashMat, hairMat);
  } else if (style.id === "drona") {
    attachDronaGear(rig, rightArmParts.elbow, hairMat, sashMat);
  } else {
    attachBheemaDetails(
      rig,
      skinMat,
      hairMat,
      pantsMat,
      sashMat,
      leftArmParts.shoulder,
      rightArmParts.shoulder,
    );
  }

  // Smooth vertex-animated cloth ribbon trailing behind Arjun & Drona.
  let scarfRibbon: PlayerRig["scarfRibbon"];
  if (style.id !== "bheema") {
    const ribbonGeo = new THREE.PlaneGeometry(0.32, 0.78, 4, 10);
    ribbonGeo.translate(0, -0.39, 0);
    const mesh = new THREE.Mesh(ribbonGeo, sashMat);
    mesh.position.set(-0.1, 1.57, 0.17);
    mesh.rotation.x = 1.08;
    mesh.castShadow = true;
    rig.add(mesh);
    const pos = ribbonGeo.attributes.position;
    scarfRibbon = { mesh, base: new Float32Array(pos.array) };
  }

  const emblem = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.024, 6, 16),
    goldMat,
  );
  emblem.position.set(0, 1.33, 0.21);
  rig.add(emblem);

  const built: PlayerRig = {
    group,
    rig,
    leftLeg: leftLegParts.hip,
    rightLeg: rightLegParts.hip,
    leftKnee: leftLegParts.knee,
    rightKnee: rightLegParts.knee,
    leftArm: leftArmParts.shoulder,
    rightArm: rightArmParts.shoulder,
    leftElbow: leftArmParts.elbow,
    rightElbow: rightArmParts.elbow,
    scarfRibbon,
    emblem,
    shadow,
  };

  void loadRunnerAsset(style.id).then((gltf) => {
    if (gltf) attachGltfActor(built, style, gltf);
  });

  return built;
}

let runnerIndex = Math.max(
  0,
  RUNNERS.findIndex(
    (runner) => runner.id === localStorage.getItem("kalchakra.runner"),
  ),
);
let rig = makePlayer(RUNNERS[runnerIndex]);
scene.add(rig.group);

// Dev shortcut: `?era=2` starts the run in that era (1–3) at its 400 m mark.
const startEra = (() => {
  const raw = Number(new URLSearchParams(location.search).get("era"));
  if (!Number.isFinite(raw) || raw < 1) return 0;
  return Math.min(village.eras.length - 1, Math.floor(raw) - 1);
})();
const startDistance = startEra * ERA_LENGTH;
village.setEra(startEra, true);
eraEl.textContent = village.eras[startEra].name;

// — state ————————————————————————————————————————————————

interface Obstacle {
  mesh: THREE.Group;
  lane: number;
  kind: CollisionKind;
  variant: ObstacleVariant;
  resolved: boolean;
}

interface Chakra {
  mesh: THREE.Mesh;
  lane: number;
  collected: boolean;
}

const obstacles: Obstacle[] = [];
const chakras: Chakra[] = [];

const player = {
  lane: 1,
  x: 0,
  vx: 0,
  y: 0,
  vy: 0,
  onGround: true,
  sliding: 0,
  landSquash: 0,
  run: 0,
};

let state: State = "menu";
let distance = startDistance;
let collected = 0;
let meter = 0;
let timeSlip = 0;
let nextSpawnAt = 10;
let eraIndex = startEra;
let shake = 0;
let elapsed = 0;
let best = Number(localStorage.getItem("kalchakra.best") || 0);

bestEl.textContent = `${best} m`;
rig.group.position.y = 0;

// — spawning ——————————————————————————————————————————————

// — obstacle materials ————————————————————————————————————

const cowHideMat = new THREE.MeshStandardMaterial({
  color: 0xf1e6cd,
  roughness: 0.92,
});
const cowSpotMat = new THREE.MeshStandardMaterial({
  color: 0x6b4830,
  roughness: 0.94,
});
const cowHornMat = new THREE.MeshStandardMaterial({
  color: 0xe0d0a2,
  roughness: 0.55,
});
const cowPinkMat = new THREE.MeshStandardMaterial({
  color: 0xcf8a7e,
  roughness: 0.8,
});
const woodMat = new THREE.MeshStandardMaterial({
  color: 0x9a6535,
  roughness: 0.82,
});
const woodDarkMat = new THREE.MeshStandardMaterial({
  color: 0x5a3a20,
  roughness: 0.9,
});
const terraMat = new THREE.MeshStandardMaterial({
  color: 0xbd6138,
  roughness: 0.86,
});
const brassMat = new THREE.MeshStandardMaterial({
  color: 0xd3a148,
  metalness: 0.75,
  roughness: 0.34,
});
const sackMat = new THREE.MeshStandardMaterial({
  color: 0xc7ab74,
  roughness: 0.95,
});
const autoGreenMat = new THREE.MeshStandardMaterial({
  color: 0x2f8f5b,
  roughness: 0.6,
});
const autoYellowMat = new THREE.MeshStandardMaterial({
  color: 0xf2c230,
  roughness: 0.6,
});
const tyreMat = new THREE.MeshStandardMaterial({
  color: 0x17151a,
  roughness: 0.95,
});
const steelMat = new THREE.MeshStandardMaterial({
  color: 0x9aa2ad,
  metalness: 0.7,
  roughness: 0.35,
});
const headlightMat = new THREE.MeshStandardMaterial({
  color: 0xfff3c4,
  emissive: 0xffd76a,
  emissiveIntensity: 1.2,
  roughness: 0.3,
});
const sareeMat = new THREE.MeshStandardMaterial({
  color: 0xc23a7a,
  roughness: 0.88,
});
const saffronClothMat = new THREE.MeshStandardMaterial({
  color: 0xf07d2a,
  roughness: 0.86,
});
const tealClothMat = new THREE.MeshStandardMaterial({
  color: 0x29a3a3,
  roughness: 0.86,
});
const marigoldMat = new THREE.MeshStandardMaterial({
  color: 0xff9f1c,
  emissive: 0x5a2600,
  emissiveIntensity: 0.55,
  roughness: 0.7,
});
const leafMat = new THREE.MeshStandardMaterial({
  color: 0x2f7a3a,
  roughness: 0.85,
});
const tuskMat = new THREE.MeshStandardMaterial({
  color: 0xf2ead6,
  roughness: 0.5,
});
const bullMat = new THREE.MeshStandardMaterial({
  color: 0x8c94a8,
  roughness: 0.88,
});
const bullDarkMat = new THREE.MeshStandardMaterial({
  color: 0x5f6675,
  roughness: 0.9,
});
const hayMat = new THREE.MeshStandardMaterial({
  color: 0xc7a451,
  roughness: 0.98,
});
const tractorRedMat = new THREE.MeshStandardMaterial({
  color: 0xa53428,
  roughness: 0.58,
  metalness: 0.18,
});
const tractorBlueMat = new THREE.MeshStandardMaterial({
  color: 0x2f4f7a,
  roughness: 0.62,
  metalness: 0.2,
});

// — obstacle builders ——————————————————————————————————————

function addWheel(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius: number,
  width = 0.12,
) {
  addCylinder(parent, woodDarkMat, radius, width, x, y, z, 0, Math.PI / 2);
  addSphere(parent, brassMat, 0.07, 0.07, 0.07, x, y, z);
  addBox(parent, woodMat, 0.04, radius * 1.7, 0.04, x, y, z);
  addBox(parent, woodMat, 0.04, 0.04, radius * 1.7, x, y, z);
}

function addTyre(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius: number,
) {
  addCylinder(parent, tyreMat, radius, 0.14, x, y, z, 0, Math.PI / 2);
  addCylinder(parent, steelMat, radius * 0.42, 0.15, x, y, z, 0, Math.PI / 2);
}

function addGarland(
  parent: THREE.Object3D,
  x1: number,
  x2: number,
  y: number,
  z: number,
  sag = 0.08,
) {
  const count = Math.max(3, Math.round(Math.abs(x2 - x1) / 0.14));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    addSphere(
      parent,
      marigoldMat,
      0.05,
      0.05,
      0.05,
      x1 + (x2 - x1) * t,
      y - Math.sin(t * Math.PI) * sag,
      z,
    );
  }
}

function buildSleepingCow(): THREE.Group {
  const g = new THREE.Group();

  addSphere(g, cowHideMat, 0.82, 0.44, 0.52, 0, 0.58, 0);
  addSphere(g, cowHideMat, 0.32, 0.26, 0.3, 0.3, 0.86, 0);
  addSphere(g, cowSpotMat, 0.34, 0.24, 0.18, -0.12, 0.76, -0.38);

  for (const x of [-0.5, 0.48]) {
    for (const z of [-0.34, 0.36]) {
      addSphere(g, cowHideMat, 0.18, 0.11, 0.22, x, 0.14, z);
    }
  }

  addSphere(g, cowHideMat, 0.3, 0.3, 0.3, -0.74, 0.66, 0.14);
  addSphere(g, cowPinkMat, 0.2, 0.15, 0.14, -0.78, 0.57, 0.38);

  addBox(g, cowHideMat, 0.16, 0.05, 0.1, -0.94, 0.78, 0.2, 0, -0.3, 0.3);
  addBox(g, cowHideMat, 0.16, 0.05, 0.1, -0.56, 0.8, 0.22, 0, 0.3, -0.2);

  addCone(g, cowHornMat, 0.05, 0.24, -0.86, 0.94, 0.16, 0, 0.5);
  addCone(g, cowHornMat, 0.05, 0.24, -0.6, 0.95, 0.16, 0, -0.4);

  addBox(g, woodDarkMat, 0.08, 0.02, 0.02, -0.86, 0.7, 0.42, 0, 0, 0.12);
  addBox(g, woodDarkMat, 0.08, 0.02, 0.02, -0.63, 0.72, 0.41, 0, 0, -0.12);

  addCylinder(g, cowHideMat, 0.035, 0.5, 0.82, 0.42, 0.15, 0, -0.6);
  addSphere(g, cowSpotMat, 0.07, 0.08, 0.07, 0.96, 0.19, 0.28);

  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    addSphere(
      g,
      marigoldMat,
      0.05,
      0.05,
      0.05,
      -0.86 + t * 0.22,
      0.45 - Math.sin(t * Math.PI) * 0.08,
      0.2 + Math.sin(t * Math.PI) * 0.16,
    );
  }

  return g;
}

function buildHandcart(): THREE.Group {
  const g = new THREE.Group();

  addWheel(g, -0.72, 0.34, 0, 0.32);
  addWheel(g, 0.72, 0.34, 0, 0.32);

  addBox(g, woodMat, 1.5, 0.16, 0.78, 0, 0.7, 0);
  addBox(g, woodDarkMat, 1.5, 0.12, 0.06, 0, 0.85, 0.36);
  addBox(g, woodDarkMat, 1.5, 0.12, 0.06, 0, 0.85, -0.36);

  addCylinder(g, woodDarkMat, 0.045, 0.95, -0.45, 0.98, 0.62, 0.85);
  addCylinder(g, woodDarkMat, 0.045, 0.95, 0.45, 0.98, 0.62, 0.85);

  addSphere(g, terraMat, 0.28, 0.3, 0.28, -0.34, 1.02, 0.02);
  addCylinder(g, terraMat, 0.12, 0.14, -0.34, 1.29, 0.02);
  addCylinder(g, terraMat, 0.19, 0.05, -0.34, 1.37, 0.02);

  addSphere(g, terraMat, 0.22, 0.24, 0.22, 0.3, 1.0, -0.05);
  addCylinder(g, terraMat, 0.1, 0.11, 0.3, 1.21, -0.05);

  addSphere(g, sackMat, 0.24, 0.19, 0.2, 0.5, 0.93, 0.18);

  for (let i = 0; i < 4; i++) {
    addSphere(
      g,
      marigoldMat,
      0.045,
      0.045,
      0.045,
      -0.34,
      1.44,
      0.02 + i * 0.05,
    );
  }

  return g;
}

function buildHaystack(): THREE.Group {
  const g = new THREE.Group();

  addSphere(g, hayMat, 1.0, 0.56, 0.72, 0, 0.54, 0);
  addSphere(g, hayMat, 0.72, 0.42, 0.52, 0.42, 0.92, 0.06);
  addSphere(g, hayMat, 0.56, 0.34, 0.46, -0.56, 0.82, -0.04);
  addSphere(g, sackMat, 0.26, 0.18, 0.22, 0.08, 1.14, 0.12);

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    addCone(
      g,
      hayMat,
      0.035 + Math.random() * 0.03,
      0.24 + Math.random() * 0.28,
      Math.cos(a) * (0.72 + Math.random() * 0.35),
      0.32 + Math.random() * 0.55,
      Math.sin(a) * (0.48 + Math.random() * 0.3),
      Math.random() * 0.9 - 0.45,
      Math.random() * 0.9 - 0.45,
    );
  }

  addCylinder(g, woodDarkMat, 0.035, 1.9, 0, 0.68, 0.55, 0, Math.PI / 2);
  addCylinder(g, woodDarkMat, 0.035, 0.8, 0.86, 0.35, 0.55);
  addCylinder(g, woodDarkMat, 0.035, 0.8, -0.86, 0.35, 0.55);

  return g;
}

function buildLaundry(): THREE.Group {
  const g = new THREE.Group();

  for (const side of [-1, 1]) {
    addCylinder(g, woodMat, 0.055, 2.0, side * 0.95, 1.0, 0);
    addSphere(g, brassMat, 0.06, 0.06, 0.06, side * 0.95, 2.02, 0);
  }

  addCylinder(g, woodDarkMat, 0.018, 1.94, 0, 1.78, 0, 0, Math.PI / 2);

  const cloths = [
    { mat: sareeMat, x: -0.56, w: 0.36, h: 0.5 },
    { mat: saffronClothMat, x: 0, w: 0.42, h: 0.58 },
    { mat: tealClothMat, x: 0.56, w: 0.34, h: 0.44 },
  ];

  for (const cloth of cloths) {
    addBox(g, cloth.mat, cloth.w, cloth.h, 0.035, cloth.x, 1.52, 0);
    addBox(
      g,
      goldMat,
      0.03,
      cloth.h,
      0.045,
      cloth.x - cloth.w / 2 + 0.02,
      1.52,
      0,
    );
    addBox(
      g,
      woodDarkMat,
      0.035,
      0.09,
      0.05,
      cloth.x - cloth.w * 0.3,
      1.77,
      0.01,
    );
    addBox(
      g,
      woodDarkMat,
      0.035,
      0.09,
      0.05,
      cloth.x + cloth.w * 0.3,
      1.77,
      0.01,
    );
  }

  return g;
}

function buildBunting(): THREE.Group {
  const g = new THREE.Group();

  for (const side of [-1, 1]) {
    addCylinder(g, woodMat, 0.055, 2.0, side * 0.95, 1.0, 0);
    addSphere(g, brassMat, 0.065, 0.065, 0.065, side * 0.95, 2.02, 0);
  }

  addCylinder(g, woodDarkMat, 0.018, 1.94, 0, 1.78, 0, 0, Math.PI / 2);
  addGarland(g, -0.88, 0.88, 1.72, 0.02, 0.1);

  const leafXs = [-0.62, -0.31, 0, 0.31, 0.62];
  for (let i = 0; i < leafXs.length; i++) {
    addCone(
      g,
      leafMat,
      0.07,
      0.24,
      leafXs[i],
      1.58,
      0.02,
      Math.PI,
      0.08 * (i % 2 === 0 ? 1 : -1),
    );
    addCone(
      g,
      i % 2 === 0 ? saffronClothMat : sareeMat,
      0.05,
      0.16,
      leafXs[i] + 0.13,
      1.55,
      0.03,
      Math.PI,
    );
  }

  return g;
}

function buildTractor(): THREE.Group {
  const g = new THREE.Group();

  // Big rear wheels and small front wheels, angled slightly toward the runner.
  addTyre(g, -0.78, 0.58, -0.34, 0.56);
  addTyre(g, 0.78, 0.58, -0.34, 0.56);
  addTyre(g, -0.62, 0.31, 0.72, 0.31);
  addTyre(g, 0.62, 0.31, 0.72, 0.31);

  addBox(g, tractorRedMat, 1.5, 0.5, 1.55, 0, 0.78, 0.02);
  addBox(g, tractorRedMat, 1.2, 0.6, 0.62, 0, 1.02, 0.86);
  addBox(g, tractorBlueMat, 1.1, 0.36, 1.12, 0, 1.16, -0.34);
  addBox(g, woodDarkMat, 0.74, 0.12, 0.48, 0, 1.35, -0.44);
  addBox(g, woodDarkMat, 0.74, 0.44, 0.1, 0, 1.58, -0.66);

  addBox(g, tractorRedMat, 1.4, 0.18, 0.95, 0, 1.62, -0.16);
  for (const x of [-0.62, 0.62]) {
    addCylinder(g, tractorBlueMat, 0.045, 0.75, x, 1.36, 0.5);
  }
  addBox(g, tractorBlueMat, 1.45, 0.08, 0.95, 0, 1.75, -0.02);

  addCylinder(g, steelMat, 0.055, 0.95, 0.52, 1.52, 0.66);
  addCylinder(g, steelMat, 0.08, 0.16, 0.52, 2.02, 0.66);
  addSphere(g, headlightMat, 0.09, 0.09, 0.055, -0.38, 0.84, 1.09);
  addSphere(g, headlightMat, 0.09, 0.09, 0.055, 0.38, 0.84, 1.09);
  addCylinder(g, steelMat, 0.035, 0.7, 0.45, 1.44, 0.48, 0.9);

  for (let i = 0; i < 4; i++) {
    addSphere(
      g,
      [terraMat, sackMat, leafMat, marigoldMat][i],
      0.16,
      0.14,
      0.16,
      -0.4 + i * 0.26,
      1.72,
      -0.18,
    );
  }

  return g;
}

function buildBuffalo(): THREE.Group {
  const g = new THREE.Group();

  addSphere(g, bullMat, 0.5, 0.46, 0.82, 0, 1.02, 0);
  addSphere(g, bullDarkMat, 0.36, 0.34, 0.32, 0, 1.12, 0.72);
  addSphere(g, bullDarkMat, 0.24, 0.2, 0.18, 0, 0.96, 0.98);

  for (const x of [-0.27, 0.27]) {
    for (const z of [-0.5, 0.46]) {
      addCylinder(g, bullDarkMat, 0.075, 0.76, x, 0.38, z);
      addSphere(g, bullDarkMat, 0.09, 0.05, 0.1, x, 0.04, z);
    }
  }

  addCone(g, tuskMat, 0.06, 0.42, -0.28, 1.34, 0.68, 0, 1.4);
  addCone(g, tuskMat, 0.06, 0.42, 0.28, 1.34, 0.68, 0, -1.4);
  addCone(g, bullDarkMat, 0.09, 0.2, -0.42, 1.22, 0.66, 0, 1.2);
  addCone(g, bullDarkMat, 0.09, 0.2, 0.42, 1.22, 0.66, 0, -1.2);

  addSphere(g, woodDarkMat, 0.045, 0.045, 0.04, -0.14, 1.16, 0.99);
  addSphere(g, woodDarkMat, 0.045, 0.045, 0.04, 0.14, 1.16, 0.99);

  addCylinder(g, bullDarkMat, 0.04, 0.72, 0, 0.92, -0.8, 0.7);
  addSphere(g, bullDarkMat, 0.08, 0.09, 0.08, 0, 0.58, -0.98);

  addGarland(g, -0.38, 0.38, 1.0, 0.86, 0.12);

  return g;
}

function buildVendor(): THREE.Group {
  const g = new THREE.Group();

  // A fruit cart pushed across the lane.
  addWheel(g, -0.64, 0.33, 0.04, 0.3);
  addWheel(g, 0.64, 0.33, 0.04, 0.3);
  addBox(g, woodMat, 1.38, 0.16, 0.74, 0, 0.7, 0);
  addBox(g, woodDarkMat, 1.38, 0.11, 0.07, 0, 0.84, 0.34);
  addBox(g, woodDarkMat, 1.38, 0.11, 0.07, 0, 0.84, -0.34);

  for (let i = 0; i < 14; i++) {
    addSphere(
      g,
      [terraMat, sackMat, leafMat, marigoldMat, brassMat][i % 5],
      0.07 + (i % 3) * 0.02,
      0.06 + (i % 3) * 0.02,
      0.07 + (i % 3) * 0.02,
      -0.5 + (i % 5) * 0.24,
      0.89,
      -0.2 + ((i / 5) | 0) * 0.18,
    );
  }

  // Umbrella.
  addCylinder(g, steelMat, 0.025, 1.7, 0.42, 1.42, -0.06);
  addCone(g, sareeMat, 0.86, 0.3, 0.42, 2.26, -0.06);
  addCylinder(g, brassMat, 0.035, 0.12, 0.42, 2.42, -0.06);

  // The vendor himself, moustache and all.
  addBox(g, whiteClothMat, 0.19, 0.72, 0.2, 0.9, 0.36, -0.18);
  addBox(g, whiteClothMat, 0.19, 0.72, 0.2, 1.22, 0.36, -0.18);
  addBox(g, saffronClothMat, 0.52, 0.66, 0.3, 1.06, 1.04, -0.18);
  addSphere(g, terraMat, 0.2, 0.22, 0.2, 1.06, 1.56, -0.18);
  addSphere(g, cowPinkMat, 0.09, 0.05, 0.04, 0.94, 1.48, -0.05);
  addSphere(g, cowPinkMat, 0.09, 0.05, 0.04, 1.18, 1.48, -0.05);
  addCylinder(g, terraMat, 0.055, 0.56, 0.78, 1.04, -0.18, 0.5);
  addCylinder(g, terraMat, 0.055, 0.56, 1.34, 1.04, -0.18, -0.5);

  return g;
}

function buildMotorcycle(): THREE.Group {
  const g = new THREE.Group();

  for (const z of [-0.56, 0.56]) {
    addTyre(g, 0, 0.34, z, 0.3);
    addCylinder(g, steelMat, 0.06, 0.12, 0, 0.34, z, 0, Math.PI / 2);
  }

  addBox(g, autoGreenMat, 0.3, 0.34, 1.02, 0, 0.62, 0);
  addBox(g, tractorRedMat, 0.36, 0.28, 0.48, 0, 0.88, 0.14);
  addBox(g, woodDarkMat, 0.28, 0.11, 0.46, 0, 0.9, -0.24);
  addBox(g, steelMat, 0.42, 0.22, 0.34, 0, 0.78, -0.4);
  addSphere(g, headlightMat, 0.1, 0.1, 0.06, 0, 0.82, 0.64);
  addCylinder(g, steelMat, 0.025, 0.74, 0, 1.04, 0.45, 0, Math.PI / 2);
  for (const x of [-0.33, 0.33]) {
    addSphere(g, steelMat, 0.055, 0.035, 0.02, x, 1.07, 0.45);
  }
  addCylinder(g, steelMat, 0.04, 0.86, -0.17, 0.36, -0.02, Math.PI / 2);
  addCylinder(g, tyreMat, 0.11, 0.2, -0.17, 0.36, -0.02, 0, Math.PI / 2);
  addCylinder(g, steelMat, 0.025, 0.42, -0.24, 0.24, 0.48, 0, 0.55);
  addBox(g, autoYellowMat, 0.3, 0.16, 0.22, 0, 0.84, 0.38);

  return g;
}

const JUMP_VARIANTS: ObstacleVariant[] = [
  "sleeping-cow",
  "haystack",
  "handcart",
];
const SLIDE_VARIANTS: ObstacleVariant[] = ["laundry", "bunting"];
const DODGE_VARIANTS: ObstacleVariant[] = [
  "buffalo",
  "tractor",
  "vendor",
  "motorcycle",
];

const OBSTACLE_BUILDERS: Record<ObstacleVariant, () => THREE.Group> = {
  "sleeping-cow": buildSleepingCow,
  haystack: buildHaystack,
  handcart: buildHandcart,
  laundry: buildLaundry,
  bunting: buildBunting,
  buffalo: buildBuffalo,
  tractor: buildTractor,
  vendor: buildVendor,
  motorcycle: buildMotorcycle,
};

function kindForVariant(variant: ObstacleVariant): CollisionKind {
  if (JUMP_VARIANTS.includes(variant)) return "jump";
  if (SLIDE_VARIANTS.includes(variant)) return "slide";
  return "dodge";
}

function pickVariant(kind: CollisionKind): ObstacleVariant {
  const pool =
    kind === "jump"
      ? JUMP_VARIANTS
      : kind === "slide"
        ? SLIDE_VARIANTS
        : DODGE_VARIANTS;
  return pool[Math.floor(Math.random() * pool.length)];
}

const chakraGeo = new THREE.TorusGeometry(0.34, 0.11, 8, 20);

function spawnObstacle(
  kind: CollisionKind,
  lane: number,
  variant: ObstacleVariant = pickVariant(kind),
  z = SPAWN_Z,
) {
  const group = OBSTACLE_BUILDERS[variant]();
  mergeDirectMeshes(group);
  group.position.set(LANES[lane], 0, z);
  scene.add(group);
  obstacles.push({ mesh: group, lane, kind, variant, resolved: false });
}

function spawnChakraLine(lane: number, startZ: number, count: number) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(chakraGeo, chakraMat);
    mesh.position.set(LANES[lane], 1.05, startZ - i * 2.2);

    const halo = new THREE.Sprite(chakraGlowMat);
    halo.scale.set(1.5, 1.5, 1);
    mesh.add(halo);

    scene.add(mesh);
    chakras.push({ mesh, lane, collected: false });
  }
}

function spawnRow() {
  const lanes = [0, 1, 2];
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }

  const count = Math.random() < 0.62 ? 1 : 2;
  const blocked: number[] = [];

  for (let i = 0; i < count; i++) {
    const lane = lanes[i];
    blocked.push(lane);
    const roll = Math.random();
    const kind: CollisionKind =
      roll < 0.45 ? "jump" : roll < 0.72 ? "slide" : "dodge";
    spawnObstacle(kind, lane);
  }

  const free = lanes.filter((lane) => !blocked.includes(lane));
  if (free.length > 0 && Math.random() < 0.85) {
    const lane = free[Math.floor(Math.random() * free.length)];
    spawnChakraLine(lane, SPAWN_Z - 6 + Math.random() * 6, 5);
  }
}

// — sideline crowd ————————————————————————————————————————

const whiteClothMat = new THREE.MeshStandardMaterial({
  color: 0xf4ead6,
  roughness: 0.9,
});
const whiteHairMat = new THREE.MeshStandardMaterial({
  color: 0xe6e0d6,
  roughness: 0.95,
});
const bystanderHairMat = new THREE.MeshStandardMaterial({
  color: 0x1a1210,
  roughness: 0.92,
});
const rudrakMat = new THREE.MeshStandardMaterial({
  color: 0x6b3a24,
  roughness: 0.8,
});
const bindiMat = new THREE.MeshStandardMaterial({
  color: 0xc4232f,
  roughness: 0.6,
});
const drumHeadMat = new THREE.MeshStandardMaterial({
  color: 0xd9b98c,
  roughness: 0.85,
});

interface BystanderRig {
  group: THREE.Group;
  arms: THREE.Group[];
}

function makeBystanderBase(
  skinColor: number,
  topColor: number,
  bottomColor: number,
): BystanderRig {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.85,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: topColor,
    roughness: 0.88,
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    color: bottomColor,
    roughness: 0.9,
  });

  addBox(group, bottomMat, 0.18, 0.7, 0.2, -0.12, 0.35, 0);
  addBox(group, bottomMat, 0.18, 0.7, 0.2, 0.12, 0.35, 0);
  addBox(group, topMat, 0.44, 0.62, 0.28, 0, 0.98, 0);
  addSphere(group, skinMat, 0.19, 0.2, 0.19, 0, 1.43, 0);
  addSphere(group, skinMat, 0.05, 0.045, 0.05, 0, 1.42, -0.18);

  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.27, 1.24, 0);
    pivot.userData.side = side;
    pivot.userData.baseX = 0;

    addCylinder(pivot, topMat, 0.055, 0.5, 0, -0.25, 0);
    addSphere(pivot, skinMat, 0.07, 0.07, 0.07, 0, -0.52, 0);

    group.add(pivot);
    arms.push(pivot);
  }

  return { group, arms };
}

function buildChaiwala(): BystanderRig {
  const b = makeBystanderBase(0xb97a52, 0xe07a2a, 0xe8d9b8);

  addCylinder(b.group, whiteClothMat, 0.19, 0.1, 0, 1.62, 0);
  addBox(b.group, whiteClothMat, 0.34, 0.05, 0.34, 0, 1.68, 0);
  addBox(b.group, bystanderHairMat, 0.09, 0.025, 0.02, -0.05, 1.36, -0.18);
  addBox(b.group, bystanderHairMat, 0.09, 0.025, 0.02, 0.05, 1.36, -0.18);

  addBox(b.group, steelMat, 0.36, 0.025, 0.26, 0.3, 0.74, -0.38);
  addSphere(b.group, steelMat, 0.1, 0.11, 0.1, 0.3, 0.85, -0.38);
  addCylinder(b.group, steelMat, 0.06, 0.1, 0.3, 0.97, -0.38);
  addCone(b.group, steelMat, 0.035, 0.2, 0.42, 0.9, -0.38, 0, -1.0);
  addCylinder(b.group, whiteClothMat, 0.03, 0.05, 0.19, 0.79, -0.35);
  addCylinder(b.group, whiteClothMat, 0.03, 0.05, 0.41, 0.79, -0.35);

  b.arms[1].userData.baseX = 1.1;
  b.arms[0].userData.baseX = -0.1;

  return b;
}

function buildSadhu(): BystanderRig {
  const b = makeBystanderBase(0xa8653c, 0xa8653c, 0xd97b23);

  addBox(b.group, saffronClothMat, 0.5, 0.28, 0.32, 0, 0.82, 0);
  addBox(
    b.group,
    saffronClothMat,
    0.2,
    0.78,
    0.32,
    -0.04,
    1.03,
    0,
    0,
    0,
    0.55,
  );

  addCone(b.group, whiteHairMat, 0.13, 0.36, 0, 1.24, -0.12, Math.PI);
  addSphere(b.group, whiteHairMat, 0.13, 0.16, 0.13, 0, 1.65, 0.1);
  addSphere(b.group, whiteHairMat, 0.11, 0.1, 0.11, -0.18, 1.5, -0.08);
  addSphere(b.group, whiteHairMat, 0.11, 0.1, 0.11, 0.18, 1.5, -0.08);

  for (let i = 0; i < 6; i++) {
    addSphere(
      b.group,
      rudrakMat,
      0.035,
      0.035,
      0.035,
      -0.16 + i * 0.064,
      1.19,
      -0.16,
    );
  }

  addCylinder(b.group, woodMat, 0.028, 1.9, 0.42, 0.95, 0);
  addCylinder(b.group, brassMat, 0.05, 0.05, 0.42, 1.92, 0);
  addCone(b.group, brassMat, 0.035, 0.18, 0.42, 2.01, 0);
  addCone(b.group, brassMat, 0.03, 0.13, 0.34, 1.97, 0, 0, 0.5);
  addCone(b.group, brassMat, 0.03, 0.13, 0.5, 1.97, 0, 0, -0.5);

  b.arms[1].userData.baseX = 0.5;

  return b;
}

function buildSariWoman(): BystanderRig {
  const b = makeBystanderBase(0xb97a52, sareeMat.color.getHex(), 0xe8d9b8);

  addCylinder(b.group, sareeMat, 0.3, 0.72, 0, 0.38, 0);
  addBox(b.group, sareeMat, 0.34, 0.72, 0.34, 0, 0.84, 0);
  addBox(
    b.group,
    sareeMat,
    0.2,
    0.76,
    0.32,
    0.11,
    1.08,
    0.02,
    0,
    0,
    -0.52,
  );
  addBox(
    b.group,
    goldMat,
    0.05,
    0.76,
    0.34,
    0.18,
    1.08,
    0.02,
    0,
    0,
    -0.52,
  );

  addCylinder(b.group, bystanderHairMat, 0.06, 0.2, 0, 1.56, 0.12);
  addCylinder(b.group, bystanderHairMat, 0.055, 0.2, 0.02, 1.4, 0.15);
  addCylinder(b.group, bystanderHairMat, 0.05, 0.2, 0.03, 1.24, 0.18);
  addSphere(b.group, goldMat, 0.05, 0.04, 0.05, 0.04, 1.15, 0.2);

  addSphere(b.group, bindiMat, 0.027, 0.03, 0.02, 0, 1.49, -0.185);
  addSphere(b.group, goldMat, 0.03, 0.03, 0.03, -0.19, 1.43, -0.02);
  addSphere(b.group, goldMat, 0.03, 0.03, 0.03, 0.19, 1.43, -0.02);

  for (let i = 0; i < 5; i++) {
    addSphere(
      b.group,
      goldMat,
      0.028,
      0.028,
      0.028,
      -0.12 + i * 0.06,
      1.2,
      -0.16,
    );
  }

  return b;
}

function buildDholPlayer(): BystanderRig {
  const b = makeBystanderBase(0xb97a52, whiteClothMat.color.getHex(), 0xf4ead6);

  addBox(
    b.group,
    saffronClothMat,
    0.12,
    0.72,
    0.3,
    -0.08,
    1.0,
    0.02,
    0,
    0,
    0.5,
  );

  addCylinder(b.group, woodMat, 0.27, 0.46, 0, 1.0, -0.28, 0, Math.PI / 2);
  addCylinder(b.group, drumHeadMat, 0.25, 0.02, -0.24, 1.0, -0.28, 0, Math.PI / 2);
  addCylinder(b.group, drumHeadMat, 0.25, 0.02, 0.24, 1.0, -0.28, 0, Math.PI / 2);
  addBox(b.group, goldMat, 0.48, 0.035, 0.06, 0, 1.0, -0.28);

  for (const arm of b.arms) {
    arm.userData.baseX = 0.75;
    addCylinder(arm, woodMat, 0.014, 0.4, 0, -0.58, -0.06, -0.35);
  }

  return b;
}

function buildCricketKid(): BystanderRig {
  const b = makeBystanderBase(0xb97a52, 0x2f5aa8, 0xf0ede4);

  const capMat = new THREE.MeshStandardMaterial({
    color: 0x2f5aa8,
    roughness: 0.68,
  });
  addSphere(b.group, capMat, 0.2, 0.11, 0.2, 0, 1.58, 0);
  addBox(b.group, capMat, 0.34, 0.03, 0.18, 0, 1.54, -0.15);

  const bat = new THREE.Group();
  addCylinder(bat, bystanderHairMat, 0.03, 0.26, 0, 0.05, 0);
  addBox(bat, woodMat, 0.11, 0.42, 0.06, 0, -0.28, 0);
  bat.position.set(0.1, -0.46, 0.03);
  bat.rotation.set(-1.15, 0, -0.2);
  b.arms[1].add(bat);
  b.arms[1].userData.baseX = -0.35;

  b.group.scale.setScalar(0.82);

  return b;
}

type BystanderKind = "chaiwala" | "sadhu" | "sari" | "dhol" | "cricket";

const BYSTANDER_BUILDERS: Record<BystanderKind, () => BystanderRig> = {
  chaiwala: buildChaiwala,
  sadhu: buildSadhu,
  sari: buildSariWoman,
  dhol: buildDholPlayer,
  cricket: buildCricketKid,
};

interface Spectator {
  group: THREE.Group;
  arms: THREE.Group[];
  phase: number;
}

const spectators: Spectator[] = [];
const SIDELINE_LOOP = 150;

const SIDELINE_PLAN: { kind: BystanderKind; side: number; z: number }[] = [
  { kind: "chaiwala", side: -1, z: 2 },
  { kind: "sari", side: 1, z: -14 },
  { kind: "sadhu", side: -1, z: -30 },
  { kind: "cricket", side: 1, z: -48 },
  { kind: "dhol", side: -1, z: -64 },
  { kind: "chaiwala", side: 1, z: -82 },
  { kind: "sari", side: -1, z: -100 },
  { kind: "sadhu", side: 1, z: -118 },
  { kind: "cricket", side: -1, z: -136 },
];

for (let i = 0; i < SIDELINE_PLAN.length; i++) {
  const plan = SIDELINE_PLAN[i];
  const bystander = BYSTANDER_BUILDERS[plan.kind]();
  mergeDirectMeshes(bystander.group);
  for (const arm of bystander.arms) mergeDirectMeshes(arm);
  bystander.group.position.set(plan.side * 5.05, 0, plan.z);
  bystander.group.rotation.y = plan.side < 0 ? -Math.PI / 2 : Math.PI / 2;
  scene.add(bystander.group);
  spectators.push({
    group: bystander.group,
    arms: bystander.arms,
    phase: i * 1.7,
  });
}

function updateSpectators(move: number) {
  for (const s of spectators) {
    s.group.position.z += move;
    if (s.group.position.z > 14) {
      s.group.position.z -= SIDELINE_LOOP;
    }

    const t = elapsed * 2.1 + s.phase;
    s.group.position.y = Math.abs(Math.sin(t * 0.8)) * 0.045;

    for (const arm of s.arms) {
      const side = arm.userData.side as number;
      const baseX = (arm.userData.baseX as number) ?? 0;
      arm.rotation.x = baseX + Math.sin(t + side) * 0.07;
      arm.rotation.z =
        side * (0.08 + (Math.sin(t * 1.3 + side) * 0.5 + 0.5) * 0.3);
    }
  }
}

// — actions ——————————————————————————————————————————————

function moveLane(dir: number) {
  player.lane = Math.max(0, Math.min(2, player.lane + dir));
}

function jump() {
  if (!player.onGround) return;
  player.sliding = 0;
  player.vy = JUMP_VELOCITY;
  player.onGround = false;
}

function slide() {
  if (!player.onGround) {
    player.vy = Math.min(player.vy, -10);
    return;
  }
  player.sliding = SLIDE_TIME;
}

function activateSlip() {
  if (meter < CHAKRA_GOAL || timeSlip > 0 || state !== "running") return;
  meter = 0;
  timeSlip = SLIP_TIME;
  document.body.classList.add("timeslip");
  updateHud();
}

function die() {
  if (state !== "running") return;

  state = "dead";
  timeSlip = 0;
  document.body.classList.remove("timeslip", "fast");
  shake = 0.55;

  best = Math.max(best, Math.floor(distance));
  localStorage.setItem("kalchakra.best", String(best));
  bestEl.textContent = `${best} m`;

  finalDistanceEl.textContent = `${Math.floor(distance)} m`;
  finalChakrasEl.textContent = String(collected);
  finalBestEl.textContent = `${best} m`;
  gameoverEl.classList.remove("hidden");
  updateHud();
}

function resetRun() {
  for (const o of obstacles) {
    scene.remove(o.mesh);
    disposeProp(o.mesh);
  }
  obstacles.length = 0;
  for (const c of chakras) scene.remove(c.mesh);
  chakras.length = 0;
  for (const p of dustPool) {
    p.life = 0;
    p.sprite.visible = false;
  }

  distance = startDistance;
  collected = 0;
  meter = 0;
  timeSlip = 0;
  nextSpawnAt = distance + 10;
  shake = 0;

  player.lane = 1;
  player.x = 0;
  player.vx = 0;
  player.y = 0;
  player.vy = 0;
  player.onGround = true;
  player.sliding = 0;
  player.landSquash = 0;
  player.run = 0;

  eraIndex = startEra;
  eraEl.textContent = village.eras[eraIndex].name;
  village.setEra(eraIndex, true);
  document.body.classList.remove("timeslip", "fast");
  overlayEl.classList.add("hidden");
  gameoverEl.classList.add("hidden");

  state = "running";
  updateHud();
}

function startRun() {
  resetRun();
}

// — update ————————————————————————————————————————————————

interface DustPuff {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
}

const dustPool: DustPuff[] = Array.from({ length: 8 }, () => {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: dustTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  sprite.visible = false;
  scene.add(sprite);
  return { sprite, life: 0, maxLife: 0.34, vx: 0, vy: 0 };
});
let dustCursor = 0;
let lastStepSign = 1;

function spawnDust(x: number, count = 1) {
  for (let i = 0; i < count; i++) {
    const p = dustPool[dustCursor];
    dustCursor = (dustCursor + 1) % dustPool.length;
    p.life = p.maxLife;
    p.vx = (Math.random() - 0.5) * 0.7;
    p.vy = 0.5 + Math.random() * 0.5;
    p.sprite.position.set(x + (Math.random() - 0.5) * 0.22, 0.09, 0.12);
    p.sprite.scale.setScalar(0.26);
    p.sprite.visible = true;
  }
}

function updateDust(dt: number, move: number) {
  for (const p of dustPool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.sprite.visible = false;
      continue;
    }
    const t = 1 - p.life / p.maxLife;
    p.sprite.position.x += p.vx * dt;
    p.sprite.position.y += p.vy * dt;
    p.sprite.position.z += move * 0.65;
    p.sprite.scale.setScalar(0.26 + t * 0.42);
    (p.sprite.material as THREE.SpriteMaterial).opacity = (1 - t) * 0.52;
  }
}

function animateModelActor(
  actor: ModelActor,
  dt: number,
  sliding: boolean,
  scale: number,
) {
  let targetKey: ModelClipKey = "run";
  if (state === "menu") {
    targetKey = actor.actions.idle ? "idle" : "run";
  } else if (!player.onGround) {
    targetKey = actor.actions.jump ? "jump" : "run";
  } else if (sliding) {
    targetKey = actor.actions.slide ? "slide" : "run";
  }

  const nextAction = actor.actions[targetKey] ?? actor.actions.run;
  if (nextAction && actor.activeKey !== targetKey) {
    const prevAction = actor.activeKey ? actor.actions[actor.activeKey] : undefined;
    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(0.14);
    }
    nextAction.reset().fadeIn(0.14).play();
    actor.activeKey = targetKey;
  }

  // Fallback pose offsets if a .glb lacks dedicated jump or slide clips.
  const fallbackSlide = sliding && !actor.actions.slide;
  const targetY = fallbackSlide ? -0.42 * scale : 0;
  const targetLean = fallbackSlide ? 0.52 : 0;
  const targetScaleY = fallbackSlide ? 0.86 : 1 - player.landSquash * 0.08;
  actor.pivot.position.y += (targetY - actor.pivot.position.y) * Math.min(1, dt * 16);
  actor.pivot.rotation.x += (targetLean - actor.pivot.rotation.x) * Math.min(1, dt * 14);
  actor.pivot.scale.y += (targetScaleY - actor.pivot.scale.y) * Math.min(1, dt * 16);

  actor.pivot.rotation.z +=
    (THREE.MathUtils.clamp(-player.vx * 0.024, -0.24, 0.24) -
      actor.pivot.rotation.z) *
    Math.min(1, dt * 14);
  actor.pivot.rotation.y +=
    (THREE.MathUtils.clamp(-player.vx * 0.014, -0.16, 0.16) -
      actor.pivot.rotation.y) *
    Math.min(1, dt * 12);

  const speed = Math.min(MAX_SPEED, START_SPEED + distance * SPEED_GAIN);
  const speedRatio = 0.85 + ((speed - START_SPEED) / (MAX_SPEED - START_SPEED)) * 0.6;
  const timeScale =
    state === "menu"
      ? actor.actions.idle
        ? 1
        : 0.42
      : timeSlip > 0
        ? 0.45
        : speedRatio;
  actor.mixer.update(dt * timeScale);

  actor.emblem.rotation.z += dt * (timeSlip > 0 ? 7.5 : 2.2);
  actor.emblem.scale.setScalar(timeSlip > 0 ? 1.25 : 1);
}

function animatePlayer(dt: number) {
  const sliding = player.sliding > 0;
  player.landSquash = Math.max(0, player.landSquash - dt * 5.2);

  const shadowScale = Math.max(0.45, 1 - player.y * 0.22);
  rig.shadow.position.y = -player.y + 0.025;
  rig.shadow.scale.setScalar(shadowScale);
  (rig.shadow.material as THREE.MeshBasicMaterial).opacity =
    0.82 * shadowScale;

  const runnerStyle = RUNNERS[runnerIndex];
  if (rig.model) {
    animateModelActor(rig.model, dt, sliding, runnerStyle.scale);
    return;
  }

  const baseScale = runnerStyle.scale;
  const targetScaleY = sliding
    ? baseScale * 0.85
    : baseScale * (1 - player.landSquash * 0.1);
  rig.rig.scale.y += (targetScaleY - rig.rig.scale.y) * Math.min(1, dt * 18);

  const targetLean = sliding ? 0.68 : player.onGround ? -0.14 : -0.06;
  rig.rig.rotation.x +=
    (targetLean - rig.rig.rotation.x) * Math.min(1, dt * 14);

  // Subtle banking and yaw into lane switches.
  const targetBank = THREE.MathUtils.clamp(-player.vx * 0.024, -0.24, 0.24);
  rig.rig.rotation.z += (targetBank - rig.rig.rotation.z) * Math.min(1, dt * 14);
  rig.rig.rotation.y +=
    (THREE.MathUtils.clamp(-player.vx * 0.014, -0.16, 0.16) -
      rig.rig.rotation.y) *
    Math.min(1, dt * 12);

  const targetY = sliding
    ? -0.52
    : player.onGround
      ? Math.abs(Math.sin(player.run)) * 0.065 - player.landSquash * 0.12
      : 0;
  rig.rig.position.y += (targetY - rig.rig.position.y) * Math.min(1, dt * 18);

  const smooth = Math.min(1, dt * 18);
  const lerpJoint = (
    joint: THREE.Group,
    targetX: number,
    targetZ = 0,
  ) => {
    joint.rotation.x += (targetX - joint.rotation.x) * smooth;
    joint.rotation.z += (targetZ - joint.rotation.z) * smooth;
  };

  if (!player.onGround) {
    lerpJoint(rig.leftLeg, 0.85);
    lerpJoint(rig.leftKnee, -1.25);
    lerpJoint(rig.rightLeg, -0.55);
    lerpJoint(rig.rightKnee, -0.45);
    lerpJoint(rig.leftArm, 0.55, -0.25);
    lerpJoint(rig.leftElbow, 0.9);
    lerpJoint(rig.rightArm, -0.45, 0.25);
    lerpJoint(rig.rightElbow, 0.65);
  } else if (sliding) {
    lerpJoint(rig.leftLeg, 1.15);
    lerpJoint(rig.leftKnee, -0.22);
    lerpJoint(rig.rightLeg, 0.25);
    lerpJoint(rig.rightKnee, -1.35);
    lerpJoint(rig.leftArm, -0.45, -0.32);
    lerpJoint(rig.leftElbow, 0.5);
    lerpJoint(rig.rightArm, 0.4, 0.3);
    lerpJoint(rig.rightElbow, 0.75);
  } else {
    const swing = Math.sin(player.run) * 0.88;
    lerpJoint(rig.leftLeg, swing);
    lerpJoint(rig.leftKnee, -Math.max(0, -swing) * 1.15 - 0.12);
    lerpJoint(rig.rightLeg, -swing);
    lerpJoint(rig.rightKnee, -Math.max(0, swing) * 1.15 - 0.12);

    const armCarry = runnerStyle.id === "drona" ? 0.35 : 0;
    lerpJoint(rig.leftArm, -swing * 0.72, -0.08);
    lerpJoint(rig.leftElbow, 0.95 + Math.max(0, -swing) * 0.35);
    lerpJoint(rig.rightArm, swing * 0.65 + armCarry, 0.08);
    lerpJoint(
      rig.rightElbow,
      runnerStyle.id === "drona" ? 1.15 : 0.95 + Math.max(0, swing) * 0.35,
    );
  }

  if (rig.scarfRibbon) {
    const { mesh, base } = rig.scarfRibbon;
    const pos = mesh.geometry.attributes.position;
    const lagX = THREE.MathUtils.clamp(player.vx * 0.018, -0.22, 0.22);
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const bz = base[i * 3 + 2];
      const dist = Math.min(1, Math.max(0, -by / 0.78));
      const wave = player.run * 0.9 - dist * 4.2;
      pos.setXYZ(
        i,
        bx + (Math.sin(wave * 0.85) * 0.06 + lagX) * dist,
        by,
        bz + Math.sin(wave) * 0.08 * dist,
      );
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }

  // Spin the golden chakra emblem on the runner's back.
  rig.emblem.rotation.z += dt * (timeSlip > 0 ? 7.5 : 2.2);
  rig.emblem.scale.setScalar(timeSlip > 0 ? 1.25 : 1);
}

function updatePlayer(dt: number) {
  const speed = Math.min(MAX_SPEED, START_SPEED + distance * SPEED_GAIN);
  player.run += dt * (6 + speed * 0.22);

  const prevX = player.x;
  const targetX = LANES[player.lane];
  player.x += (targetX - player.x) * Math.min(1, dt * 14);
  player.vx = dt > 0 ? (player.x - prevX) / dt : 0;

  if (!player.onGround) {
    player.vy -= GRAVITY * dt;
    player.y = Math.max(0, player.y + player.vy * dt);
    if (player.y === 0) {
      player.onGround = true;
      player.vy = 0;
      player.landSquash = 1;
      spawnDust(player.x, 3);
    }
  } else if (player.sliding === 0 && state === "running") {
    const stepSign = Math.sin(player.run) >= 0 ? 1 : -1;
    if (stepSign !== lastStepSign) {
      lastStepSign = stepSign;
      spawnDust(player.x + stepSign * 0.13, 1);
    }
  }

  player.sliding = Math.max(0, player.sliding - dt);

  rig.group.position.set(player.x, player.y, 0);
  animatePlayer(dt);
}

function updateObstacles(move: number) {
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    const prev = o.mesh.position.z;
    o.mesh.position.z += move;
    const z = o.mesh.position.z;

    if (!o.resolved && z > -1.1 && prev < 1.1) {
      o.resolved = true;
      if (o.lane === player.lane) {
        const safe =
          o.kind === "jump"
            ? player.y > 0.9
            : o.kind === "slide"
              ? player.sliding > 0
              : false;

        if (!safe) {
          die();
          return;
        }
      }
    }

    if (z > DESPAWN_Z) {
      scene.remove(o.mesh);
      disposeProp(o.mesh);
      obstacles.splice(i, 1);
    }
  }
}

function updateChakras(move: number, dt: number) {
  for (let i = chakras.length - 1; i >= 0; i--) {
    const c = chakras[i];
    const prev = c.mesh.position.z;
    c.mesh.position.z += move;
    c.mesh.rotation.z += dt * 4.5;

    const z = c.mesh.position.z;
    if (!c.collected && z > -0.9 && prev < 1.0 && c.lane === player.lane) {
      c.collected = true;
      collected++;
      meter = Math.min(CHAKRA_GOAL, meter + 1);
      scene.remove(c.mesh);
      chakras.splice(i, 1);
      continue;
    }

    if (z > DESPAWN_Z) {
      scene.remove(c.mesh);
      chakras.splice(i, 1);
    }
  }
}

function updateEra() {
  const target = Math.floor(distance / ERA_LENGTH) % village.eras.length;
  if (target !== eraIndex) {
    eraIndex = target;
    eraEl.textContent = village.eras[eraIndex].name;
    village.setEra(eraIndex);
    eraEl.classList.remove("flash");
    void eraEl.offsetWidth;
    eraEl.classList.add("flash");
  }
}

function updateCamera(dt: number) {
  const speed = Math.min(MAX_SPEED, START_SPEED + distance * SPEED_GAIN);
  const speedFrac =
    state === "running"
      ? Math.min(1, Math.max(0, (speed - START_SPEED) / (MAX_SPEED - START_SPEED)))
      : 0;
  document.body.classList.toggle(
    "fast",
    state === "running" && speedFrac > 0.45 && timeSlip === 0,
  );

  const targetFov = baseFov + (timeSlip > 0 ? -4 : speedFrac * 5.5);
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }

  const targetX = player.x * 0.34;
  camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * 4.5);
  camera.position.y = BASE_CAMERA_Y + player.y * 0.14;
  camera.position.z = cameraZ;

  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    shake = Math.max(0, shake - dt * 2);
  }

  camera.lookAt(player.x * 0.18, 1.35, -13);
}

function updateRun(dt: number) {
  const baseSpeed = Math.min(
    MAX_SPEED,
    START_SPEED + distance * SPEED_GAIN,
  );

  if (timeSlip > 0) {
    timeSlip = Math.max(0, timeSlip - dt);
    if (timeSlip === 0) document.body.classList.remove("timeslip");
  }

  const mult = timeSlip > 0 ? 0.45 : 1;
  const move = baseSpeed * mult * dt;

  distance += move;
  village.update(dt, move);
  updateSpectators(move);
  updatePlayer(dt);
  updateDust(dt, move);
  updateObstacles(move);

  if (state !== "running") {
    updateHud();
    return;
  }

  updateChakras(move, dt);

  if (distance >= nextSpawnAt) {
    spawnRow();
    nextSpawnAt = distance + 24 + Math.random() * 12;
  }

  updateHud();
}

function updateHud() {
  distanceEl.textContent = `${Math.floor(distance)} m`;
  chakraCountEl.textContent = String(collected);
  meterFillEl.style.width = `${(meter / CHAKRA_GOAL) * 100}%`;

  const slipReady = state === "running" && meter >= CHAKRA_GOAL && timeSlip === 0;
  slipBtn.classList.toggle("ready", slipReady);
  slipFab.classList.toggle("hidden", !slipReady);

  if (timeSlip > 0) {
    slipHintEl.textContent = `TIME SLIP · ${timeSlip.toFixed(1)}s`;
  } else if (meter >= CHAKRA_GOAL) {
    slipHintEl.textContent = "READY — TAP OR PRESS E";
  } else {
    slipHintEl.textContent = `${CHAKRA_GOAL - meter} chakras to charge`;
  }
}

// — input ————————————————————————————————————————————————

function handleAction(code: string) {
  if (code === "ArrowLeft" || code === "KeyA") moveLane(-1);
  else if (code === "ArrowRight" || code === "KeyD") moveLane(1);
  else if (code === "ArrowUp" || code === "KeyW" || code === "Space") jump();
  else if (code === "ArrowDown" || code === "KeyS") slide();
  else if (code === "KeyE") activateSlip();
}

window.addEventListener("keydown", (e) => {
  if (
    ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)
  ) {
    e.preventDefault();
  }

  if (state === "menu") {
    if (e.code === "Space" || e.code === "Enter") startRun();
    return;
  }

  if (state === "dead") {
    if (e.code === "KeyR" || e.code === "Space" || e.code === "Enter") {
      startRun();
    }
    return;
  }

  handleAction(e.code);
});

startBtn.addEventListener("click", startRun);
retryBtn.addEventListener("click", startRun);

for (const btn of [slipBtn, slipFab]) {
  btn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    activateSlip();
  });
  btn.addEventListener("click", activateSlip);
}

const runnerCards = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".runner-card"),
);

function updateRunnerUI() {
  runnerCards.forEach((card, index) => {
    card.classList.toggle("active", index === runnerIndex);
  });
}

function selectRunner(index: number) {
  const next = Math.max(0, Math.min(RUNNERS.length - 1, index));
  runnerIndex = next;

  scene.remove(rig.group);
  rig = makePlayer(RUNNERS[runnerIndex]);
  rig.group.position.set(player.x, player.y, 0);
  scene.add(rig.group);

  localStorage.setItem("kalchakra.runner", RUNNERS[runnerIndex].id);
  updateRunnerUI();
}

runnerCards.forEach((card, index) => {
  card.addEventListener("click", () => selectRunner(index));
});
updateRunnerUI();

let activePointer: {
  id: number;
  x: number;
  y: number;
  swiped: boolean;
} | null = null;

const SWIPE_THRESHOLD = 24;

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (state !== "running" || activePointer !== null) return;
  activePointer = { id: e.pointerId, x: e.clientX, y: e.clientY, swiped: false };
});

renderer.domElement.addEventListener("pointermove", (e) => {
  if (!activePointer || e.pointerId !== activePointer.id || activePointer.swiped) {
    return;
  }
  if (state !== "running") return;

  const dx = e.clientX - activePointer.x;
  const dy = e.clientY - activePointer.y;
  if (Math.hypot(dx, dy) < SWIPE_THRESHOLD) return;

  activePointer.swiped = true;
  if (Math.abs(dx) > Math.abs(dy)) {
    moveLane(dx > 0 ? 1 : -1);
  } else if (dy < 0) {
    jump();
  } else {
    slide();
  }
});

function finishPointer(e: PointerEvent, allowTap: boolean) {
  if (!activePointer || e.pointerId !== activePointer.id) return;
  const wasTap = allowTap && !activePointer.swiped && state === "running";
  activePointer = null;
  if (wasTap) jump();
}

renderer.domElement.addEventListener("pointerup", (e) => finishPointer(e, true));
renderer.domElement.addEventListener("pointercancel", (e) =>
  finishPointer(e, false),
);
window.addEventListener("blur", () => {
  activePointer = null;
});

window.addEventListener("resize", updateViewportLayout);
window.addEventListener("orientationchange", updateViewportLayout);

// — loop ——————————————————————————————————————————————————

let last = performance.now();

function frame(now: number) {
  requestAnimationFrame(frame);

  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  elapsed += dt;

  updateEra();

  if (state === "running") {
    updateRun(dt);
  } else if (state === "menu") {
    village.update(dt, 3 * dt);
    updateSpectators(3 * dt);
    player.run += dt * 2.4;
    animatePlayer(dt);
    rig.group.position.set(player.x, player.y, 0);
  } else {
    village.update(dt, 0);
  }

  updateCamera(dt);
  renderer.render(scene, camera);
}

if (import.meta.env.DEV) {
  // Debug handle for local testing and screenshots. Stripped from builds.
  (window as unknown as { __kal: unknown }).__kal = {
    get state() {
      return state;
    },
    get distance() {
      return distance;
    },
    get meter() {
      return meter;
    },
    get timeSlip() {
      return timeSlip;
    },
    get collected() {
      return collected;
    },
    get era() {
      return village.eras[eraIndex].name;
    },
    get runner() {
      return RUNNERS[runnerIndex].id;
    },
    get player() {
      return { lane: player.lane, x: player.x, y: player.y, sliding: player.sliding };
    },
    get obstacles() {
      return obstacles.map((o) => ({
        lane: o.lane,
        kind: o.kind,
        variant: o.variant,
        z: o.mesh.position.z,
        resolved: o.resolved,
      }));
    },
    get chakras() {
      return chakras.map((c) => ({ lane: c.lane, z: c.mesh.position.z }));
    },
    get spectators() {
      return spectators.length;
    },
    startRun,
    die,
    jump,
    slide,
    moveLane,
    selectRunner,
    spawnVariant(variant: ObstacleVariant, lane = 1, z = -8) {
      spawnObstacle(kindForVariant(variant), lane, variant, z);
    },
    clearObstacles() {
      for (const o of obstacles) {
        scene.remove(o.mesh);
        disposeProp(o.mesh);
      }
      obstacles.length = 0;
    },
    scene,
    camera,
    renderer,
    setLane(lane: number) {
      player.lane = Math.max(0, Math.min(2, lane));
    },
    grantChakras(n: number) {
      meter = Math.min(CHAKRA_GOAL, meter + n);
      updateHud();
    },
    activateSlip,
  };
}

updateHud();
requestAnimationFrame(frame);
