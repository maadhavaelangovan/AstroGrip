import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  CONFIG,
  EXTRA_MOONS,
  PLANETS,
  PLANET_BY_ID,
  type CelestialBodyData,
  type ScaleMode,
} from '../config/astroConfig';
import { PlanetFactory } from './PlanetFactory';
import { CameraController } from './CameraController';

interface BodyNode {
  data: CelestialBodyData;
  orbitGroup: THREE.Group;
  tiltGroup: THREE.Group;
  spinMesh: THREE.Mesh;
  cloudMesh?: THREE.Mesh;
  hitMesh: THREE.Mesh;
  ringMesh?: THREE.Mesh;
  orbitLine?: THREE.LineLoop;
  orbitMaterial?: THREE.ShaderMaterial;
  labelObject: CSS2DObject;
  labelEl: HTMLDivElement;
  angleRad: number;
}

interface ExtraMoonNode {
  parentId: string;
  orbitPivot: THREE.Group;
  mesh: THREE.Mesh;
  labelObject: CSS2DObject;
  labelEl: HTMLDivElement;
  distance: number;
  orbitalPeriodDays: number;
  angleRad: number;
  showOnlyWhenFocused: boolean;
}

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _worldPos = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();
const _asteroidColor = new THREE.Color();

export interface SceneToggles {
  showOrbits: boolean;
  showLabels: boolean;
  showMoons: boolean;
  showAsteroidBelt: boolean;
  showPluto: boolean;
  scaleMode: ScaleMode;
  enableBloom: boolean;
  reduceMotion: boolean;
}

export class SceneManager {
  private container: HTMLElement;
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public cameraController: CameraController;
  private labelRenderer: CSS2DRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private planetFactory: PlanetFactory;
  private isSoftwareGl: boolean;

  private bodies = new Map<string, BodyNode>();
  private extraMoons: ExtraMoonNode[] = [];
  private clickableMeshes: THREE.Mesh[] = [];
  private orbitLines: THREE.LineLoop[] = [];
  private starPoints: THREE.Points | null = null;
  private starMaterial: THREE.ShaderMaterial | null = null;
  private nebulaDome: THREE.Mesh | null = null;
  private shootingStars: Array<{
    line: THREE.Line;
    dir: THREE.Vector3;
    speed: number;
    life: number;
    maxLife: number;
    cooldown: number;
    active: boolean;
  }> = [];
  private asteroidBeltMesh: THREE.InstancedMesh | null = null;
  private asteroidOrbits: Array<{
    radius: number;
    angle: number;
    yOffset: number;
    speed: number;
    rotX: number;
    rotY: number;
    scale: THREE.Vector3;
  }> = [];
  private sunMaterial: THREE.ShaderMaterial | null = null;
  private sunCoronaSprite: THREE.Sprite | null = null;
  private envTexture: THREE.Texture | null = null;

  private toggles: SceneToggles = {
    showOrbits: true,
    showLabels: true,
    showMoons: true,
    showAsteroidBelt: true,
    showPluto: false,
    scaleMode: 'explorer',
    enableBloom: true,
    reduceMotion: false,
  };

  private timeSpeedMultiplier = 1;
  private selectedBodyId: string | null = null;
  private hoveredBodyId: string | null = null;
  private rafId: number | null = null;
  private timeoutId: number | null = null;
  private clock = new THREE.Clock();
  private isDisposed = false;
  private isPausedByVisibility = false;

  // FPS & auto-quality monitoring
  private fpsFrames = 0;
  private lastFpsTick = performance.now();
  public currentRenderFps = 60;
  private lowFpsAccumSec = 0;
  private autoQualityTriggered = false;

  private onTelemetryCallback?: (telemetry: {
    renderFps: number;
    magnificationPct: number;
    azimuthDeg: number;
    elevationDeg: number;
  }) => void;
  private onQualityFallbackCallback?: () => void;
  private onContextLostCallback?: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    options?: {
      initialToggles?: Partial<SceneToggles>;
      onTelemetry?: (telemetry: {
        renderFps: number;
        magnificationPct: number;
        azimuthDeg: number;
        elevationDeg: number;
      }) => void;
      onQualityFallback?: () => void;
      onContextLost?: (lost: boolean) => void;
    }
  ) {
    this.container = container;
    if (options?.initialToggles) {
      this.toggles = { ...this.toggles, ...options.initialToggles };
    }
    this.onTelemetryCallback = options?.onTelemetry;
    this.onQualityFallbackCallback = options?.onQualityFallback;
    this.onContextLostCallback = options?.onContextLost;

    // Detect software WebGL (SwiftShader / llvmpipe / WARP) for rendering-cost adaptation
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#05070c');

    this.camera = new THREE.PerspectiveCamera(
      CONFIG.camera.fov,
      width / height,
      CONFIG.camera.near,
      CONFIG.camera.far
    );
    this.cameraController = new CameraController(this.camera);
    this.cameraController.setReduceMotion(this.toggles.reduceMotion);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // WebGL context loss/restore listeners
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    // Studio RoomEnvironment reflection map for realistic subtle planet sheen
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // CSS2D Label Renderer
    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(width, height);
    this.labelRenderer.domElement.style.position = 'absolute';
    this.labelRenderer.domElement.style.top = '0';
    this.labelRenderer.domElement.style.left = '0';
    this.labelRenderer.domElement.style.pointerEvents = 'none';
    container.appendChild(this.labelRenderer.domElement);

    // Post-processing (EffectComposer + UnrealBloomPass)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        CONFIG.scene.bloomStrength,
        CONFIG.scene.bloomRadius,
        CONFIG.scene.bloomThreshold
      );
      this.composer.addPass(this.bloomPass);
    }

    this.planetFactory = new PlanetFactory(
      this.renderer.capabilities.getMaxAnisotropy()
    );

    this.setupLighting();
    this.buildNebulaDome();
    this.buildStarfield(CONFIG.scene.starCountHigh);
    this.buildShootingStars();
    this.buildSolarSystem();
    this.buildAsteroidBelt(CONFIG.scene.asteroidCountHigh);
    this.applyToggles(this.toggles);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.startLoop();
  }

  static isWebGLSupported(): boolean {
    try {
      const canvas = document.createElement('canvas');
      return !!(
        window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
      );
    } catch {
      return false;
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLostCallback?.(true);
  };

  private handleContextRestored = (): void => {
    this.onContextLostCallback?.(false);
  };

  private handleVisibilityChange = (): void => {
    this.isPausedByVisibility = document.hidden;
    if (!document.hidden) {
      this.clock.getDelta();
    }
  };

  private setupLighting(): void {
    // Main point light inside the Sun
    const sunLight = new THREE.PointLight('#fff6e5', 3.4, 0, 0.25);
    sunLight.position.set(0, 0, 0);
    this.scene.add(sunLight);

    // Subtle cool hemisphere fill so night sides of planets remain softly legible
    const hemi = new THREE.HemisphereLight('#3b517a', '#0c111f', 0.42);
    this.scene.add(hemi);
  }

  private buildNebulaDome(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Paint a subtle tilted Milky Way dust band across the sky dome
    ctx.save();
    ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
    ctx.rotate(-0.28);

    const bandGrad = ctx.createLinearGradient(0, -140, 0, 140);
    bandGrad.addColorStop(0.0, 'rgba(15, 23, 42, 0)');
    bandGrad.addColorStop(0.35, 'rgba(30, 41, 82, 0.14)');
    bandGrad.addColorStop(0.5, 'rgba(56, 48, 92, 0.18)');
    bandGrad.addColorStop(0.65, 'rgba(30, 41, 82, 0.13)');
    bandGrad.addColorStop(1.0, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(-canvas.width, -140, canvas.width * 2, 280);

    // Warm galactic core glow & cool cosmic dust pockets
    const puffs = [
      { x: -160, y: 8, r: 190, c: 'rgba(180, 120, 65, 0.08)' },
      { x: 140, y: -12, r: 210, c: 'rgba(56, 110, 190, 0.08)' },
      { x: 20, y: 15, r: 150, c: 'rgba(120, 80, 160, 0.07)' },
      { x: -340, y: -20, r: 160, c: 'rgba(45, 95, 165, 0.06)' },
    ];
    for (const p of puffs) {
      const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.r);
      g.addColorStop(0, p.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.SphereGeometry(1650, 32, 20);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.nebulaDome = new THREE.Mesh(geo, mat);
    this.scene.add(this.nebulaDome);
  }

  private buildShootingStars(): void {
    for (let i = 0; i < 3; i++) {
      const pts = [new THREE.Vector3(0, 0, -18), new THREE.Vector3(0, 0, 0)];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: '#fef3c7',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      this.scene.add(line);
      this.shootingStars.push({
        line,
        dir: new THREE.Vector3(1, -0.3, 0.4).normalize(),
        speed: 190,
        life: 0,
        maxLife: 1.1,
        cooldown: 2.5 + i * 4.2,
        active: false,
      });
    }
  }

  private buildStarfield(count: number): void {
    if (this.starPoints) {
      this.starPoints.geometry.dispose();
      (this.starPoints.material as THREE.Material).dispose();
      this.scene.remove(this.starPoints);
    }

    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);

    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#dbeafe'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#fed7aa'),
      new THREE.Color('#e0e7ff'),
    ];

    for (let i = 0; i < count; i++) {
      const r = 480 + Math.random() * 900;
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const sinPhi = Math.sqrt(1 - u * u);

      positions[i * 3] = r * sinPhi * Math.cos(theta);
      positions[i * 3 + 1] = r * u;
      positions[i * 3 + 2] = r * sinPhi * Math.sin(theta);

      const c = palette[Math.floor(Math.random() * palette.length)];
      const brightness = 0.5 + Math.random() * 0.5;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;

      phases[i] = Math.random() * Math.PI * 2;
      sizes[i] = 1.6 + Math.pow(Math.random(), 2.2) * 3.8;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uReduceMotion: { value: this.toggles.reduceMotion ? 1.0 : 0.0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uReduceMotion;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = aColor;
          float twinkle = mix(0.72 + 0.28 * sin(uTime * 1.9 + aPhase), 0.92, uReduceMotion);
          vAlpha = twinkle;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / -mvPosition.z), 1.2, 8.5);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c);
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(vColor, glow * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.starMaterial = mat;
    this.starPoints = new THREE.Points(geo, mat);
    this.scene.add(this.starPoints);
  }

  private createOrbitCircle(
    radius: number,
    color = '#64748b',
    baseOpacity = 0.08,
    trailOpacity = 0.85
  ): { line: THREE.LineLoop; material: THREE.ShaderMaterial } {
    const segments = 256;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uPlanetAngle: { value: 0 },
        uBaseOpacity: { value: baseOpacity },
        uTrailOpacity: { value: trailOpacity },
        uTrailLength: { value: Math.PI * 1.35 },
        uBoost: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uPlanetAngle;
        uniform float uBaseOpacity;
        uniform float uTrailOpacity;
        uniform float uTrailLength;
        uniform float uBoost;
        varying vec3 vLocalPos;

        const float TWO_PI = 6.28318530718;

        void main() {
          float vertexAngle = atan(vLocalPos.z, vLocalPos.x);
          // Positive angular distance trailing behind the moving planet
          float behind = mod(uPlanetAngle - vertexAngle, TWO_PI);

          // Smooth falloff behind the planet, zero ahead of it
          float rawTrail = 1.0 - smoothstep(0.0, uTrailLength, behind);
          float trail = pow(rawTrail, 1.75);

          // Subtle luminous core near the planet's current position
          float headGlow = pow(rawTrail, 5.0);
          vec3 glowColor = mix(uColor, vec3(1.0, 0.97, 0.9), headGlow * 0.45);
          vec3 finalRgb = glowColor * (0.65 + 1.15 * headGlow) * uBoost;

          float alpha = clamp((uBaseOpacity + trail * uTrailOpacity) * uBoost, 0.0, 1.0);
          gl_FragColor = vec4(finalRgb, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return { line: new THREE.LineLoop(geo, mat), material: mat };
  }

  private makeLabel(text: string, isMoon = false): { obj: CSS2DObject; el: HTMLDivElement } {
    const el = document.createElement('div');
    el.className = isMoon ? 'planet-label planet-label--moon' : 'planet-label';
    el.textContent = text;
    const obj = new CSS2DObject(el);
    return { obj, el };
  }

  private buildSolarSystem(): void {
    // 1. Sun
    const sunData = PLANET_BY_ID.get('sun')!;
    const sunOrbit = new THREE.Group();
    const { group: sunGroup, surfaceMesh, sunMaterial, coronaSprite } =
      this.planetFactory.createSunGroup(sunData);
    this.sunMaterial = sunMaterial;
    this.sunCoronaSprite = coronaSprite;
    sunOrbit.add(sunGroup);
    this.scene.add(sunOrbit);

    const sunHit = new THREE.Mesh(
      new THREE.SphereGeometry(sunData.explorerRadius * 1.15, 16, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    sunHit.userData.bodyId = sunData.id;
    sunGroup.add(sunHit);
    this.clickableMeshes.push(sunHit);

    const sunLabel = this.makeLabel('Sun');
    sunLabel.obj.position.set(0, sunData.explorerRadius + 1.2, 0);
    sunGroup.add(sunLabel.obj);

    this.bodies.set(sunData.id, {
      data: sunData,
      orbitGroup: sunOrbit,
      tiltGroup: sunGroup,
      spinMesh: surfaceMesh,
      hitMesh: sunHit,
      labelObject: sunLabel.obj,
      labelEl: sunLabel.el,
      angleRad: 0,
    });

    // 2. Planets & Pluto & Earth's Moon
    for (const data of PLANETS) {
      if (data.id === 'sun') continue;

      const orbitGroup = new THREE.Group();
      orbitGroup.rotation.x = THREE.MathUtils.degToRad(data.orbitInclinationDeg * 0.6);

      const { tiltGroup, spinMesh, cloudMesh, ringMesh } =
        this.planetFactory.createPlanetGroup(data);

      // Hit sphere slightly larger than visible body for forgiving gesture pointing
      const hitGeo = new THREE.SphereGeometry(1, 14, 12);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData.bodyId = data.id;
      tiltGroup.add(hitMesh);
      this.clickableMeshes.push(hitMesh);

      const label = this.makeLabel(data.name, data.category === 'moon');
      tiltGroup.add(label.obj);

      const { line: orbitLine, material: orbitMaterial } = this.createOrbitCircle(
        data.explorerDistance,
        data.summaryColor,
        data.category === 'moon' ? 0.04 : 0.07,
        data.category === 'moon' ? 0.65 : 0.88
      );
      orbitMaterial.uniforms.uPlanetAngle.value = data.initialAngleRad;
      this.orbitLines.push(orbitLine);
      orbitGroup.add(orbitLine);
      orbitGroup.add(tiltGroup);

      if (data.parentId && this.bodies.has(data.parentId)) {
        const parentNode = this.bodies.get(data.parentId)!;
        parentNode.tiltGroup.add(orbitGroup);
      } else {
        this.scene.add(orbitGroup);
      }

      this.bodies.set(data.id, {
        data,
        orbitGroup,
        tiltGroup,
        spinMesh,
        cloudMesh,
        hitMesh,
        ringMesh,
        orbitLine,
        orbitMaterial,
        labelObject: label.obj,
        labelEl: label.el,
        angleRad: data.initialAngleRad,
      });
    }

    // 3. Extra Moons (Mars's Phobos/Deimos, Jupiter's 4 Galilean moons)
    for (const m of EXTRA_MOONS) {
      const parent = this.bodies.get(m.parentId);
      if (!parent) continue;

      const pivot = new THREE.Group();
      const geo = new THREE.SphereGeometry(m.radius, 18, 14);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(m.color),
        roughness: 0.88,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const label = this.makeLabel(m.name, true);
      label.obj.position.set(0, m.radius + 0.35, 0);
      mesh.add(label.obj);

      pivot.add(mesh);
      parent.tiltGroup.add(pivot);

      this.extraMoons.push({
        parentId: m.parentId,
        orbitPivot: pivot,
        mesh,
        labelObject: label.obj,
        labelEl: label.el,
        distance: m.distance,
        orbitalPeriodDays: m.orbitalPeriodDays,
        angleRad: Math.random() * Math.PI * 2,
        showOnlyWhenFocused: !!m.showOnlyWhenFocused,
      });
    }

    this.applyScaleMode(this.toggles.scaleMode);
  }

  private buildAsteroidBelt(count: number): void {
    if (this.asteroidBeltMesh) {
      this.scene.remove(this.asteroidBeltMesh);
      this.asteroidBeltMesh.dispose();
    }

    const mesh = this.planetFactory.createAsteroidBeltMesh(count);
    this.asteroidOrbits = [];
    const inner = CONFIG.scene.asteroidBeltInnerRadius;
    const outer = CONFIG.scene.asteroidBeltOuterRadius;

    for (let i = 0; i < count; i++) {
      const radius = inner + Math.random() * (outer - inner);
      const angle = Math.random() * Math.PI * 2;
      const yOffset = (Math.random() - 0.5) * 1.8;
      const speed = 0.015 + Math.random() * 0.025;
      const baseScale = 0.55 + Math.random() * 1.15;
      const scale = new THREE.Vector3(
        baseScale * (0.7 + Math.random() * 0.6),
        baseScale * (0.6 + Math.random() * 0.7),
        baseScale * (0.7 + Math.random() * 0.6)
      );

      this.asteroidOrbits.push({
        radius,
        angle,
        yOffset,
        speed,
        rotX: Math.random() * Math.PI,
        rotY: Math.random() * Math.PI,
        scale,
      });

      _dummyObj.position.set(
        Math.cos(angle) * radius,
        yOffset,
        Math.sin(angle) * radius
      );
      _dummyObj.rotation.set(
        this.asteroidOrbits[i].rotX,
        this.asteroidOrbits[i].rotY,
        0
      );
      _dummyObj.scale.copy(scale);
      _dummyObj.updateMatrix();
      mesh.setMatrixAt(i, _dummyObj.matrix);

      const shade = 0.65 + Math.random() * 0.45;
      _asteroidColor.setRGB(shade * 0.78, shade * 0.73, shade * 0.68);
      mesh.setColorAt(i, _asteroidColor);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.frustumCulled = false;

    this.asteroidBeltMesh = mesh;
    this.scene.add(mesh);
  }

  private getEffectiveRadius(data: CelestialBodyData, mode: ScaleMode): number {
    if (data.id === 'sun') {
      // Sun cannot be 109x Earth in scene without swallowing inner planets; keep balanced cap
      return mode === 'explorer' ? data.explorerRadius : 4.2;
    }
    if (mode === 'explorer') {
      return data.explorerRadius;
    }
    // True-size proportional planet radii (Earth = 0.65 units)
    return (data.trueRadiusKm / 6371) * CONFIG.scene.trueSizeEarthRadius;
  }

  private getEffectiveDistance(data: CelestialBodyData, mode: ScaleMode): number {
    if (data.id === 'sun') return 0;
    if (data.id === 'moon') {
      return mode === 'explorer' ? data.explorerDistance : 1.75;
    }
    if (mode === 'explorer') {
      return data.explorerDistance;
    }
    // In True-Size mode, adjust inner spacing around Sun + expand outer spacing so giant planets stay clear
    return 11.5 + Math.pow(data.trueDistanceAU, 0.72) * 14.5;
  }

  private applyScaleMode(mode: ScaleMode): void {
    for (const node of this.bodies.values()) {
      const r = this.getEffectiveRadius(node.data, mode);
      const d = this.getEffectiveDistance(node.data, mode);

      if (node.data.id === 'sun') {
        const scaleFactor = r / node.data.explorerRadius;
        node.tiltGroup.scale.setScalar(scaleFactor);
      } else {
        node.spinMesh.scale.setScalar(r);
        // Scale atmosphere/ring siblings proportionally
        node.tiltGroup.children.forEach((child) => {
          if (child === node.hitMesh) {
            const hitScale = Math.max(r * 1.55, 1.15);
            child.scale.setScalar(hitScale);
          } else if (child !== node.spinMesh && child !== node.labelObject) {
            child.scale.setScalar(r);
          }
        });
        node.labelObject.position.set(0, r * (node.data.hasRings ? 1.45 : 1.35) + 0.6, 0);

        if (node.orbitLine) {
          const baseDist = node.data.explorerDistance;
          const distScale = baseDist > 0 ? d / baseDist : 1;
          node.orbitLine.scale.set(distScale, 1, distScale);
        }
      }
    }
  }

  applyToggles(partial: Partial<SceneToggles>): void {
    const prevScaleMode = this.toggles.scaleMode;
    this.toggles = { ...this.toggles, ...partial };
    this.cameraController.setReduceMotion(this.toggles.reduceMotion);

    if (partial.scaleMode && partial.scaleMode !== prevScaleMode) {
      this.applyScaleMode(this.toggles.scaleMode);
    }

    for (const line of this.orbitLines) {
      line.visible = this.toggles.showOrbits;
    }

    if (this.asteroidBeltMesh) {
      this.asteroidBeltMesh.visible = this.toggles.showAsteroidBelt;
    }

    // Pluto visibility
    const plutoNode = this.bodies.get('pluto');
    if (plutoNode) {
      plutoNode.orbitGroup.visible = this.toggles.showPluto;
      plutoNode.labelEl.style.display =
        this.toggles.showPluto && this.toggles.showLabels ? 'block' : 'none';
    }

    // Moon visibility
    const earthMoon = this.bodies.get('moon');
    if (earthMoon) {
      earthMoon.orbitGroup.visible = this.toggles.showMoons;
      earthMoon.labelEl.style.display =
        this.toggles.showMoons && this.toggles.showLabels ? 'block' : 'none';
    }

    // General labels
    for (const node of this.bodies.values()) {
      if (node.data.id === 'pluto') continue;
      if (node.data.id === 'moon') continue;
      node.labelEl.style.display = this.toggles.showLabels ? 'block' : 'none';
    }
  }

  setTimeSpeed(multiplier: number): void {
    this.timeSpeedMultiplier = multiplier;
  }

  selectBody(bodyId: string | null): void {
    this.selectedBodyId = bodyId;
    for (const [id, node] of this.bodies.entries()) {
      if (id === bodyId) {
        node.labelEl.classList.add('planet-label--selected');
      } else {
        node.labelEl.classList.remove('planet-label--selected');
      }
    }

    if (!bodyId) {
      this.cameraController.focusOnBody(null);
      return;
    }

    const node = this.bodies.get(bodyId);
    if (!node) return;

    // Auto-enable Pluto or Moons if directly focused
    if (bodyId === 'pluto' && !this.toggles.showPluto) {
      this.applyToggles({ showPluto: true });
    }
    if (bodyId === 'moon' && !this.toggles.showMoons) {
      this.applyToggles({ showMoons: true });
    }

    const r = this.getEffectiveRadius(node.data, this.toggles.scaleMode);
    this.cameraController.focusOnBody(bodyId, r);
  }

  setHoveredBody(bodyId: string | null): void {
    this.hoveredBodyId = bodyId;
    for (const [id, node] of this.bodies.entries()) {
      if (id === bodyId || id === this.selectedBodyId) {
        node.labelEl.style.opacity = '1';
      } else {
        node.labelEl.style.opacity = '0.88';
      }
    }
  }

  /**
   * Raycasts normalized screen coordinates (0..1 top-left origin) against clickable celestial bodies.
   */
  raycastNormalizedScreen(normX: number, normY: number): { id: string; name: string } | null {
    _ndc.set(normX * 2 - 1, -(normY * 2 - 1));
    _raycaster.setFromCamera(_ndc, this.camera);

    const activeClickables = this.clickableMeshes.filter((mesh) => {
      const id = mesh.userData.bodyId as string;
      if (id === 'pluto' && !this.toggles.showPluto) return false;
      if (id === 'moon' && !this.toggles.showMoons) return false;
      return true;
    });

    const hits = _raycaster.intersectObjects(activeClickables, false);
    if (hits.length === 0) return null;

    const hitId = hits[0].object.userData.bodyId as string;
    const data = PLANET_BY_ID.get(hitId);
    return data ? { id: data.id, name: data.name } : null;
  }

  private updateSimulation(dt: number): void {
    const simDt = dt * this.timeSpeedMultiplier;

    for (const node of this.bodies.values()) {
      const { data } = node;
      // Orbital revolution
      if (data.orbitalPeriodDays > 0 && simDt !== 0) {
        const angularSpeed =
          CONFIG.scene.baseEarthOrbitSpeedRadPerSec * (365.25 / data.orbitalPeriodDays);
        node.angleRad += angularSpeed * simDt;
      }

      const dist = this.getEffectiveDistance(data, this.toggles.scaleMode);
      if (dist > 0) {
        node.tiltGroup.position.set(
          Math.cos(node.angleRad) * dist,
          0,
          Math.sin(node.angleRad) * dist
        );
      }

      if (node.orbitMaterial) {
        node.orbitMaterial.uniforms.uPlanetAngle.value = node.angleRad;
        const targetBoost = this.selectedBodyId === data.id ? 1.38 : 1.0;
        node.orbitMaterial.uniforms.uBoost.value = THREE.MathUtils.damp(
          node.orbitMaterial.uniforms.uBoost.value,
          targetBoost,
          8,
          dt
        );
      }

      // Axial spin (retrograde planets have negative rotationPeriodHours)
      if (data.rotationPeriodHours !== 0 && simDt !== 0) {
        const spinDir = data.rotationPeriodHours < 0 ? -1 : 1;
        const absHours = Math.abs(data.rotationPeriodHours);
        const spinRate =
          (24 / Math.max(8, absHours)) * (this.timeSpeedMultiplier > 10 ? 0.35 : 0.85);
        const deltaSpin = spinDir * spinRate * Math.min(dt * 3, simDt * 0.25);
        node.spinMesh.rotation.y += deltaSpin;
        if (node.cloudMesh) {
          node.cloudMesh.rotation.y += deltaSpin * 1.32;
        }
      }
    }

    // Update Jupiter's Galilean moons & Mars moons visibility & orbits
    const jupiterNode = this.bodies.get('jupiter');
    let jupiterDistToCam = 999;
    if (jupiterNode) {
      jupiterNode.tiltGroup.getWorldPosition(_worldPos);
      jupiterDistToCam = this.camera.position.distanceTo(_worldPos);
    }

    for (const m of this.extraMoons) {
      const showGalilean =
        this.toggles.showMoons &&
        (this.selectedBodyId === m.parentId ||
          (m.parentId === 'jupiter' && jupiterDistToCam < 24));
      const visible = m.showOnlyWhenFocused ? showGalilean : this.toggles.showMoons;
      m.orbitPivot.visible = visible;
      m.labelEl.style.display = visible && this.toggles.showLabels ? 'block' : 'none';

      if (visible) {
        if (simDt !== 0) {
          const speed =
            CONFIG.scene.baseEarthOrbitSpeedRadPerSec *
            (365.25 / Math.max(0.5, m.orbitalPeriodDays * 4));
          m.angleRad += speed * simDt;
        }
        const parentNode = this.bodies.get(m.parentId);
        const parentScale = parentNode
          ? this.getEffectiveRadius(parentNode.data, this.toggles.scaleMode) /
            parentNode.data.explorerRadius
          : 1;
        const r = m.distance * Math.max(0.75, parentScale);
        m.mesh.position.set(Math.cos(m.angleRad) * r, 0, Math.sin(m.angleRad) * r);
      }
    }

    // Animate asteroid belt slowly
    if (this.asteroidBeltMesh && this.toggles.showAsteroidBelt && simDt !== 0) {
      const beltDelta = Math.min(dt * 2, simDt * 0.04);
      for (let i = 0; i < this.asteroidOrbits.length; i++) {
        const a = this.asteroidOrbits[i];
        a.angle += a.speed * beltDelta;
        _dummyObj.position.set(
          Math.cos(a.angle) * a.radius,
          a.yOffset,
          Math.sin(a.angle) * a.radius
        );
        _dummyObj.rotation.set(a.rotX + a.angle * 2, a.rotY + a.angle, 0);
        _dummyObj.scale.copy(a.scale);
        _dummyObj.updateMatrix();
        this.asteroidBeltMesh.setMatrixAt(i, _dummyObj.matrix);
      }
      this.asteroidBeltMesh.instanceMatrix.needsUpdate = true;
    }

    // Subtle star twinkle, Sun plasma flow, corona pulse & shooting stars
    if (this.starMaterial) {
      this.starMaterial.uniforms.uReduceMotion.value = this.toggles.reduceMotion ? 1.0 : 0.0;
      if (!this.toggles.reduceMotion) {
        this.starMaterial.uniforms.uTime.value = this.clock.elapsedTime;
      }
    }

    if (!this.toggles.reduceMotion) {
      const elapsed = this.clock.elapsedTime;
      if (this.sunMaterial) {
        this.sunMaterial.uniforms.uTime.value = elapsed;
      }
      if (this.sunCoronaSprite) {
        const sunData = PLANET_BY_ID.get('sun')!;
        const baseCorona =
          this.getEffectiveRadius(sunData, this.toggles.scaleMode) * 4.5;
        const s = baseCorona * (1 + Math.sin(elapsed * 1.8) * 0.035);
        this.sunCoronaSprite.scale.set(s, s, 1);
      }

      // Update distant shooting stars
      for (const s of this.shootingStars) {
        const mat = s.line.material as THREE.LineBasicMaterial;
        if (!s.active) {
          s.cooldown -= dt;
          if (s.cooldown <= 0) {
            s.active = true;
            s.life = 0;
            s.maxLife = 0.8 + Math.random() * 0.55;
            const r = 340 + Math.random() * 220;
            const theta = Math.random() * Math.PI * 2;
            const y = (Math.random() - 0.35) * 260;
            s.line.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
            s.dir.set(
              (Math.random() - 0.5) * 2,
              -0.3 - Math.random() * 0.5,
              (Math.random() - 0.5) * 2
            ).normalize();
            s.line.lookAt(
              s.line.position.x + s.dir.x * 20,
              s.line.position.y + s.dir.y * 20,
              s.line.position.z + s.dir.z * 20
            );
            s.line.visible = true;
          }
        } else {
          s.life += dt;
          s.line.position.addScaledVector(s.dir, s.speed * dt);
          const progress = s.life / s.maxLife;
          mat.opacity = Math.sin(progress * Math.PI) * 0.65;
          if (s.life >= s.maxLife) {
            s.active = false;
            s.line.visible = false;
            mat.opacity = 0;
            s.cooldown = 4 + Math.random() * 8;
          }
        }
      }
    } else {
      for (const s of this.shootingStars) {
        s.active = false;
        s.line.visible = false;
      }
    }
  }

  private handleResize = (): void => {
    if (this.isDisposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.isDisposed) return;

      if (!this.isPausedByVisibility) {
        const dt = Math.min(0.05, this.clock.getDelta() || 0.016);
        this.updateSimulation(dt);

        // Track focused body live world position
        let focusPos: THREE.Vector3 | null = null;
        if (this.selectedBodyId) {
          const node = this.bodies.get(this.selectedBodyId);
          if (node) {
            node.tiltGroup.getWorldPosition(_worldPos);
            focusPos = _worldPos;
          }
        }
        this.cameraController.update(dt, focusPos);

        // Render 3D scene + bloom + CSS2D labels
        if (!this.isSoftwareGl && this.toggles.enableBloom && this.composer) {
          this.composer.render();
        } else {
          this.renderer.render(this.scene, this.camera);
        }
        this.labelRenderer.render(this.scene, this.camera);

        // FPS monitoring & auto-quality fallback
        this.fpsFrames++;
        const now = performance.now();
        if (now - this.lastFpsTick >= 500) {
          const elapsedSec = (now - this.lastFpsTick) / 1000;
          this.currentRenderFps = Math.round(this.fpsFrames / elapsedSec);
          this.fpsFrames = 0;
          this.lastFpsTick = now;

          const tel = this.cameraController.getTelemetry();
          this.onTelemetryCallback?.({
            renderFps: this.currentRenderFps,
            magnificationPct: tel.magnificationPct,
            azimuthDeg: tel.azimuthDeg,
            elevationDeg: tel.elevationDeg,
          });

          if (!this.isSoftwareGl && !this.autoQualityTriggered) {
            if (this.currentRenderFps < CONFIG.scene.lowFpsThreshold) {
              this.lowFpsAccumSec += elapsedSec;
              if (this.lowFpsAccumSec >= CONFIG.scene.lowFpsDurationSec) {
                this.autoQualityTriggered = true;
                this.toggles.enableBloom = false;
                this.buildStarfield(CONFIG.scene.starCountLow);
                this.buildAsteroidBelt(CONFIG.scene.asteroidCountLow);
                if (this.asteroidBeltMesh) {
                  this.asteroidBeltMesh.visible = this.toggles.showAsteroidBelt;
                }
                this.onQualityFallbackCallback?.();
              }
            } else {
              this.lowFpsAccumSec = 0;
            }
          }
        }
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.rafId = requestAnimationFrame(tick);
    }
  }

  dispose(): void {
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.timeoutId !== null) clearTimeout(this.timeoutId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    if (this.nebulaDome) {
      this.nebulaDome.geometry.dispose();
      const mat = this.nebulaDome.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    for (const s of this.shootingStars) {
      s.line.geometry.dispose();
      (s.line.material as THREE.Material).dispose();
    }
    if (this.starPoints) {
      this.starPoints.geometry.dispose();
      (this.starPoints.material as THREE.Material).dispose();
    }
    if (this.asteroidBeltMesh) {
      this.asteroidBeltMesh.dispose();
    }
    for (const line of this.orbitLines) {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    for (const m of this.extraMoons) {
      m.mesh.geometry.dispose();
      (m.mesh.material as THREE.Material).dispose();
    }
    for (const node of this.bodies.values()) {
      node.hitMesh.geometry.dispose();
      (node.hitMesh.material as THREE.Material).dispose();
    }
    this.planetFactory.dispose();
    this.envTexture?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    if (this.labelRenderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.labelRenderer.domElement);
    }
  }
}
