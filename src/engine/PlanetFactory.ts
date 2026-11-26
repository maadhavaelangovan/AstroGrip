import * as THREE from 'three';
import type { CelestialBodyData } from '../config/astroConfig';

/**
 * Deterministic 2D hash noise for crisp procedural planet textures with zero external assets.
 */
function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const a = hash2D(xi, yi, seed);
  const b = hash2D(xi + 1, yi, seed);
  const c = hash2D(xi, yi + 1, seed);
  const d = hash2D(xi + 1, yi + 1, seed);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * smoothNoise(x * freq, y * freq, seed + i * 17);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

export class PlanetFactory {
  private maxAnisotropy: number;
  private createdTextures: THREE.Texture[] = [];
  private createdGeometries: THREE.BufferGeometry[] = [];
  private createdMaterials: THREE.Material[] = [];

  constructor(maxAnisotropy: number) {
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
  }

  private trackTexture(tex: THREE.Texture, isColor = true): THREE.Texture {
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.createdTextures.push(tex);
    return tex;
  }

  private createCanvasTexture(
    width: number,
    height: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    drawFn(ctx, width, height);
    const tex = new THREE.CanvasTexture(canvas);
    return this.trackTexture(tex, true) as THREE.CanvasTexture;
  }

  private createSunTexture(): THREE.CanvasTexture {
    return this.createCanvasTexture(512, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let y = 0; y < h; y++) {
        const ny = (y / h) * 8;
        for (let x = 0; x < w; x++) {
          const nx = (x / w) * 16;
          const n = fbm(nx, ny, 11, 5);
          const gran = fbm(nx * 3.1 + 4, ny * 3.1, 29, 3);
          const intensity = Math.min(1, Math.max(0, n * 0.65 + gran * 0.45));

          const idx = (y * w + x) * 4;
          data[idx] = Math.round(235 + intensity * 20);
          data[idx + 1] = Math.round(125 + intensity * 120);
          data[idx + 2] = Math.round(25 + Math.pow(intensity, 2.2) * 165);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    });
  }

  createCoronaSpriteTexture(): THREE.CanvasTexture {
    return this.createCanvasTexture(256, 256, (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      grad.addColorStop(0.0, 'rgba(255, 240, 190, 0.95)');
      grad.addColorStop(0.22, 'rgba(255, 180, 60, 0.65)');
      grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.24)');
      grad.addColorStop(0.8, 'rgba(234, 88, 12, 0.05)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });
  }

  private createPlanetTexture(body: CelestialBodyData): THREE.CanvasTexture {
    return this.createCanvasTexture(512, 256, (ctx, w, h) => {
      if (body.id === 'mercury' || body.id === 'moon' || body.id === 'pluto') {
        const baseColor =
          body.id === 'mercury'
            ? [143, 135, 125]
            : body.id === 'moon'
              ? [188, 194, 204]
              : [195, 175, 158];
        const seed = body.id === 'mercury' ? 3 : body.id === 'moon' ? 19 : 41;
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const n = fbm((x / w) * 10, (y / h) * 5, seed, 4);
            const shade = 0.72 + n * 0.56;
            const idx = (y * w + x) * 4;
            img.data[idx] = Math.min(255, Math.round(baseColor[0] * shade));
            img.data[idx + 1] = Math.min(255, Math.round(baseColor[1] * shade));
            img.data[idx + 2] = Math.min(255, Math.round(baseColor[2] * shade));
            img.data[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);

        // Add subtle procedural craters
        for (let i = 0; i < 65; i++) {
          const cx = hash2D(i, 1, seed) * w;
          const cy = (0.1 + hash2D(i, 2, seed) * 0.8) * h;
          const r = 3 + hash2D(i, 3, seed) * 14;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(40, 38, 35, 0.16)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(235, 230, 222, 0.14)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (body.id === 'pluto') {
          // Tombaugh Regio bright nitrogen plain
          ctx.fillStyle = 'rgba(242, 232, 220, 0.55)';
          ctx.beginPath();
          ctx.ellipse(w * 0.55, h * 0.52, 42, 30, 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      if (body.id === 'venus') {
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          const band = Math.sin((y / h) * Math.PI * 7) * 0.12;
          for (let x = 0; x < w; x++) {
            const swirl = fbm((x / w) * 6 + band, (y / h) * 4, 53, 4);
            const t = Math.min(1, Math.max(0, swirl * 0.85 + band + 0.1));
            const idx = (y * w + x) * 4;
            img.data[idx] = Math.round(212 + t * 36);
            img.data[idx + 1] = Math.round(152 + t * 65);
            img.data[idx + 2] = Math.round(76 + t * 72);
            img.data[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        return;
      }

      if (body.id === 'earth') {
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          const lat = Math.abs((y / h) * 2 - 1);
          for (let x = 0; x < w; x++) {
            const nx = (x / w) * 8;
            const ny = (y / h) * 4;
            const continent = fbm(nx, ny, 77, 5);
            const cloud = fbm(nx * 1.6 + 12, ny * 1.6 + 5, 91, 4);
            const idx = (y * w + x) * 4;

            let r = 24;
            let g = 92;
            let b = 204;

            if (lat > 0.84 - continent * 0.08) {
              // Polar ice caps
              r = 236;
              g = 244;
              b = 252;
            } else if (continent > 0.51) {
              // Green & tan landmasses
              const arid = Math.max(0, 1 - Math.abs(lat - 0.3) * 4.5);
              r = Math.round(48 + arid * 95);
              g = Math.round(138 + arid * 12);
              b = Math.round(68 - arid * 15);
            } else {
              // Ocean depth variation
              r = Math.round(20 + continent * 30);
              g = Math.round(86 + continent * 55);
              b = Math.round(188 + continent * 45);
            }

            // Soft white cloud wisps
            if (cloud > 0.58) {
              const cAlpha = Math.min(0.82, (cloud - 0.58) * 2.5);
              r = Math.round(r * (1 - cAlpha) + 248 * cAlpha);
              g = Math.round(g * (1 - cAlpha) + 250 * cAlpha);
              b = Math.round(b * (1 - cAlpha) + 255 * cAlpha);
            }

            img.data[idx] = r;
            img.data[idx + 1] = g;
            img.data[idx + 2] = b;
            img.data[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        return;
      }

      if (body.id === 'mars') {
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          const lat = Math.abs((y / h) * 2 - 1);
          for (let x = 0; x < w; x++) {
            const n = fbm((x / w) * 9, (y / h) * 4.5, 31, 4);
            const idx = (y * w + x) * 4;
            if (lat > 0.89) {
              img.data[idx] = 238;
              img.data[idx + 1] = 230;
              img.data[idx + 2] = 225;
            } else {
              img.data[idx] = Math.round(150 + n * 85);
              img.data[idx + 1] = Math.round(54 + n * 52);
              img.data[idx + 2] = Math.round(28 + n * 30);
            }
            img.data[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        return;
      }

      if (body.id === 'jupiter') {
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          const ny = y / h;
          for (let x = 0; x < w; x++) {
            const turb = fbm((x / w) * 10, ny * 6, 61, 4) * 0.045;
            const band = Math.sin((ny + turb) * Math.PI * 15);
            const fine = Math.cos((ny + turb * 1.6) * Math.PI * 31) * 0.35;
            const mix = (band + fine + 1.35) / 2.7;

            let r = Math.round(176 + mix * 66);
            let g = Math.round(118 + mix * 94);
            let b = Math.round(78 + mix * 98);

            // Great Red Spot
            const dx = (x / w - 0.62) / 0.075;
            const dy = (ny - 0.63) / 0.045;
            const spotDist = dx * dx + dy * dy;
            if (spotDist < 1.0) {
              const spotMix = 1 - spotDist;
              r = Math.round(r * (1 - spotMix) + 208 * spotMix);
              g = Math.round(g * (1 - spotMix) + 78 * spotMix);
              b = Math.round(b * (1 - spotMix) + 52 * spotMix);
            }

            const idx = (y * w + x) * 4;
            img.data[idx] = r;
            img.data[idx + 1] = g;
            img.data[idx + 2] = b;
            img.data[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        return;
      }

      if (body.id === 'saturn') {
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          const ny = y / h;
          for (let x = 0; x < w; x++) {
            const turb = fbm((x / w) * 6, ny * 4, 83, 3) * 0.025;
            const band = (Math.sin((ny + turb) * Math.PI * 18) + 1) * 0.5;
            const idx = (y * w + x) * 4;
            img.data[idx] = Math.round(205 + band * 38);
            img.data[idx + 1] = Math.round(178 + band * 44);
            img.data[idx + 2] = Math.round(118 + band * 55);
            img.data[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        return;
      }

      if (body.id === 'uranus') {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#9bf0f7');
        grad.addColorStop(0.5, '#6cd5e3');
        grad.addColorStop(1, '#58becf');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        return;
      }

      // Neptune
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const ny = y / h;
        for (let x = 0; x < w; x++) {
          const n = fbm((x / w) * 7, ny * 5, 97, 4);
          const band = Math.sin(ny * Math.PI * 10) * 0.15;
          const mix = Math.min(1, Math.max(0, n * 0.65 + band + 0.25));
          const idx = (y * w + x) * 4;
          img.data[idx] = Math.round(28 + mix * 45);
          img.data[idx + 1] = Math.round(62 + mix * 78);
          img.data[idx + 2] = Math.round(168 + mix * 75);
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    });
  }

  private createEarthCloudTexture(): THREE.CanvasTexture {
    return this.createCanvasTexture(512, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const ny = (y / h) * 4.5;
        for (let x = 0; x < w; x++) {
          const nx = (x / w) * 9.0;
          const swirl = fbm(nx + Math.sin(ny * 2.0) * 0.4, ny, 131, 5);
          const alpha = swirl > 0.52 ? Math.min(1, (swirl - 0.52) * 2.8) : 0;
          const idx = (y * w + x) * 4;
          img.data[idx] = 248;
          img.data[idx + 1] = 251;
          img.data[idx + 2] = 255;
          img.data[idx + 3] = Math.round(alpha * 220);
        }
      }
      ctx.putImageData(img, 0, 0);
    });
  }

  private createSaturnRingTexture(isUranus = false): THREE.CanvasTexture {
    return this.createCanvasTexture(512, 32, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let x = 0; x < w; x++) {
        const r = x / (w - 1); // 0 = inner edge, 1 = outer edge
        const innerFade = Math.min(1, r / 0.08);
        const outerFade = Math.min(1, (1 - r) / 0.06);

        let alpha = 0;
        let cr = 224;
        let cg = 202;
        let cb = 160;

        if (isUranus) {
          const narrowBands =
            0.2 +
            0.55 * Math.pow(Math.max(0, Math.sin(r * 28)), 4) +
            0.35 * Math.pow(Math.max(0, Math.cos(r * 52)), 6);
          alpha = Math.max(0, Math.min(0.45, narrowBands * innerFade * outerFade * 0.45));
          cr = 175;
          cg = 232;
          cb = 242;
        } else {
          // Cassini Division gap around r = 0.62..0.68
          const cassini = r > 0.61 && r < 0.68 ? 0.12 : 1.0;
          const bands =
            0.55 +
            0.25 * Math.sin(r * 75) +
            0.15 * Math.cos(r * 190) +
            0.08 * Math.sin(r * 340);
          alpha = Math.max(
            0,
            Math.min(1, bands * cassini * innerFade * outerFade * 0.9)
          );
          cr = Math.round(224 + 22 * Math.sin(r * 40));
          cg = Math.round(202 + 20 * Math.sin(r * 40));
          cb = Math.round(160 + 18 * Math.sin(r * 40));
        }

        for (let y = 0; y < h; y++) {
          const idx = (y * w + x) * 4;
          img.data[idx] = cr;
          img.data[idx + 1] = cg;
          img.data[idx + 2] = cb;
          img.data[idx + 3] = Math.round(alpha * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
    });
  }

  createSunGroup(data: CelestialBodyData): {
    group: THREE.Group;
    surfaceMesh: THREE.Mesh;
    sunMaterial: THREE.ShaderMaterial;
    coronaSprite: THREE.Sprite;
  } {
    const group = new THREE.Group();
    group.name = data.id;

    const sunTex = this.createSunTexture();
    sunTex.wrapS = THREE.RepeatWrapping;
    sunTex.wrapT = THREE.RepeatWrapping;

    const sunGeo = new THREE.SphereGeometry(data.explorerRadius, 64, 48);
    const sunMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: sunTex },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;

        void main() {
          vec2 uvA = vUv + vec2(uTime * 0.012, sin(vUv.x * 6.283 + uTime * 0.25) * 0.01);
          vec2 uvB = vUv * 1.65 - vec2(uTime * 0.018, uTime * 0.009);
          vec3 plasmaA = texture2D(uMap, uvA).rgb;
          vec3 plasmaB = texture2D(uMap, uvB).rgb;

          vec3 basePlasma = mix(plasmaA, plasmaB, 0.42);
          float flare = smoothstep(0.66, 0.96, basePlasma.g);

          vec3 viewDir = normalize(vViewPos);
          float ndotv = clamp(dot(normalize(vNormalView), viewDir), 0.0, 1.0);
          float limb = pow(1.0 - ndotv, 2.2);

          vec3 hotCore = basePlasma * vec3(1.22, 1.08, 0.88) + vec3(0.45, 0.28, 0.06) * flare;
          vec3 limbColor = vec3(1.45, 0.55, 0.08);
          vec3 finalCol = mix(hotCore, limbColor, limb * 0.65);

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });
    this.createdGeometries.push(sunGeo);
    this.createdMaterials.push(sunMat);

    const surfaceMesh = new THREE.Mesh(sunGeo, sunMat);
    surfaceMesh.userData.bodyId = data.id;
    group.add(surfaceMesh);

    // Outer plasma glow shell
    const rimGeo = new THREE.SphereGeometry(data.explorerRadius * 1.08, 48, 36);
    const rimMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8c1a'),
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.createdGeometries.push(rimGeo);
    this.createdMaterials.push(rimMat);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    group.add(rimMesh);

    // Soft corona sprite
    const coronaTex = this.createCoronaSpriteTexture();
    const coronaMat = new THREE.SpriteMaterial({
      map: coronaTex,
      color: new THREE.Color('#ffb347'),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.createdMaterials.push(coronaMat);
    const coronaSprite = new THREE.Sprite(coronaMat);
    coronaSprite.scale.set(
      data.explorerRadius * 4.5,
      data.explorerRadius * 4.5,
      1
    );
    group.add(coronaSprite);

    return { group, surfaceMesh, sunMaterial: sunMat, coronaSprite };
  }

  createPlanetGroup(data: CelestialBodyData): {
    tiltGroup: THREE.Group;
    spinMesh: THREE.Mesh;
    cloudMesh?: THREE.Mesh;
    ringMesh?: THREE.Mesh;
  } {
    const tiltGroup = new THREE.Group();
    tiltGroup.name = data.id;
    tiltGroup.rotation.z = THREE.MathUtils.degToRad(data.axialTiltDeg);

    const tex = this.createPlanetTexture(data);
    const sphereGeo = new THREE.SphereGeometry(1, 48, 36);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: data.category === 'planet' && data.orderNumber! >= 5 ? 0.65 : 0.82,
      metalness: 0.04,
    });
    this.createdGeometries.push(sphereGeo);
    this.createdMaterials.push(mat);

    const spinMesh = new THREE.Mesh(sphereGeo, mat);
    spinMesh.userData.bodyId = data.id;
    tiltGroup.add(spinMesh);

    // Separate drifting cloud layer for Earth
    let cloudMesh: THREE.Mesh | undefined;
    if (data.id === 'earth') {
      const cloudGeo = new THREE.SphereGeometry(1.018, 48, 36);
      const cloudTex = this.createEarthCloudTexture();
      const cloudMat = new THREE.MeshStandardMaterial({
        map: cloudTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        roughness: 0.9,
      });
      this.createdGeometries.push(cloudGeo);
      this.createdMaterials.push(cloudMat);
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      tiltGroup.add(cloudMesh);
    }

    // Fresnel atmospheric scattering halo for worlds with atmospheres
    if (data.palette.atmosphere) {
      const atmoGeo = new THREE.SphereGeometry(1.065, 40, 28);
      const atmoMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(data.palette.atmosphere) },
          uIntensity: { value: data.id === 'earth' ? 0.95 : 0.7 },
        },
        vertexShader: `
          varying vec3 vNormalWorld;
          varying vec3 vWorldPos;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPos.xyz;
            vNormalWorld = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uIntensity;
          varying vec3 vNormalWorld;
          varying vec3 vWorldPos;
          void main() {
            vec3 viewDir = normalize(cameraPosition - vWorldPos);
            float rim = clamp(0.68 - dot(vNormalWorld, viewDir), 0.0, 1.0);
            float fresnel = pow(rim, 2.6) * uIntensity;
            // Brighter on the side facing the Sun (origin 0,0,0)
            vec3 sunDir = normalize(-vWorldPos);
            float sunFacing = smoothstep(-0.35, 0.75, dot(vNormalWorld, sunDir));
            float alpha = fresnel * (0.28 + 0.72 * sunFacing);
            gl_FragColor = vec4(uColor * 1.25, clamp(alpha, 0.0, 0.75));
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.BackSide,
      });
      this.createdGeometries.push(atmoGeo);
      this.createdMaterials.push(atmoMat);
      tiltGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
    }

    let ringMesh: THREE.Mesh | undefined;
    if (data.hasRings || data.id === 'uranus') {
      const isUranus = data.id === 'uranus';
      const innerR = isUranus ? 1.48 : 1.38;
      const outerR = isUranus ? 1.98 : 2.48;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 96, 1);
      // Remap UVs radially so u=0 at inner edge, u=1 at outer edge
      const pos = ringGeo.attributes.position;
      const uv = ringGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const dist = Math.hypot(vx, vy);
        const u = THREE.MathUtils.clamp((dist - innerR) / (outerR - innerR), 0, 1);
        uv.setXY(i, u, 0.5);
      }
      uv.needsUpdate = true;

      const ringTex = this.createSaturnRingTexture(isUranus);
      const ringMat = new THREE.MeshStandardMaterial({
        map: ringTex,
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.75,
        metalness: 0.05,
        depthWrite: false,
      });
      this.createdGeometries.push(ringGeo);
      this.createdMaterials.push(ringMat);

      ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.userData.bodyId = data.id;
      tiltGroup.add(ringMesh);
    }

    return { tiltGroup, spinMesh, cloudMesh, ringMesh };
  }

  createAsteroidBeltMesh(count: number): THREE.InstancedMesh {
    const geo = new THREE.DodecahedronGeometry(0.14, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9c948b'),
      roughness: 0.92,
      metalness: 0.08,
    });
    this.createdGeometries.push(geo);
    this.createdMaterials.push(mat);

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    return mesh;
  }

  dispose(): void {
    for (const tex of this.createdTextures) tex.dispose();
    for (const geo of this.createdGeometries) geo.dispose();
    for (const mat of this.createdMaterials) mat.dispose();
    this.createdTextures = [];
    this.createdGeometries = [];
    this.createdMaterials = [];
  }
}
