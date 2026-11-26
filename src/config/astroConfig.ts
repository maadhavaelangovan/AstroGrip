export type ScaleMode = 'explorer' | 'true-size';

export interface SensitivitySettings {
  rotate: number;
  zoom: number;
  pan: number;
}

export interface CelestialBodyData {
  id: string;
  name: string;
  category: 'star' | 'planet' | 'dwarf-planet' | 'moon' | 'belt';
  orderNumber?: number; // 0 for Sun, 1-8 for planets
  parentId?: string;
  description: string;
  summaryColor: string;
  // Explorer mode visual sizes & distances (world units)
  explorerRadius: number;
  explorerDistance: number;
  // True-size proportional radii (Earth = 1.0 scaled by trueSizeFactor)
  trueRadiusKm: number;
  trueDistanceAU: number;
  // Orbital & rotational dynamics
  orbitalPeriodDays: number;
  rotationPeriodHours: number; // Negative = retrograde
  axialTiltDeg: number;
  orbitInclinationDeg: number;
  initialAngleRad: number;
  // Exact educational facts table
  facts: Array<{ label: string; value: string }>;
  funFact: string;
  // Procedural palette
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    atmosphere?: string;
  };
  hasRings?: boolean;
  optionalByDefault?: boolean;
}

export const TIME_SPEED_STEPS = [
  { label: 'Paused', multiplier: 0 },
  { label: '1x', multiplier: 1 },
  { label: '10x', multiplier: 10 },
  { label: '100x', multiplier: 100 },
  { label: '1000x', multiplier: 1000 },
] as const;

export const CONFIG = {
  // MediaPipe HandLandmarker settings
  mediapipe: {
    wasmUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
    modelUrl:
      'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    numHands: 2,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.6,
    minFrameConfidence: 0.55,
  },

  // One Euro adaptive low-pass filter parameters
  oneEuro: {
    minCutoff: 1.4,
    beta: 0.08,
    dCutoff: 1.0,
  },

  // Gesture recognition thresholds & hysteresis
  gestures: {
    stabilityFrames: 4, // Consecutive frames required to enter a gesture state
    pinchEnterRatio: 0.25, // Distance / palmSize to enter pinch
    pinchExitRatio: 0.35, // Distance / palmSize to exit pinch
    fingerExtendRatio: 1.12, // tipToWrist > pipToWrist * ratio
    fingerCurlRatio: 1.02, // tipToWrist < pipToWrist * ratio
    thumbExtendRatio: 1.18, // tipToPinkyMcp > ipToPinkyMcp * ratio
    dwellSelectSeconds: 0.8, // Point dwell to select planet
    thumbsHoldSeconds: 0.6, // Thumbs up/down hold to step time speed
    peaceHoldSeconds: 0.8, // Peace sign hold to reset view
    openPalmExitHoldSeconds: 1.5, // Still open palm while focused to exit focus
    openPalmStillThreshold: 0.015, // Normalized movement below which palm is considered still
    pinchClickMaxSeconds: 0.38, // Quick pinch while pointing triggers immediate click
    handLostTimeoutMs: 500, // 0.5s hand loss stops motion & shows hint
  },

  // Default sensitivity sliders
  defaultSensitivity: {
    rotate: 1.0,
    zoom: 1.0,
    pan: 1.0,
  } as SensitivitySettings,

  // Camera & damping settings
  camera: {
    fov: 48,
    near: 0.1,
    far: 3200,
    defaultTheta: 0.55,
    defaultPhi: 1.08,
    defaultRadius: 118,
    minRadiusOverview: 14,
    maxRadiusOverview: 440,
    minPhi: 0.12,
    maxPhi: Math.PI - 0.12,
    dampingLambda: 8.5,
    focusDampingLambda: 6.5,
    zoomMultiplierPerDepth: 2.6,
    zoomMultiplierPerSpread: 2.2,
    rotateRadiansPerScreen: Math.PI * 1.45,
    panUnitsPerScreen: 1.1,
  },

  // Scene counts & performance thresholds
  scene: {
    starCountHigh: 3800,
    starCountLow: 1500,
    asteroidCountHigh: 1800,
    asteroidCountLow: 650,
    asteroidBeltInnerRadius: 31.5,
    asteroidBeltOuterRadius: 38.5,
    bloomStrength: 0.9,
    bloomRadius: 0.55,
    bloomThreshold: 0.72,
    baseEarthOrbitSpeedRadPerSec: 0.09, // Base 1x angular velocity scaled cleanly for classroom observation
    trueSizeEarthRadius: 0.65, // In True-Size mode, Earth radius = 0.65 units; other planets scale proportionally
    lowFpsThreshold: 30,
    lowFpsDurationSec: 4.5,
  },
} as const;

export const PLANETS: CelestialBodyData[] = [
  {
    id: 'sun',
    name: 'Sun',
    category: 'star',
    orderNumber: 0,
    description:
      'A glowing G-type yellow dwarf star at the gravitational heart of our solar system, holding nearly all of its mass.',
    summaryColor: '#f59e0b',
    explorerRadius: 5.4,
    explorerDistance: 0,
    trueRadiusKm: 696350,
    trueDistanceAU: 0,
    orbitalPeriodDays: 0,
    rotationPeriodHours: 609.12,
    axialTiltDeg: 7.25,
    orbitInclinationDeg: 0,
    initialAngleRad: 0,
    facts: [
      { label: 'Type', value: 'Star (G-type, "yellow dwarf")' },
      { label: 'Diameter', value: 'About 1,392,700 km' },
      { label: 'Surface temperature', value: 'About 5,500 °C' },
      { label: 'Age', value: 'About 4.6 billion years' },
      { label: 'Mass share', value: 'About 99.8% of solar system' },
    ],
    funFact:
      'Contains about 99.8% of the solar system\'s mass; light from the Sun takes roughly 8 minutes to reach Earth.',
    palette: {
      primary: '#ffb703',
      secondary: '#fb8500',
      accent: '#fff3b0',
      atmosphere: '#ff9500',
    },
  },
  {
    id: 'mercury',
    name: 'Mercury',
    category: 'planet',
    orderNumber: 1,
    description:
      'A heavily cratered, airless rocky world racing around the Sun faster than any other planet.',
    summaryColor: '#a89f91',
    explorerRadius: 0.65,
    explorerDistance: 10.5,
    trueRadiusKm: 2439.5,
    trueDistanceAU: 0.39,
    orbitalPeriodDays: 88,
    rotationPeriodHours: 1406.4, // 58.6 Earth days
    axialTiltDeg: 0.03,
    orbitInclinationDeg: 3.2,
    initialAngleRad: 0.4,
    facts: [
      { label: 'Diameter', value: '4,879 km' },
      { label: 'Distance from Sun', value: '57.9 million km (0.39 AU)' },
      { label: 'Orbital period', value: '88 Earth days' },
      { label: 'Rotation period', value: 'About 58.6 Earth days' },
      { label: 'Moons', value: '0' },
    ],
    funFact: 'Smallest planet and closest to the Sun.',
    palette: {
      primary: '#8f877d',
      secondary: '#6b645c',
      accent: '#b8b0a4',
    },
  },
  {
    id: 'venus',
    name: 'Venus',
    category: 'planet',
    orderNumber: 2,
    description:
      'Shrouded in thick pale yellow-orange carbon dioxide clouds that trap heat in a runaway greenhouse effect.',
    summaryColor: '#e9c46a',
    explorerRadius: 1.05,
    explorerDistance: 15.0,
    trueRadiusKm: 6052,
    trueDistanceAU: 0.72,
    orbitalPeriodDays: 224.7,
    rotationPeriodHours: -5832, // 243 Earth days (retrograde)
    axialTiltDeg: 177.4,
    orbitInclinationDeg: 1.8,
    initialAngleRad: 2.1,
    facts: [
      { label: 'Diameter', value: '12,104 km' },
      { label: 'Distance from Sun', value: '108.2 million km (0.72 AU)' },
      { label: 'Orbital period', value: '224.7 Earth days' },
      { label: 'Rotation period', value: 'About 243 Earth days (retrograde)' },
      { label: 'Moons', value: '0' },
    ],
    funFact: 'Hottest planet (about 465 °C) due to its thick CO2 atmosphere.',
    palette: {
      primary: '#e8c27a',
      secondary: '#d49a4c',
      accent: '#f5dfa8',
      atmosphere: '#f0c878',
    },
  },
  {
    id: 'earth',
    name: 'Earth',
    category: 'planet',
    orderNumber: 3,
    description:
      'Our blue home world with liquid oceans, green and tan continents, swirling clouds, and a stabilizing Moon.',
    summaryColor: '#3b82f6',
    explorerRadius: 1.15,
    explorerDistance: 20.5,
    trueRadiusKm: 6371,
    trueDistanceAU: 1.0,
    orbitalPeriodDays: 365.25,
    rotationPeriodHours: 23.93,
    axialTiltDeg: 23.4,
    orbitInclinationDeg: 0,
    initialAngleRad: 3.8,
    facts: [
      { label: 'Diameter', value: '12,742 km' },
      { label: 'Distance from Sun', value: '149.6 million km (1 AU)' },
      { label: 'Orbital period', value: '365.25 days' },
      { label: 'Rotation period', value: 'About 23 h 56 min' },
      { label: 'Moons', value: '1' },
    ],
    funFact: 'The only known planet with life; about 71% of the surface is water.',
    palette: {
      primary: '#1d6fd6',
      secondary: '#2f8f4e',
      accent: '#f4f7fb',
      atmosphere: '#60a5fa',
    },
  },
  {
    id: 'moon',
    name: 'Moon (Earth\'s)',
    category: 'moon',
    parentId: 'earth',
    description:
      'Earth\'s natural satellite, covered in ancient impact basins and bright lunar highlands, driving our ocean tides.',
    summaryColor: '#cbd5e1',
    explorerRadius: 0.34,
    explorerDistance: 2.35, // Orbit distance from Earth in Explorer mode
    trueRadiusKm: 1737,
    trueDistanceAU: 0.00257,
    orbitalPeriodDays: 27.3,
    rotationPeriodHours: 655.2,
    axialTiltDeg: 6.68,
    orbitInclinationDeg: 5.1,
    initialAngleRad: 0.8,
    facts: [
      { label: 'Parent planet', value: 'Earth' },
      { label: 'Diameter', value: '3,474 km' },
      { label: 'Distance from Earth', value: 'About 384,400 km' },
      { label: 'Orbital period', value: 'About 27.3 days' },
    ],
    funFact: 'Its gravity pulls on Earth\'s oceans to create daily high and low tides.',
    palette: {
      primary: '#bfc4cc',
      secondary: '#8f96a3',
      accent: '#e2e8f0',
    },
  },
  {
    id: 'mars',
    name: 'Mars',
    category: 'planet',
    orderNumber: 4,
    description:
      'A cold desert planet colored rusty red-orange by iron oxide dust, featuring polar ice caps and towering volcanoes.',
    summaryColor: '#e05a36',
    explorerRadius: 0.82,
    explorerDistance: 26.8,
    trueRadiusKm: 3389.5,
    trueDistanceAU: 1.52,
    orbitalPeriodDays: 687,
    rotationPeriodHours: 24.62,
    axialTiltDeg: 25.2,
    orbitInclinationDeg: 1.85,
    initialAngleRad: 5.2,
    facts: [
      { label: 'Diameter', value: '6,779 km' },
      { label: 'Distance from Sun', value: '227.9 million km (1.52 AU)' },
      { label: 'Orbital period', value: '687 Earth days' },
      { label: 'Rotation period', value: 'About 24 h 37 min' },
      { label: 'Moons', value: '2 (Phobos and Deimos)' },
    ],
    funFact:
      'The "Red Planet" (iron oxide dust); home of Olympus Mons, the tallest known volcano in the solar system.',
    palette: {
      primary: '#c9502b',
      secondary: '#8f341b',
      accent: '#e68c5c',
      atmosphere: '#e07a5f',
    },
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    category: 'planet',
    orderNumber: 5,
    description:
      'A colossal gas giant painted with tan, orange, and cream cloud bands and a centuries-old storm larger than Earth.',
    summaryColor: '#d99b66',
    explorerRadius: 2.95,
    explorerDistance: 44.5,
    trueRadiusKm: 69910,
    trueDistanceAU: 5.2,
    orbitalPeriodDays: 4332, // 11.86 Earth years
    rotationPeriodHours: 9.93,
    axialTiltDeg: 3.1,
    orbitInclinationDeg: 1.3,
    initialAngleRad: 1.1,
    facts: [
      { label: 'Diameter', value: '139,820 km' },
      { label: 'Distance from Sun', value: '778.5 million km (5.2 AU)' },
      { label: 'Orbital period', value: 'About 11.86 Earth years' },
      { label: 'Rotation period', value: 'About 9 h 56 min' },
      { label: 'Moons', value: '95+' },
    ],
    funFact:
      'Largest planet; the Great Red Spot is a giant storm. 95 confirmed moons as of 2023 (count keeps growing).',
    palette: {
      primary: '#d4a373',
      secondary: '#b86f42',
      accent: '#f4e3cf',
    },
  },
  {
    id: 'saturn',
    name: 'Saturn',
    category: 'planet',
    orderNumber: 6,
    description:
      'A pale gold gas giant crowned by dazzling icy rings made of billions of orbiting particles and moonlets.',
    summaryColor: '#e7cf8b',
    explorerRadius: 2.45,
    explorerDistance: 59.0,
    trueRadiusKm: 58230,
    trueDistanceAU: 9.58,
    orbitalPeriodDays: 10775, // 29.5 Earth years
    rotationPeriodHours: 10.55,
    axialTiltDeg: 26.7,
    orbitInclinationDeg: 2.48,
    initialAngleRad: 2.9,
    hasRings: true,
    facts: [
      { label: 'Diameter', value: '116,460 km' },
      { label: 'Distance from Sun', value: 'About 1.43 billion km (9.58 AU)' },
      { label: 'Orbital period', value: 'About 29.5 Earth years' },
      { label: 'Rotation period', value: 'About 10 h 33 min' },
      { label: 'Moons', value: '140+' },
    ],
    funFact: 'Famous rings made mostly of ice particles; it is less dense than water.',
    palette: {
      primary: '#e5cb8f',
      secondary: '#c4a76a',
      accent: '#f6ead0',
    },
  },
  {
    id: 'uranus',
    name: 'Uranus',
    category: 'planet',
    orderNumber: 7,
    description:
      'A tilted pale cyan ice giant whose methane-rich upper clouds glow softly as it rolls sideways around the Sun.',
    summaryColor: '#7ad7e8',
    explorerRadius: 1.65,
    explorerDistance: 74.0,
    trueRadiusKm: 25362,
    trueDistanceAU: 19.2,
    orbitalPeriodDays: 30681, // 84 Earth years
    rotationPeriodHours: -17.23, // Retrograde
    axialTiltDeg: 97.8,
    orbitInclinationDeg: 0.77,
    initialAngleRad: 4.5,
    facts: [
      { label: 'Diameter', value: '50,724 km' },
      { label: 'Distance from Sun', value: 'About 2.87 billion km (19.2 AU)' },
      { label: 'Orbital period', value: 'About 84 Earth years' },
      { label: 'Rotation period', value: 'About 17 h 14 min (retrograde)' },
      { label: 'Axial tilt', value: '97.8° (rotates on its side)' },
      { label: 'Moons', value: '28' },
    ],
    funFact: 'An "ice giant" with a pale cyan color from methane.',
    palette: {
      primary: '#7de0ea',
      secondary: '#52b8c7',
      accent: '#b7f2f7',
      atmosphere: '#8ae8f2',
    },
  },
  {
    id: 'neptune',
    name: 'Neptune',
    category: 'planet',
    orderNumber: 8,
    description:
      'A distant, deep blue ice giant swept by supersonic winds and faint dark storm systems in the outer solar system.',
    summaryColor: '#3b66f5',
    explorerRadius: 1.6,
    explorerDistance: 88.0,
    trueRadiusKm: 24622,
    trueDistanceAU: 30.05,
    orbitalPeriodDays: 60193, // 164.8 Earth years
    rotationPeriodHours: 16.1,
    axialTiltDeg: 28.3,
    orbitInclinationDeg: 1.77,
    initialAngleRad: 5.9,
    facts: [
      { label: 'Diameter', value: '49,244 km' },
      { label: 'Distance from Sun', value: 'About 4.5 billion km (30.05 AU)' },
      { label: 'Orbital period', value: 'About 164.8 Earth years' },
      { label: 'Rotation period', value: 'About 16 h 6 min' },
      { label: 'Moons', value: '16' },
    ],
    funFact: 'Windiest planet, with the fastest recorded winds in the solar system.',
    palette: {
      primary: '#2d57d6',
      secondary: '#1c3ba3',
      accent: '#6f9bff',
      atmosphere: '#4f7bff',
    },
  },
  {
    id: 'pluto',
    name: 'Pluto',
    category: 'dwarf-planet',
    description:
      'A small, icy world in the distant Kuiper Belt featuring bright nitrogen-ice plains and an inclined orbit.',
    summaryColor: '#c9b7a6',
    explorerRadius: 0.48,
    explorerDistance: 101.0,
    trueRadiusKm: 1188.5,
    trueDistanceAU: 39.5,
    orbitalPeriodDays: 90582, // 248 Earth years
    rotationPeriodHours: -153.3,
    axialTiltDeg: 122.5,
    orbitInclinationDeg: 8.5,
    initialAngleRad: 0.9,
    optionalByDefault: true,
    facts: [
      { label: 'Classification', value: 'Dwarf planet (reclassified 2006)' },
      { label: 'Diameter', value: 'About 2,377 km' },
      { label: 'Distance from Sun', value: 'About 5.9 billion km average (39.5 AU)' },
      { label: 'Orbital period', value: 'About 248 Earth years' },
    ],
    funFact: 'Reclassified as a dwarf planet in 2006; has a giant heart-shaped glacier of nitrogen ice.',
    palette: {
      primary: '#c7b3a1',
      secondary: '#8b7362',
      accent: '#efe4d8',
    },
  },
];

export const ASTEROID_BELT_INFO = {
  id: 'asteroid-belt',
  name: 'Asteroid Belt',
  location: 'Located between Mars and Jupiter, roughly 2.2 to 3.2 AU from the Sun.',
  fact: 'Made of rocky leftovers from the solar system\'s formation.',
};

export interface SatelliteDef {
  id: string;
  name: string;
  parentId: string;
  radius: number;
  distance: number;
  orbitalPeriodDays: number;
  color: string;
  showOnlyWhenFocused?: boolean;
}

export const EXTRA_MOONS: SatelliteDef[] = [
  // Mars moons (optional)
  {
    id: 'phobos',
    name: 'Phobos',
    parentId: 'mars',
    radius: 0.11,
    distance: 1.45,
    orbitalPeriodDays: 0.32,
    color: '#9c8a7c',
    showOnlyWhenFocused: true,
  },
  {
    id: 'deimos',
    name: 'Deimos',
    parentId: 'mars',
    radius: 0.08,
    distance: 2.0,
    orbitalPeriodDays: 1.26,
    color: '#b09e8f',
    showOnlyWhenFocused: true,
  },
  // Jupiter's 4 Galilean moons (shown when Jupiter is selected or zoomed in)
  {
    id: 'io',
    name: 'Io',
    parentId: 'jupiter',
    radius: 0.22,
    distance: 4.3,
    orbitalPeriodDays: 1.77,
    color: '#f4d35e',
    showOnlyWhenFocused: true,
  },
  {
    id: 'europa',
    name: 'Europa',
    parentId: 'jupiter',
    radius: 0.2,
    distance: 5.3,
    orbitalPeriodDays: 3.55,
    color: '#e6dfd3',
    showOnlyWhenFocused: true,
  },
  {
    id: 'ganymede',
    name: 'Ganymede',
    parentId: 'jupiter',
    radius: 0.28,
    distance: 6.5,
    orbitalPeriodDays: 7.15,
    color: '#b7aa99',
    showOnlyWhenFocused: true,
  },
  {
    id: 'callisto',
    name: 'Callisto',
    parentId: 'jupiter',
    radius: 0.25,
    distance: 7.9,
    orbitalPeriodDays: 16.69,
    color: '#8f8479',
    showOnlyWhenFocused: true,
  },
];

export const PLANET_BY_ID = new Map<string, CelestialBodyData>(
  PLANETS.map((body) => [body.id, body])
);
