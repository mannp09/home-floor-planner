// The 3D view: one house, one sun, and a camera that can look down on the plan, circle
// the model, or stand in a room. It draws what it is told and decides nothing.

import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene,
  ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer,
} from '../../vendor/three/three.module.min.js';
import { EYE } from '../core/walk.js';
import { HEAD } from '../core/units.js';
import { footprint, roomAt, thickness, wallOf, wallsOf } from '../core/walls.js';
import { Furniture } from './scene/furniture.js';
import { House } from './scene/house.js';
import { shared } from './scene/light.js';

const LENS = 26;
const WIDE_LENS = 66;
const MODEL = { turn: 0.5, tilt: 0.72 };
const HOUSE = { turn: 0.55, tilt: 0.36 };
const DOWN = Math.PI / 2;
export const EDGE = 40; // pixels around the plan for its dimensions
const smooth = (low, high, value) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const half = Math.tan((LENS * Math.PI) / 360);

export class Stage {
  constructor(canvas, { still, onFrame }) {
    Object.assign(this, { canvas, still, onFrame, view: 'plan', cutGoal: 0, cut: 0, inWalk: 0, visible: true, free: null });
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene = new Scene();
    this.scene.background = new Color('#000');
    this.scene.environment = softRoom(this.renderer);
    this.camera = new PerspectiveCamera(LENS, 1, 0.2, 900);
    this.sun = new DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(matchMedia('(max-width: 734px)').matches ? 2048 : 4096);
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 2.4;
    this.sky = new HemisphereLight('#dfeaff', '#cfc6b8', 1);
    this.scene.add(this.sun, this.sun.target, this.sky);
    this.house = new House();
    this.furniture = new Furniture();
    this.ground = makeGround();
    this.dome = makeDome();
    this.halo = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: '#2997ff', transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false }));
    this.halo.visible = false;
    this.halo.renderOrder = 5;
    this.scene.add(this.house.group, this.furniture.group, this.ground.group, this.dome, this.halo);

    this.now = { x: 20, z: 13, dist: 110, turn: 0, tilt: DOWN, mx: 0, my: 0 };
    this.goal = { ...this.now };
    this.zoom = 1;
    this.pan = { x: 0, z: 0 };
    this.look = { ...MODEL };
    this.walker = { x: 0, y: 0, yaw: 0, pitch: 0 };
    this.roofLift = 1;

    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.wake();
    }).observe(canvas);
    document.addEventListener('visibilitychange', () => this.wake());
    this.resize();
  }

  // -------------------------------------------------------------------- house

  setPlan(plan) {
    this.plan = plan;
    this.house.build(plan);
    this.furniture.sync(plan, this.house.light, (item) => roomAt(plan.rooms, item.x, item.y));
    const xs = plan.rooms.flatMap(({ x, w }) => [x / 12, (x + w) / 12]);
    const zs = plan.rooms.flatMap(({ y, h }) => [y / 12, (y + h) / 12]);
    this.bounds = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    this.placeSun();
    this.wake(true);
  }

  /** @param sun direction to the sun on the page  @param altitude in degrees */
  setSun(sun, altitude) {
    this.toSun = sun;
    const day = smooth(-7, 14, altitude);
    const low = smooth(0, 34, altitude);
    this.sun.intensity = 4.1 * smooth(-0.6, 9, altitude);
    this.sun.color.set('#ff8f45').lerp(new Color('#fff3e0'), low);
    this.sky.intensity = 0.26 + 2 * day;
    this.sky.color.set('#43557f').lerp(new Color('#e4edff'), day);
    this.scene.environmentIntensity = 0.04 + 0.3 * day;
    this.lamp = 1.55 * (1 - smooth(-3, 7, altitude));
    shared.uLamp.value = this.lamp;
    this.dome.material.uniforms.uDay.value = day;
    this.dome.material.uniforms.uLow.value = smooth(-9, 0, altitude) * (1 - smooth(4, 22, altitude));
    this.dome.material.uniforms.uSun.value.set(sun.x, sun.z, sun.y);
    this.placeSun();
    this.wake(true);
  }

  placeSun() {
    if (!this.bounds || !this.toSun) return;
    const { x0, x1, z0, z1 } = this.bounds;
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const reach = Math.hypot(x1 - x0, z1 - z0) / 2 + 9;
    const { camera } = this.sun.shadow;
    this.sun.target.position.set(x, 4, z);
    this.sun.position.set(x + this.toSun.x * 180, 4 + this.toSun.z * 180, z + this.toSun.y * 180);
    this.sun.target.updateMatrixWorld();
    Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 60, far: 320 });
    camera.updateProjectionMatrix();
    this.sun.castShadow = this.toSun.z > 0.01;
    this.ground.group.position.set(x, 0, z);
  }

  /** Put a blue glow on a wall, an opening or a room. */
  glow(selected) {
    const { halo, plan } = this;
    this.furniture.mark(new Set(selected?.type === 'item' ? [selected.id] : []), '#2997ff');
    halo.visible = false;
    let box = null;
    if (selected?.type === 'wall') box = { ...footprint(selected.wall), z0: 0, z1: this.cutGoal * 12 };
    if (selected?.type === 'room') {
      const { x, y, w, h } = plan.rooms.find(({ id }) => id === selected.id);
      box = { x0: x, x1: x + w, y0: y, y1: y + h, z0: 0, z1: 0.8 };
    }
    if (selected?.type === 'opening') {
      const one = plan.openings.find(({ id }) => id === selected.id);
      const deep = thickness(wallOf(wallsOf(plan.rooms), one)) / 2 + 1;
      const wide = one.width / 2;
      box = { ...(one.axis === 'v' ? { x0: one.c - deep, x1: one.c + deep, y0: one.at - wide, y1: one.at + wide } : { x0: one.at - wide, x1: one.at + wide, y0: one.c - deep, y1: one.c + deep }), z0: one.sill, z1: HEAD };
    }
    if (box) {
      const tall = Math.min(box.z1, this.cutGoal * 12);
      if (tall > box.z0) {
        const grow = 0.6;
        halo.position.set((box.x0 + box.x1) / 24, (box.z0 + tall) / 24, (box.y0 + box.y1) / 24);
        halo.scale.set((box.x1 - box.x0 + grow) / 12, (tall - box.z0 + grow) / 12, (box.y1 - box.y0 + grow) / 12);
        halo.visible = this.view === 'model';
      }
    }
    this.wake();
  }

  // -------------------------------------------------------------------- views

  /** @param view 'plan', 'model', 'house' or 'walk' */
  show(view, { cut, jump = false } = {}) {
    const from = this.view;
    this.view = view;
    if (from !== view) {
      this.zoom = 1;
      this.pan = { x: 0, z: 0 };
      if (view === 'model') this.look = { ...MODEL };
      if (view === 'house') this.look = { ...HOUSE };
    }
    this.cutGoal = { plan: 0, model: cut ?? 4, house: 9.01, walk: 9.01 }[view];
    this.frame(jump || this.still);
  }

  /** The part of the stage no panel covers, in pixels. */
  setFree(rect, jump = true) {
    if (JSON.stringify(rect) === JSON.stringify(this.free)) return;
    this.free = rect;
    this.frame(jump);
  }

  /** Aim so that the house fills the free part of the stage. */
  frame(jump = false) {
    if (!this.bounds || !this.size) return;
    const { x0, x1, z0, z1 } = this.bounds;
    const { width, height } = this.size;
    const room = this.free ?? { left: 0, top: 0, width, height };
    const flat = this.view === 'plan';
    const { turn, tilt } = flat ? { turn: 0, tilt: DOWN } : this.look;
    const [w, d] = [x1 - x0, z1 - z0];
    const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
    const tall = this.view === 'house' ? 16 : 5;
    const wide = flat ? w : (w * c + d * s) * 1.12 + 2;
    const high = flat ? d : ((w * s + d * c) * Math.sin(tilt) + tall * Math.cos(tilt)) * 1.12 + 2;
    const edge = flat ? 2 * EDGE : 0; // the dimension lines keep their size on the screen
    const scale = Math.min((room.width - edge) / wide, (room.height - edge) / high) * this.zoom;
    this.goal = { mx: room.left + room.width / 2, my: room.top + room.height / 2, x: (x0 + x1) / 2 + this.pan.x, z: (z0 + z1) / 2 + this.pan.z, dist: height / 2 / (scale * half), turn, tilt };
    if (jump) this.now = { ...this.goal };
    this.wake();
  }

  orbit(dx, dy) {
    this.look.turn -= dx * 0.0062;
    this.look.tilt = Math.min(1.5, Math.max(0.12, this.look.tilt + dy * 0.005));
    this.frame();
  }

  slide(dx, dy) {
    const perFoot = this.size.height / 2 / (this.now.dist * half);
    const [c, s] = [Math.cos(this.now.turn), Math.sin(this.now.turn)];
    const up = dy / Math.max(0.35, Math.sin(this.now.tilt));
    this.pan.x -= (dx * c + up * s) / perFoot;
    this.pan.z -= (-dx * s + up * c) / perFoot;
    const { x0, x1, z0, z1 } = this.bounds;
    this.pan.x = Math.min((x1 - x0) / 2, Math.max((x0 - x1) / 2, this.pan.x));
    this.pan.z = Math.min((z1 - z0) / 2, Math.max((z0 - z1) / 2, this.pan.z));
    this.frame(true);
  }

  zoomBy(factor, jump = false) {
    this.zoom = Math.min(6, Math.max(0.5, this.zoom * factor));
    this.frame(jump);
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas.parentElement;
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.size = { width, height };
    this.camera.aspect = width / height;
    this.frame(true);
  }

  // --------------------------------------------------------------- positions

  /** The view box, in inches, that makes a flat drawing land exactly on the model. */
  get box() {
    const { width, height } = this.size;
    const { x, z, dist, mx, my } = this.now;
    const scale = height / 2 / (dist * half) / 12;
    return { x: x * 12 - mx / scale, y: z * 12 - my / scale, width: width / scale, height: height / scale, scale };
  }

  /** A ray through a point of the stage, in inches on the page. */
  ray(px, py) {
    const { width, height } = this.size;
    const from = new Vector3().setFromMatrixPosition(this.camera.matrixWorld);
    const to = new Vector3((px / width) * 2 - 1, 1 - (py / height) * 2, 0.5).unproject(this.camera).sub(from).normalize();
    return { x: from.x * 12, y: from.z * 12, z: from.y * 12, dx: to.x, dy: to.z, dz: to.y };
  }

  // -------------------------------------------------------------------- frames

  wake(shadows = false) {
    if (shadows) this.renderer.shadowMap.needsUpdate = true;
    if (this.waiting || !this.visible || document.hidden) return;
    this.waiting = requestAnimationFrame((time) => {
      this.waiting = null;
      const seconds = Math.min(0.05, (time - (this.last ?? time)) / 1000 || 1 / 60);
      this.last = time;
      const busy = this.tick(seconds);
      if (busy) this.wake();
      else this.last = null;
    });
  }

  tick(seconds) {
    const { now, goal } = this;
    let busy = this.onFrame?.(seconds) ?? false;
    const pull = this.still ? 1 : 1 - Math.exp(-6 * seconds);
    const ease = (from, to, rate = pull) => {
      if (Math.abs(to - from) < 0.0006) return to;
      busy = true;
      return from + (to - from) * rate;
    };
    const around = Math.round((now.turn - goal.turn) / (2 * Math.PI)) * 2 * Math.PI;
    now.turn -= around;
    for (const key of ['x', 'z', 'dist', 'turn', 'tilt', 'mx', 'my']) now[key] = ease(now[key], goal[key]);
    this.cut = ease(this.cut, this.cutGoal);
    this.inWalk = ease(this.inWalk, this.view === 'walk' ? 1 : 0, this.still ? 1 : 1 - Math.exp(-4.4 * seconds));
    this.roofLift = ease(this.roofLift, this.view === 'house' ? 0 : 1);
    if (this.view === 'walk' && this.inWalk > 0.985) this.inWalk = 1;

    shared.uCut.value = this.cut;
    const { ceilings, roof } = this.house.parts;
    ceilings.visible = this.view === 'walk' && this.inWalk > 0.55;
    roof.visible = this.roofLift < 0.97 && this.view !== 'walk';
    roof.position.y = this.roofLift * this.roofLift * 26;
    this.furniture.group.scale.y = Math.max(0.001, smooth(0, 2.4, this.cut));
    const outdoors = this.view === 'walk' && this.inWalk > 0.55;
    this.dome.visible = outdoors;
    this.ground.look(outdoors, this.toSun?.z ?? 1);
    this.aim();
    this.renderer.render(this.scene, this.camera);
    return busy;
  }

  aim() {
    const { camera, now, walker, inWalk } = this;
    const { width, height } = this.size;
    const mix = inWalk * inWalk * (3 - 2 * inWalk);
    const back = new Vector3(Math.sin(now.turn) * Math.cos(now.tilt), Math.sin(now.tilt), Math.cos(now.turn) * Math.cos(now.tilt));
    const right = new Vector3(Math.cos(now.turn), 0, -Math.sin(now.turn));
    const spin = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, new Vector3().crossVectors(back, right), back));
    const place = new Vector3(now.x, 0, now.z).addScaledVector(back, now.dist);
    if (mix > 0) {
      const [cy, sy, cp, sp] = [Math.cos(walker.yaw), Math.sin(walker.yaw), Math.cos(walker.pitch), Math.sin(walker.pitch)];
      const behind = new Vector3(sy * cp, -sp, cy * cp);
      const side = new Vector3(cy, 0, -sy);
      const own = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, new Vector3().crossVectors(behind, side), behind));
      spin.slerp(own, mix);
      place.lerp(new Vector3(walker.x / 12, EYE / 12, walker.y / 12), mix);
    }
    camera.position.copy(place);
    camera.quaternion.copy(spin);
    // A tall screen needs a taller lens to see the same width of a room.
    const tall = Math.min(92, WIDE_LENS + Math.max(0, 1.1 - camera.aspect) * 34);
    camera.fov = LENS + (tall - LENS) * mix;
    camera.near = 0.2 + (1 - mix) * 4;
    camera.setViewOffset(width, height, (width / 2 - now.mx) * (1 - mix), (height / 2 - now.my) * (1 - mix), width, height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}

/** Three soft lights in a dark room, for the glass and the steel to reflect. */
function softRoom(renderer) {
  const room = new Scene();
  for (const [w, h, power, place] of [[10, 6, 6, [-7, 8, 7]], [5, 12, 3, [11, 3, 4]], [16, 5, 3, [0, 11, -4]], [40, 40, 0.5, [0, 14, 0]]]) {
    const light = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color().setScalar(power), side: 2 }));
    light.position.set(...place);
    light.lookAt(0, 0, 0);
    room.add(light);
  }
  const maker = new PMREMGenerator(renderer);
  const { texture } = maker.fromScene(room, 0.04);
  maker.dispose();
  return texture;
}

/** A dark table under the model, or a lawn when you are standing in the house. */
function makeGround() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext('2d');
  const fade = pen.createRadialGradient(256, 256, 0, 256, 256, 256);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.42, '#b0b0b0');
  fade.addColorStop(1, '#000');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 512, 512);
  const table = new Mesh(new PlaneGeometry(170, 170), new MeshStandardMaterial({ color: '#2b2c2f', roughness: 0.9, transparent: true, alphaMap: new CanvasTexture(canvas) }));
  const lawn = new Mesh(new PlaneGeometry(1400, 1400), new MeshStandardMaterial({ color: '#66734b', roughness: 1 }));
  const group = new Group();
  for (const mesh of [table, lawn]) {
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = -0.04;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return {
    group,
    look(outdoors) {
      table.visible = !outdoors;
      lawn.visible = outdoors;
    },
  };
}

function makeDome() {
  const dome = new Mesh(new SphereGeometry(700, 32, 16), new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { uDay: { value: 1 }, uLow: { value: 0 }, uSun: { value: new Vector3(0, 1, 0) } },
    vertexShader: 'varying vec3 vWay; void main() { vWay = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vWay;
      uniform float uDay;
      uniform float uLow;
      uniform vec3 uSun;
      void main() {
        float up = clamp(vWay.y, 0.0, 1.0);
        vec3 day = mix(vec3(0.72, 0.84, 0.94), vec3(0.22, 0.46, 0.78), pow(up, 0.55));
        vec3 night = mix(vec3(0.035, 0.05, 0.1), vec3(0.008, 0.012, 0.03), pow(up, 0.5));
        vec3 color = mix(night, day, uDay);
        float near = max(dot(normalize(vWay), normalize(uSun)), 0.0);
        color = mix(color, vec3(1.0, 0.48, 0.2), uLow * (0.25 + 0.75 * pow(near, 5.0)) * pow(1.0 - up, 3.0));
        color += vec3(1.0, 0.85, 0.6) * (pow(near, 900.0) * 3.0 + pow(near, 40.0) * 0.18) * smoothstep(-0.02, 0.04, uSun.y);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  dome.visible = false;
  return dome;
}
