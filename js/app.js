// FIDGO RC 3D LAB — sahna, elektronika simulyatsiyasi va boshqaruv.

// =========================================================================
// 1. RENDERER, KAMERA, YORUG'LIK
// =========================================================================
const container = document.getElementById('canvas-container')
const scene = new THREE.Scene()

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 450)
camera.position.set(5.2, 3.0, 6.0)

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1.5, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.88
renderer.outputEncoding = THREE.sRGBEncoding
container.appendChild(renderer.domElement)

const pmremGen = new THREE.PMREMGenerator(renderer)
function makeEnvMap(stops, spots) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  stops.forEach(([p, col]) => g.addColorStop(p, col))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#ffffff'
  spots.forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h))
  const t = new THREE.CanvasTexture(c)
  t.mapping = THREE.EquirectangularReflectionMapping
  return pmremGen.fromEquirectangular(t).texture
}
const envTrack = makeEnvMap([[0, '#334155'], [0.45, '#64748b'], [0.52, '#1e293b'], [1, '#090d16']], [[110, 42, 85, 20], [320, 50, 75, 18]])
// laboratoriya uchun xona yorug'ligi muhiti (three.js RoomEnvironment) — metall va lak aksi tabiiy chiqadi
const envLab = pmremGen.fromScene(new THREE.RoomEnvironment(), 0.04).texture

// ---------- post-processing: yorqin manbalar atrofida nur (bloom) ----------
// RenderPass -> UnrealBloomPass -> chiziqli rangni sRGB ga o'tkazish (r128 da RT chiziqli bo'ladi)
let composer = null
let bloomPass = null
let useComposer = true
function buildComposer() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2())
  const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat }
  const rt = renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget
    ? new THREE.WebGLMultisampleRenderTarget(size.x, size.y, opts)
    : new THREE.WebGLRenderTarget(size.x, size.y, opts)
  composer = new THREE.EffectComposer(renderer, rt)
  composer.addPass(new THREE.RenderPass(scene, camera))
  bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.45, 0.9)
  composer.addPass(bloomPass)
  composer.addPass(new THREE.ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = LinearTosRGB(texture2D(tDiffuse, vUv)); }',
  }))
}
function resizeComposer() {
  if (!composer) return
  composer.setPixelRatio(renderer.getPixelRatio())
  composer.setSize(window.innerWidth, window.innerHeight)
}

const controls = new THREE.OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.07
controls.maxPolarAngle = Math.PI / 2 - 0.03
controls.minDistance = 1.8
controls.maxDistance = 48

const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x1e293b, 0.62)
scene.add(hemiLight)
const dirLight = new THREE.DirectionalLight(0xf8fafc, 0.95)
dirLight.castShadow = true
dirLight.shadow.mapSize.set(2048, 2048)
dirLight.shadow.bias = -0.0004
dirLight.shadow.camera.near = 1
dirLight.shadow.camera.far = 80
scene.add(dirLight)
scene.add(dirLight.target)
const rimLight = new THREE.DirectionalLight(0x94a3b8, 0.42)
rimLight.position.set(-12, 8, -10)
scene.add(rimLight)

let gfxBright = 0.88

function setGraphicsQuality(level) {
  const labelEl = document.getElementById('gfx-quality-label')
  ;['low', 'med', 'high'].forEach((k) => {
    const btn = document.getElementById('gfx-btn-' + k)
    btn.className = k === level
      ? 'py-1 rounded-md text-[11px] font-bold bg-emerald-600 text-white transition'
      : 'py-1 rounded-md text-[11px] font-semibold text-slate-400 hover:text-white transition'
  })
  useComposer = level !== 'low'
  if (level === 'low') {
    renderer.setPixelRatio(1)
    renderer.shadowMap.enabled = false
    labelEl.textContent = 'Past (Tezkor)'
  } else if (level === 'med') {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1.5, 2))
    renderer.shadowMap.enabled = true
    dirLight.shadow.mapSize.set(2048, 2048)
    labelEl.textContent = 'O\'rta (Tabiiy)'
  } else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 2, 3))
    renderer.shadowMap.enabled = true
    dirLight.shadow.mapSize.set(4096, 4096)
    labelEl.textContent = 'Yuqori (Ultra)'
  }
  resizeComposer()
  if (bloomPass) bloomPass.strength = level === 'high' ? 0.38 : 0.3
  if (dirLight.shadow.map) {
    dirLight.shadow.map.dispose()
    dirLight.shadow.map = null
  }
  scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)) })
}

function updateGraphicsBrightness(val) {
  gfxBright = parseFloat(val)
  document.getElementById('gfx-bright-val').textContent = gfxBright.toFixed(2)
  applyEnvironment()
}

// =========================================================================
// 2. SINOV YO'LI (cheksiz shahar ko'chalari)
// =========================================================================
const envGroup = new THREE.Group()
scene.add(envGroup)

const grassGround = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: 0x16241a, roughness: 0.95 }))
grassGround.rotation.x = -Math.PI / 2
grassGround.receiveShadow = true
envGroup.add(grassGround)

const roadCanvas = document.createElement('canvas')
roadCanvas.width = 512
roadCanvas.height = 512
const rCtx = roadCanvas.getContext('2d')
rCtx.fillStyle = '#1f2937'
rCtx.fillRect(0, 0, 512, 512)
rCtx.fillStyle = '#e2e8f0'
rCtx.fillRect(14, 0, 10, 512)
rCtx.fillRect(488, 0, 10, 512)
rCtx.fillStyle = '#eab308'
for (let y = 0; y < 512; y += 64) rCtx.fillRect(251, y + 8, 10, 36)
const roadTex = new THREE.CanvasTexture(roadCanvas)
roadTex.wrapS = THREE.RepeatWrapping
roadTex.wrapT = THREE.RepeatWrapping
roadTex.repeat.set(1, 120)
const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 })

const BLOCK_STEP = 56
const cityRoadsNS = []
const cityRoadsEW = []
for (let i = -4; i <= 4; i++) {
  const rNS = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1200), roadMat)
  rNS.rotation.x = -Math.PI / 2
  rNS.position.set(i * BLOCK_STEP, 0.01, 0)
  rNS.receiveShadow = true
  envGroup.add(rNS)
  cityRoadsNS.push(rNS)
  const rEW = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1200), roadMat)
  rEW.rotation.x = -Math.PI / 2
  rEW.rotation.z = Math.PI / 2
  rEW.position.set(0, 0.012, i * BLOCK_STEP)
  rEW.receiveShadow = true
  envGroup.add(rEW)
  cityRoadsEW.push(rEW)
}

const winCanvas = document.createElement('canvas')
winCanvas.width = 256
winCanvas.height = 512
const wCtx = winCanvas.getContext('2d')
wCtx.fillStyle = '#0f172a'
wCtx.fillRect(0, 0, 256, 512)
for (let wy = 16; wy < 490; wy += 32) {
  for (let wx = 18; wx < 230; wx += 36) {
    wCtx.fillStyle = Math.random() > 0.35 ? '#fef08a' : '#1e293b'
    wCtx.fillRect(wx, wy, 20, 18)
  }
}
const buildingTex = new THREE.CanvasTexture(winCanvas)
buildingTex.wrapS = THREE.RepeatWrapping
buildingTex.wrapT = THREE.RepeatWrapping

const citySectors = []
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })
const foliageMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 })
const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 })
const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a })
const buildingColors = [0x1e293b, 0x334155, 0x1e3a5f, 0x27272a]

for (let gx = -3; gx <= 3; gx++) {
  for (let gz = -3; gz <= 3; gz++) {
    const sector = new THREE.Group()
    sector.position.set(gx * BLOCK_STEP + BLOCK_STEP / 2, 0, gz * BLOCK_STEP + BLOCK_STEP / 2)
    sector.userData.colliders = []
    const sw = (BLOCK_STEP - 10.2) / 2
    sector.userData.colliders.push({ ox: 0, oz: 0, y: 0.07, body: Phys.staticBox(sw, 0.07, sw, 0, 0.07, 0, 0, 'curb') })
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(BLOCK_STEP - 10.2, 0.14, BLOCK_STEP - 10.2), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }))
    sidewalk.position.y = 0.07
    sidewalk.receiveShadow = true
    sector.add(sidewalk)
    ;[[-11, -11], [11, -11], [-11, 11], [11, 11]].forEach(([ox, oz], bIdx) => {
      const seed = Math.abs(gx * 7 + gz * 13 + bIdx * 5)
      const bh = 12 + (seed % 5) * 6.5
      const bw = 13 + (seed % 3) * 2.2
      const bd = 13 + ((seed + 1) % 3) * 2.2
      const bMat = new THREE.MeshStandardMaterial({ color: buildingColors[seed % buildingColors.length], map: buildingTex, roughness: 0.5, metalness: 0.25 })
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat)
      bMesh.position.set(ox, bh / 2 + 0.14, oz)
      sector.userData.colliders.push({ ox, oz, y: bh / 2 + 0.14, body: Phys.staticBox(bw / 2, bh / 2, bd / 2, 0, bh / 2 + 0.14, 0, 0, 'building') })
      bMesh.castShadow = true
      bMesh.receiveShadow = true
      sector.add(bMesh)
    })
    ;[[-20, -20], [20, -20], [-20, 20], [20, 20]].forEach(([tx, tz]) => {
      const tree = new THREE.Group()
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.8, 8), trunkMat)
      trunk.position.y = 1.0
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.35, 3.0, 9), foliageMat)
      crown.position.y = 3.1
      tree.add(trunk, crown)
      tree.position.set(tx, 0, tz)
      sector.add(tree)
      const lamp = new THREE.Group()
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 8), poleMat)
      pole.position.y = 2.2
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.25), lampBulbMat)
      bulb.position.set(tx < 0 ? 0.25 : -0.25, 4.35, 0)
      lamp.add(pole, bulb)
      lamp.position.set(tx < 0 ? tx - 2.2 : tx + 2.2, 0, tz)
      sector.add(lamp)
    })
    envGroup.add(sector)
    citySectors.push(sector)
  }
}

// binolar va trotuarlarning qattiq jismlarini sektor bilan birga suramiz
function syncSectorColliders(sector) {
  sector.userData.colliders.forEach((c) => {
    c.body.position.set(sector.position.x + c.ox, c.y, sector.position.z + c.oz)
    c.body.aabbNeedsUpdate = true
  })
}
citySectors.forEach(syncSectorColliders)

const speedBumps = [-16, 14, 38]
speedBumps.forEach((bz) => {
  Phys.bump(bz)
  const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 8.8, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 }))
  bump.rotation.z = Math.PI / 2
  bump.position.set(0, 0.02, bz)
  envGroup.add(bump)
})
// tramplin (fizika bilan bir xil o'lcham va qiyalik)
Phys.addRamp()
const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(Phys.RAMP.width, Phys.RAMP.thick, Phys.RAMP.len), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 }))
rampMesh.position.set(0, Phys.RAMP.y, Phys.RAMP.z)
rampMesh.rotation.x = -Phys.RAMP.angle
rampMesh.castShadow = true
rampMesh.receiveShadow = true
const rampMesh2 = rampMesh.clone()
rampMesh2.position.z = Phys.RAMP.z2
rampMesh2.rotation.x = Phys.RAMP.angle
envGroup.add(rampMesh2)
envGroup.add(rampMesh)

// =========================================================================
// 3. LABORATORIYA
// =========================================================================
const lab = buildLab()
scene.add(lab.group)
const LAB_CAR_Y = 0.07

// =========================================================================
// 4. SIMULYATSIYA HOLATI VA OVOZ
// =========================================================================
const simState = {
  sceneMode: 'lab',
  bodyId: 'karton',
  bodyChanged: false,
  throttle: 0,
  steer: 0,
  maxPwm: 85,
  maxSteerDeg: 44,
  currentPwm: 0,
  vaporOn: true,
  lightsOn: true,
  soundOn: false,
  xrayMode: false,
  exploded: false,
  thermalMode: false,
  followCam: false,
  fpvCam: false,
  autopilot: false,
  isDayMode: false,
  usbCharging: false,
  selectedComp: 'pcb',
  batteryVoltage: 4.12,
  currentMa: 145,
  ledResistorOhm: 47,
  lcInductanceUh: 220,
  piezoFreqKhz: 113.1,
  chipTempC: 26.4,
  speedKmh: 0,
  dragMn: 0,
  torqueMnm: 0,
  rfSignalDbm: -42,
  rfChannel: 14,
  sonarDistCm: 250,
  faults: { lowBat: false, dryTank: false, stall: false, ledBurn: false, rfNoise: false },
}

let audioCtx = null
let motorOsc = null
let motorGain = null
let vaporGain = null
function initAudioEngine() {
  if (audioCtx) return
  const AudioContext = window.AudioContext || window.webkitAudioContext
  audioCtx = new AudioContext()
  motorOsc = audioCtx.createOscillator()
  motorGain = audioCtx.createGain()
  motorOsc.type = 'sawtooth'
  motorOsc.frequency.value = 55
  motorGain.gain.value = 0
  motorOsc.connect(motorGain)
  motorGain.connect(audioCtx.destination)
  motorOsc.start()
  const bufSize = audioCtx.sampleRate * 2
  const noiseBuf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate)
  const data = noiseBuf.getChannelData(0)
  for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1
  const noiseSrc = audioCtx.createBufferSource()
  noiseSrc.buffer = noiseBuf
  noiseSrc.loop = true
  const filter = audioCtx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 4200
  vaporGain = audioCtx.createGain()
  vaporGain.gain.value = 0
  noiseSrc.connect(filter)
  filter.connect(vaporGain)
  vaporGain.connect(audioCtx.destination)
  noiseSrc.start()
}

function toggleSound() {
  initAudioEngine()
  if (audioCtx.state === 'suspended') audioCtx.resume()
  simState.soundOn = !simState.soundOn
  document.getElementById('sound-label').textContent = simState.soundOn ? 'Ovoz: ON' : 'Ovoz: OFF'
  document.getElementById('sound-dot').className = simState.soundOn ? 'w-2 h-2 rounded-full bg-emerald-400 status-dot' : 'w-2 h-2 rounded-full bg-slate-500'
}

function updateAudioEngine(normSpeed, vaporActive) {
  if (!audioCtx) return
  if (!simState.soundOn) {
    motorGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05)
    vaporGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05)
    return
  }
  const absSpd = Math.min(1, Math.abs(normSpeed))
  const baseFreq = 60 * Math.pow(460 / BODY_DEFS[simState.bodyId].mass, 0.4)
  motorOsc.frequency.setTargetAtTime(baseFreq + absSpd * 195, audioCtx.currentTime, 0.06)
  motorGain.gain.setTargetAtTime(absSpd * 0.085, audioCtx.currentTime, 0.06)
  vaporGain.gain.setTargetAtTime(vaporActive ? 0.025 : 0, audioCtx.currentTime, 0.08)
}

let toastTimer = 0
function toast(msg) {
  const el = document.getElementById('toast')
  el.textContent = msg
  el.classList.remove('hidden')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600)
}

function setToolOn(id, on) {
  const el = document.getElementById(id)
  if (el) el.classList.toggle('on', on)
}

function setControl(axis, val) { simState[axis] = val }
function toggleVapor() {
  simState.vaporOn = !simState.vaporOn
  document.getElementById('btn-vapor').classList.toggle('opacity-50', !simState.vaporOn)
}
function toggleLights() {
  simState.lightsOn = !simState.lightsOn
  document.getElementById('btn-lights').classList.toggle('opacity-50', !simState.lightsOn)
}
function updateMaxPwm(val) {
  simState.maxPwm = parseInt(val, 10)
  document.getElementById('pwm-slider-val').textContent = val + '%'
}
function updateMaxSteerAngle(val) {
  simState.maxSteerDeg = parseInt(val, 10)
  document.getElementById('steer-angle-val').textContent = val + '°'
}
// natijalar har kadrda zanjir yechimidan olinadi (updateElectronicsSimulation)
function updateWhatIfParams() {
  simState.ledResistorOhm = parseInt(document.getElementById('whatif-r-slider').value, 10)
  simState.lcInductanceUh = parseInt(document.getElementById('whatif-l-slider').value, 10)
}
function updateFaults() {
  ;['lowBat', 'dryTank', 'stall', 'ledBurn', 'rfNoise'].forEach((k) => {
    simState.faults[k] = document.getElementById('fault-' + k.toLowerCase()).checked
  })
}
function toggleFpvCam() {
  simState.fpvCam = !simState.fpvCam
  setToolOn('btn-fpv', simState.fpvCam)
  document.getElementById('fpv-hud-overlay').classList.toggle('hidden', !simState.fpvCam)
  if (!simState.fpvCam) setCameraPreset('overview')
}
function toggleAutopilot() {
  if (!simState.autopilot && simState.sceneMode !== 'track') {
    setSceneMode('track')
    toast('Avtopilot sinov yo\'lida ishlaydi — sinov yo\'liga o\'tildi')
  }
  simState.autopilot = !simState.autopilot
  setToolOn('btn-autopilot', simState.autopilot)
  sonarGroup.visible = simState.autopilot
  if (!simState.autopilot) {
    setControl('throttle', 0)
    setControl('steer', 0)
  }
}
function toggleDayNight() {
  simState.isDayMode = !simState.isDayMode
  document.getElementById('daynight-label').textContent = simState.isDayMode ? 'Sinov yo\'li: kun rejimi' : 'Sinov yo\'li: tun rejimi'
  setToolOn('btn-daynight', simState.isDayMode)
  if (simState.sceneMode !== 'track') toast('Kun / tun rejimi sinov yo\'lida ko\'rinadi')
  applyEnvironment()
}
function toggleMultimeter() {
  const w = document.getElementById('multimeter-widget')
  w.classList.toggle('hidden')
  setToolOn('btn-multimeter', !w.classList.contains('hidden'))
}
function toggleUsbCharge() {
  simState.usbCharging = !simState.usbCharging
  usbCableGroup.visible = simState.usbCharging
  setToolOn('btn-usb', simState.usbCharging)
}
function toggleQuizModal() {
  document.getElementById('quiz-modal').classList.toggle('hidden')
}

// =========================================================================
// 5. MASHINA: SHASSI, PLATA, SIMLAR, G'ILDIRAKLAR
// =========================================================================
function createTireTreadTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#111827'
  ctx.fillRect(0, 0, 512, 512)
  ctx.fillStyle = '#1f2937'
  for (let y = 0; y < 512; y += 24) {
    ctx.fillRect(16, y, 210, 14)
    ctx.fillRect(286, y + 12, 210, 14)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 16
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 6)
  return tex
}
const hdTireTex = createTireTreadTexture()
const gunmetalMaterial = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.62, roughness: 0.36 })
const carbonTrimMaterial = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.22, roughness: 0.68 })
const chromeMaterial = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.24 })
const pcbGreenMaterial = new THREE.MeshStandardMaterial({ color: 0x15803d, metalness: 0.18, roughness: 0.48 })
const tireRubberMat = new THREE.MeshStandardMaterial({ color: 0x18181b, map: hdTireTex, bumpMap: hdTireTex, bumpScale: 0.018, roughness: 0.86 })

const carRoot = new THREE.Group()
scene.add(carRoot)
const chassisGroup = new THREE.Group()
carRoot.add(chassisGroup)
const bodyShellGroup = new THREE.Group()
carRoot.add(bodyShellGroup)

const clickableParts = []
const wheels = [] // aylanadigan guruhlar (spinner)
const ownTires = []
const carWheelPivots = []
const frontSteerPivots = []
const suspensionStruts = []
const beamMeshes = []
const vaporParticles = []

let carSpeed = 0 // oldinga tezlik, sahna birligi/s (1 birlik = 0.32 m)
let carYaw = 0
let currentSteerAngle = 0
let chassisBounceY = 0
let chassisBounceVel = 0
let chassisPitch = 0
let chassisRoll = 0

const chassisPlate = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 3.15), carbonTrimMaterial)
chassisPlate.position.set(0, 0.28, 0)
chassisPlate.castShadow = true
chassisGroup.add(chassisPlate)

const pcbBoard = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 1.12), pcbGreenMaterial)
pcbBoard.position.set(0, 0.36, 0.05)
pcbBoard.rotation.y = 0.08
pcbBoard.userData.compId = 'pcb'
chassisGroup.add(pcbBoard)
clickableParts.push(pcbBoard)
;[-0.22, 0.2].forEach((cz, idx) => {
  const ic = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, idx === 0 ? 0.36 : 0.22), carbonTrimMaterial)
  ic.position.set(idx === 0 ? -0.12 : 0.16, 0.4, cz)
  ic.userData.compId = 'pcb'
  chassisGroup.add(ic)
  clickableParts.push(ic)
})

const batteryMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.05, 20), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.25 }))
batteryMesh.rotation.z = Math.PI / 2
batteryMesh.position.set(0, 0.36, -0.78)
batteryMesh.userData.compId = 'battery'
chassisGroup.add(batteryMesh)
clickableParts.push(batteryMesh)

const rearMotorMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.44, 18), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.32 }))
rearMotorMesh.rotation.z = Math.PI / 2
rearMotorMesh.position.set(0, 0.38, -1.25)
rearMotorMesh.userData.compId = 'driveMotor'
chassisGroup.add(rearMotorMesh)
clickableParts.push(rearMotorMesh)

const wireColors = [0xdc2626, 0x18181b, 0x2563eb, 0x16a34a, 0xeab308, 0xf8fafc]
const wireCurves = []
const electronDots = []
wireColors.forEach((wc, i) => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3((i - 2.5) * 0.08, 0.39, 0.05),
    new THREE.Vector3((i - 2.5) * 0.14, 0.56, -0.25 + (i % 2) * 0.45),
    new THREE.Vector3(i % 2 === 0 ? -0.22 : 0.22, 0.4, i < 2 ? -0.78 : i < 4 ? -1.25 : 1.0),
  ])
  wireCurves.push(curve)
  chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.014, 6, false), new THREE.MeshBasicMaterial({ color: wc })))
  for (let e = 0; e < 3; e++) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), new THREE.MeshBasicMaterial({ color: i < 2 ? 0x38bdf8 : i < 4 ? 0xfacc15 : 0x34d399 }))
    chassisGroup.add(dot)
    electronDots.push({ mesh: dot, curveIndex: i, progress: e / 3, type: i < 2 ? 'bat' : i < 4 ? 'motor' : 'steer' })
  }
})

const sonarGroup = new THREE.Group()
sonarGroup.visible = false
const sonarSensorBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), new THREE.MeshStandardMaterial({ color: 0x0284c7 }))
sonarSensorBox.position.set(0, 0.56, 1.72)
sonarGroup.add(sonarSensorBox)
const sonarWaves = []
for (let s = 0; s < 3; s++) {
  const arc = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.3, 24, 1, -Math.PI / 4, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2dd4bf, side: THREE.DoubleSide, transparent: true, opacity: 0.6 }))
  arc.rotation.x = -Math.PI / 2
  arc.rotation.z = Math.PI / 2
  arc.position.set(0, 0.55, 1.85)
  sonarGroup.add(arc)
  sonarWaves.push(arc)
}
carRoot.add(sonarGroup)

const usbCableGroup = new THREE.Group()
usbCableGroup.visible = false
const usbPlug = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.36), carbonTrimMaterial)
usbPlug.position.set(0, 0.46, -1.45)
const usbLed = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }))
usbLed.position.set(0, 0.53, -1.42)
const usbCord = new THREE.Mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.46, -1.62), new THREE.Vector3(-0.35, 0.25, -2.35), new THREE.Vector3(-0.85, 0.04, -3.4)]), 16, 0.025, 8, false),
  carbonTrimMaterial,
)
usbCableGroup.add(usbPlug, usbLed, usbCord)
carRoot.add(usbCableGroup)

;[
  { x: -0.92, z: 1.12, front: true },
  { x: 0.92, z: 1.12, front: true },
  { x: -0.92, z: -1.12, front: false },
  { x: 0.92, z: -1.12, front: false },
].forEach((wc) => {
  const pivot = new THREE.Group()
  pivot.position.set(wc.x, 0.35, wc.z)
  carRoot.add(pivot)
  carWheelPivots.push(pivot)
  if (wc.front) frontSteerPivots.push(pivot)
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.29, 32), tireRubberMat)
  tire.rotation.z = Math.PI / 2
  tire.castShadow = true
  const rimBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.3, 20), chromeMaterial)
  const brakeDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.31, 16), gunmetalMaterial)
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.32, 12), carbonTrimMaterial)
  for (let sp = 0; sp < 7; sp++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.024, 0.19), chromeMaterial)
    spoke.rotation.x = (sp * Math.PI) / 3.5
    tire.add(spoke)
  }
  tire.add(rimBarrel, brakeDisc, hubCap)
  const spinner = new THREE.Group()
  spinner.add(tire)
  pivot.add(spinner)
  wheels.push(spinner)
  ownTires.push(tire)

  const strutGroup = new THREE.Group()
  strutGroup.position.set(wc.x * 0.78, 0.28, wc.z)
  const damperRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 10), chromeMaterial)
  damperRod.position.y = 0.18
  strutGroup.add(damperRod)
  const coilGroup = new THREE.Group()
  for (let c = 0; c < 6; c++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 16), gunmetalMaterial)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.05 + c * 0.045
    coilGroup.add(ring)
  }
  strutGroup.add(coilGroup)
  carRoot.add(strutGroup)
  suspensionStruts.push({ strutGroup, coilGroup, sx: Math.sign(wc.x) })
})

const vaporMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.45, depthWrite: false })
for (let i = 0; i < 24; i++) {
  const vp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), vaporMat.clone())
  carRoot.add(vp)
  vaporParticles.push(vp)
}

// Pult
const remoteGroup = new THREE.Group()
scene.add(remoteGroup)
remoteGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.62), carbonTrimMaterial))
const remoteAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.75, 8), gunmetalMaterial)
remoteAnt.position.set(0, 0.45, -0.22)
remoteGroup.add(remoteAnt)
;[-0.25, 0.25].forEach((x) => {
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 10), gunmetalMaterial)
  stick.position.set(x, 0.18, 0.05)
  remoteGroup.add(stick)
})
const rfWaves = []
for (let i = 0; i < 3; i++) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.33, 28), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.4 }))
  ring.position.set(0, 0.65, 0.1)
  remoteGroup.add(ring)
  rfWaves.push(ring)
}

// =========================================================================
// 6. KUZOVLAR
// =========================================================================
const headLedMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
const beamMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
let currentBody = null
let bodyMeshes = []
const bodyColors = {}
let customSkin = null // { box: Texture, profile: Texture }

function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose()
    if (o.material) [].concat(o.material).forEach((m) => m.dispose())
  })
}

// havo qarshiligi koeffitsienti (sahna birliklarida) va g'ildirash qarshiligi
const KD = 0.6
const F_ROLL = 30
const dragKOf = (d) => (KD * d.cx * d.area) / 43.2
// turg'un maksimal tezlik: motor kuchi = havo + g'ildirash qarshiligi (U = 4.0 V da)
function bodyVmax(id, pwm) {
  return Circuit.vmax((BODY_DEFS[id].cx * BODY_DEFS[id].area) / 43.2, pwm / 100, 4.0, KD, F_ROLL) * 1.152
}

let modelWheels = []
// g'ildiraklarni kuzovning o'qlariga joylash (stend yoki tinch holat)
function layoutWheels() {
  const lay = BODY_DEFS[simState.bodyId].wheels
  carWheelPivots.forEach((p, i) => p.position.set(i % 2 ? lay.x : -lay.x, lay.r, i < 2 ? lay.zf : lay.zr))
  suspensionStruts.forEach((st, i) => st.strutGroup.position.set(st.sx * lay.x * 0.78, 0.28, i < 2 ? lay.zf : lay.zr))
}

function spawnVehicle(at) {
  const def = BODY_DEFS[simState.bodyId]
  Phys.createVehicle(def, def.wheels, at || { x: 0, y: 0, z: 0, yaw: 0 })
  carSpeed = 0
}

function setBody(id, quiet) {
  const def = BODY_DEFS[id]
  if (!def) return
  if (currentBody) {
    bodyShellGroup.remove(currentBody.group)
    disposeTree(currentBody.group)
    for (let i = clickableParts.length - 1; i >= 0; i--) if (clickableParts[i].userData.compId === 'leds') clickableParts.splice(i, 1)
  }
  if (currentBody && currentBody.id !== id) simState.bodyChanged = true
  const built = buildBody(id)
  currentBody = built
  simState.bodyId = id
  bodyShellGroup.add(built.group)

  beamMeshes.length = 0
  built.headlights.forEach(([x, y, z]) => {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), headLedMat)
    bulb.position.set(x, y, z)
    bulb.userData.compId = 'leds'
    built.group.add(bulb)
    clickableParts.push(bulb)
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.6, 18, 1, true), beamMat)
    beam.rotation.x = -Math.PI / 2 + 0.08
    beam.position.set(x, y - 0.08, z + 1.77)
    built.group.add(beam)
    beamMeshes.push(beam)
  })

  bodyMeshes = []
  built.group.traverse((o) => {
    if (o.isMesh && !o.userData.compId) {
      o.userData.compId = 'body'
      bodyMeshes.push(o)
    }
  })

  // g'ildiraklar: o'zimizning shinalar yoki modelning o'z g'ildiraklari
  modelWheels.forEach((m) => { m.parent.remove(m); disposeTree(m) })
  modelWheels = []
  const isModel = !!built.model
  ownTires.forEach((t) => {
    t.visible = !isModel
    t.scale.setScalar(def.wheelScale || 1)
  })
  if (isModel) {
    built.wheelMeshes().forEach((wm, i) => {
      wheels[i].add(wm)
      modelWheels.push(wm)
    })
  }
  suspensionStruts.forEach((st) => (st.strutGroup.visible = !isModel))
  layoutWheels()
  if (simState.sceneMode === 'track' && Phys.chassis) {
    spawnVehicle({ x: carRoot.position.x, y: 0, z: carRoot.position.z, yaw: carYaw })
  }

  const col = bodyColors[id]
  built.paintMats.forEach((m) => paintColor(m, col != null ? col : def.color))
  if (customSkin) applySkinToBody()
  applyXray()

  document.querySelectorAll('.body-card').forEach((el) => el.classList.toggle('on', el.dataset.id === id))
  document.getElementById('aero-body').textContent = def.short
  document.getElementById('aero-cx').textContent = def.cx.toFixed(2)
  document.getElementById('aero-a').textContent = def.area
  document.getElementById('aero-m').textContent = def.mass + ' g'
  document.getElementById('selected-color-name').textContent = col != null ? 'Tanlangan rang' : 'Asl rang'
  selectComponent('body')
  if (!quiet) toast(`Kuzov almashtirildi: ${def.name}`)
}

const ALL_BODIES = () => [...BODY_ORDER, ...MODEL_ORDER]

function buildBodyCards() {
  const wrap = document.getElementById('body-cards')
  const card = (id) => {
    const d = BODY_DEFS[id]
    const dot = d.kind === 'model'
      ? '<span class="text-[8px] font-mono-tech font-bold px-1 rounded bg-emerald-500/20 text-emerald-300">3D</span>'
      : `<span class="w-2.5 h-2.5 rounded-full" style="background:#${d.color.toString(16).padStart(6, '0')}"></span>`
    return `<button class="body-card" data-id="${id}" onclick="setBody('${id}')">
      <div class="flex items-center gap-1.5">${dot}<span class="text-[11px] font-bold text-white">${d.short}</span></div>
      <div class="text-[10px] font-mono-tech text-slate-400 mt-0.5">Cx ${d.cx.toFixed(2)} · ${d.mass} g</div></button>`
  }
  const head = (t) => `<div class="col-span-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">${t}</div>`
  wrap.innerHTML = head('O\'zimiz yasagan kuzovlar') + BODY_ORDER.map(card).join('') +
    head('Haqiqiy 3D modellar (CC0)') + MODEL_ORDER.map(card).join('')
  document.getElementById('body-table').innerHTML = ALL_BODIES().map((id) => {
    const d = BODY_DEFS[id]
    return `<tr class="border-t border-slate-800"><td class="py-1">${d.name}</td><td>${d.cx.toFixed(2)}</td><td>${d.area}</td><td>${d.mass}</td><td>${(d.cx * d.area).toFixed(1)}</td><td>${bodyVmax(id, 100).toFixed(1)} km/soat</td></tr>`
  }).join('')
}

// karton maket asl fayldagidek rangda qoladi, qolgan kuzovlar sRGB rangda
function paintColor(m, hex) {
  if (hex == null) return
  m.color.set(hex)
  if (!currentBody.boxUV) m.color.convertSRGBToLinear()
}

function changeCarColor(hex, label, btn) {
  const def = BODY_DEFS[simState.bodyId]
  if (def.kind === 'model') {
    toast('Haqiqiy 3D model o\'z teksturasi bilan keladi — rang faqat o\'zimiz yasagan kuzovlarga beriladi')
    return
  }
  if (hex == null) delete bodyColors[simState.bodyId]
  else bodyColors[simState.bodyId] = hex
  currentBody.paintMats.forEach((m) => paintColor(m, hex == null ? def.color : hex))
  document.getElementById('selected-color-name').textContent = label
  document.querySelectorAll('.color-swatch').forEach((el) => el.classList.remove('ring-2', 'ring-white', 'ring-offset-2', 'ring-offset-slate-900'))
  if (btn) btn.classList.add('ring-2', 'ring-white', 'ring-offset-2', 'ring-offset-slate-900')
}

function applySkinToBody() {
  if (currentBody.model) return
  const tex = currentBody.boxUV ? customSkin.box : customSkin.profile
  currentBody.paintMats.forEach((m) => {
    m.map = tex
    m.color.setHex(0xffffff)
    if (m.bumpMap) m.bumpScale = 0.008
    m.needsUpdate = true
  })
}

function handleSkinFileUpload(event) {
  const file = event.target.files && event.target.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = (e) => {
    const dataUrl = e.target.result
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = 1024
      c.height = 1024
      c.getContext('2d').drawImage(img, 0, 0, 1024, 1024)
      if (customSkin) { customSkin.box.dispose(); customSkin.profile.dispose() }
      const boxTex = new THREE.CanvasTexture(c)
      boxTex.encoding = THREE.sRGBEncoding
      boxTex.anisotropy = 8
      // yon profil kuzovlarda UV metrda: rasm kuzov uzunligiga (~4 m) cho'ziladi
      const profTex = boxTex.clone()
      profTex.needsUpdate = true
      profTex.wrapS = profTex.wrapT = THREE.RepeatWrapping
      profTex.repeat.set(0.25, 0.8)
      profTex.offset.set(0.5, 0)
      customSkin = { box: boxTex, profile: profTex }
      if (currentBody.model) toast('Skin o\'zimiz yasagan kuzovlarga qo\'llanadi — boshqa kuzov tanlang')
      applySkinToBody()
      document.getElementById('selected-color-name').textContent = 'Custom skin'
      const badge = document.getElementById('skin-file-badge')
      badge.textContent = 'FAOL ✅'
      badge.className = 'text-[10px] font-mono-tech text-emerald-400 font-bold'
      document.getElementById('skin-file-name').textContent = file.name
      document.getElementById('skin-thumb-img').src = dataUrl
      document.getElementById('skin-preview-box').classList.remove('hidden')
      document.getElementById('btn-reset-skin').classList.remove('hidden')
    }
    img.src = dataUrl
  }
  reader.readAsDataURL(file)
}

function resetCustomSkin() {
  if (customSkin) { customSkin.box.dispose(); customSkin.profile.dispose() }
  customSkin = null
  setBody(simState.bodyId, true)
  const badge = document.getElementById('skin-file-badge')
  badge.textContent = 'Standart'
  badge.className = 'text-[10px] font-mono-tech text-slate-400'
  document.getElementById('skin-preview-box').classList.add('hidden')
  document.getElementById('btn-reset-skin').classList.add('hidden')
  document.getElementById('skin-upload-input').value = ''
}

// =========================================================================
// 7. REJIMLAR: X-RAY, KORPUS, TEPLOVIZOR, KAMERA, SAHNA
// =========================================================================
let targetBodyY = 0

function applyXray() {
  if (!currentBody) return
  currentBody.group.traverse((o) => {
    if (!o.isMesh || o.userData.compId === 'leds' || beamMeshes.includes(o)) return
    ;[].concat(o.material).forEach((mat) => {
      if (mat.userData.baseOpacity == null) {
        mat.userData.baseOpacity = mat.opacity
        mat.userData.baseTransparent = mat.transparent
      }
      mat.transparent = simState.xrayMode || mat.userData.baseTransparent
      mat.opacity = simState.xrayMode ? 0.22 : mat.userData.baseOpacity
      mat.depthWrite = !simState.xrayMode
      mat.needsUpdate = true
    })
  })
}

function toggleXray() {
  simState.xrayMode = !simState.xrayMode
  setToolOn('btn-xray', simState.xrayMode)
  applyXray()
}

function toggleExplode() {
  simState.exploded = !simState.exploded
  targetBodyY = simState.exploded ? 1.45 : 0
  setToolOn('btn-explode', simState.exploded)
}

function toggleThermal() {
  simState.thermalMode = !simState.thermalMode
  setToolOn('btn-thermal', simState.thermalMode)
}

function toggleFollowCam() {
  simState.followCam = !simState.followCam
  setToolOn('btn-follow', simState.followCam)
}

function applyEnvironment() {
  const b = gfxBright
  renderer.toneMappingExposure = b
  const isLab = simState.sceneMode === 'lab'
  if (isLab) {
    scene.background = new THREE.Color(0x0b1018)
    scene.fog = null
    scene.environment = envLab
    hemiLight.color.setHex(0xffffff)
    hemiLight.groundColor.setHex(0x334155)
    hemiLight.intensity = 0.7 * b
    dirLight.color.setHex(0xfff7ed)
    dirLight.intensity = 0.75 * b
    rimLight.intensity = 0.25 * b
    lab.lights.forEach((l) => (l.intensity = 0.42 * b))
  } else if (simState.isDayMode) {
    scene.background = new THREE.Color(0x7dd3fc)
    scene.fog = new THREE.FogExp2(0x93c5fd, 0.0042)
    scene.environment = envTrack
    hemiLight.color.setHex(0xffffff)
    hemiLight.groundColor.setHex(0x1e293b)
    hemiLight.intensity = 1.05 * b
    dirLight.color.setHex(0xf8fafc)
    dirLight.intensity = 1.35 * b
    rimLight.intensity = 0.48 * b
    lampBulbMat.color.setHex(0x64748b)
  } else {
    scene.background = new THREE.Color(0x0a1426)
    scene.fog = new THREE.FogExp2(0x0a1426, 0.0068)
    scene.environment = envTrack
    hemiLight.color.setHex(0xcbd5e1)
    hemiLight.groundColor.setHex(0x1e293b)
    hemiLight.intensity = 0.62 * b
    dirLight.color.setHex(0xf8fafc)
    dirLight.intensity = 0.95 * b
    rimLight.intensity = 0.42 * b
    lampBulbMat.color.setHex(0xfef08a)
  }
  const s = dirLight.shadow.camera
  const d = isLab ? 9 : 24
  s.left = -d; s.right = d; s.top = d; s.bottom = -d
  s.updateProjectionMatrix()
}

function setSceneMode(mode) {
  simState.sceneMode = mode
  const isLab = mode === 'lab'
  lab.group.visible = isLab
  envGroup.visible = !isLab
  carRoot.position.set(0, isLab ? LAB_CAR_Y : 0, 0)
  carRoot.quaternion.identity()
  carYaw = 0
  carSpeed = 0
  layoutWheels()
  if (!isLab) spawnVehicle()
  if (isLab && simState.autopilot) {
    simState.autopilot = false
    setToolOn('btn-autopilot', false)
    sonarGroup.visible = false
    setControl('throttle', 0)
    setControl('steer', 0)
  }
  simState.followCam = !isLab
  setToolOn('btn-follow', simState.followCam)
  controls.maxDistance = isLab ? 11 : 48
  document.getElementById('btn-scene-lab').classList.toggle('on', isLab)
  document.getElementById('btn-scene-track').classList.toggle('on', !isLab)
  document.getElementById('hud-title').textContent = isLab ? 'Laboratoriya • dinamometr stendi' : 'Sinov yo\'li • cannon.js fizikasi • R — tiklash'
  applyEnvironment()
  setCameraPreset('overview')
}

function setCameraPreset(preset) {
  if ((preset === 'bench' || preset === 'shelf' || preset === 'models') && simState.sceneMode !== 'lab') setSceneMode('lab')
  if (simState.fpvCam && preset !== 'overview') toggleFpvCam()
  const p = carRoot.position
  if (preset === 'overview') {
    if (simState.sceneMode === 'lab') {
      camera.position.set(5.4, 3.0, 6.3)
      controls.target.set(-0.4, 0.8, -0.6)
    } else {
      camera.position.set(p.x + 5.2, 3.1, p.z + 5.8)
      controls.target.set(p.x, 0.85, p.z)
    }
  } else if (preset === 'internal') {
    if (!simState.xrayMode && !simState.exploded) toggleXray()
    camera.position.set(p.x + 1.7, p.y + 2.3, p.z + 1.6)
    controls.target.set(p.x, 0.4, p.z)
  } else if (preset === 'bench') {
    camera.position.set(0.3, 2.5, -1.4)
    controls.target.set(-0.2, 1.05, lab.benchZ)
  } else if (preset === 'shelf') {
    camera.position.set(0.6, 3.1, 2.6)
    controls.target.set(lab.shelfX, 0.7, -0.2)
  } else if (preset === 'models') {
    camera.position.set(2.7, 2.5, 3.1)
    controls.target.set(lab.showcase.x, 2.05, lab.showcase.z)
  } else if (preset === 'remote') {
    camera.position.set(remoteGroup.position.x - 1.4, remoteGroup.position.y + 1.0, remoteGroup.position.z + 1.8)
    controls.target.copy(remoteGroup.position)
  } else if (preset === 'atomizer') {
    const v = BODY_DEFS[simState.bodyId].vapor
    camera.position.set(p.x + 2.2, p.y + v.y + 1.0, p.z + v.z - 2.2)
    controls.target.set(p.x + v.x, p.y + v.y + 0.3, p.z + v.z)
  }
  if (simState.sceneMode === 'lab' && (preset === 'overview' || preset === 'bench' || preset === 'shelf' || preset === 'models')) {
    if (simState.followCam) toggleFollowCam()
  }
  controls.update()
}

// =========================================================================
// 8. KOMPONENT PASPORTI
// =========================================================================
const componentData = {
  pcb: {
    title: 'JH2601R13V3 asosiy plata',
    tag: 'JH2601R13V3',
    desc: 'Haqiqiy FIDGO RC mashinasidagi yashil bir tomonlama SMD plata: 16-pinli RF+MCU kontroller, 2 dona 8-pinli H-Bridge drayver, mis antenna va rangli sim ulagichlaridan iborat.',
    formulas: ['• Plata kodi: JH2601R13V3 (2.4 GHz RX)', '• Simlar: Qizil/Qora (BAT), Yashil/Ko\'k (M1), Sariq/Oq (M2)', '• O\'rtacha kuchlanish: U_o\'rt = D × U_bat'],
  },
  battery: {
    title: 'Li-Ion 18650 akkumulyator + BMS',
    tag: '3.7V 1200mAh',
    desc: 'Tizimni doimiy kuchlanish bilan ta\'minlovchi litiy-ion element va DW01A himoya platasi. Kuchlanish 3.0V dan tushsa zanjir avtomatik uziladi.',
    formulas: ['• Ishlash vaqti: t = (C / I_sum) × 60 daq', '• Quvvat sarfi: P = U_bat × I_sum', '• Himoya chegarasi: U_min = 3.00 V (BMS Cutoff)'],
  },
  driveMotor: {
    title: 'Orqa tortuvchi 130 DC motor',
    tag: 'PWM 16 kHz',
    desc: 'Orqa g\'ildiraklarni harakatga keltiruvchi kollektorli dvigatel. Og\'irroq kuzov ko\'proq tok tortadi.',
    formulas: ['• Aylanish tezligi: n ≈ k_v × (D × U_bat)', '• Filtr kondensatori: C = 104 (0.1 µF)', '• Tiqilish (Stall) toki: I_stall ≈ 1450 mA'],
  },
  leds: {
    title: 'LED faralar',
    tag: 'R = 47 Ω',
    desc: 'Old yorug\'lik diodlari zanjiri. Tok cheklovchi rezistor qiymatini chap paneldagi parametrik laboratoriyada o\'zgartirish mumkin.',
    formulas: ['• Cheklovchi rezistor: R = (U_bat - U_f) / I_f', '• Nominal tok: (4.1V - 3.1V) / 47Ω ≈ 21.3 mA'],
  },
}

function selectComponent(compId) {
  simState.selectedComp = compId
  let info = componentData[compId]
  if (compId === 'body') {
    const d = BODY_DEFS[simState.bodyId]
    info = {
      title: 'Kuzov: ' + d.name,
      tag: `Cx ${d.cx.toFixed(2)}`,
      desc: d.desc,
      formulas: [
        `• Massa: ${d.mass} g, old yuza A = ${d.area} sm²`,
        `• Cx·A = ${(d.cx * d.area).toFixed(1)} sm² (kichik = silliq)`,
        `• v_max (PWM 100%) ≈ ${bodyVmax(simState.bodyId, 100).toFixed(1)} km/soat`,
        '• F_havo = ½ · ρ · Cx · A · v²',
      ],
    }
  }
  if (!info) return
  document.getElementById('insp-title').textContent = info.title
  document.getElementById('insp-tag').textContent = info.tag
  document.getElementById('insp-desc').textContent = info.desc
  document.getElementById('insp-formulas').innerHTML = info.formulas.map((f) => `<div>${f}</div>`).join('')
  updateMultimeterReading(compId)
}

let panelsVisible = true
function togglePanels() {
  panelsVisible = !panelsVisible
  document.getElementById('left-sidebar').style.transform = panelsVisible ? 'translateX(0)' : 'translateX(-120%)'
  document.getElementById('right-sidebar').style.transform = panelsVisible ? 'translateX(0)' : 'translateX(120%)'
}
function openSchematicModal() { document.getElementById('schematic-modal').classList.remove('hidden') }
function closeSchematicModal() { document.getElementById('schematic-modal').classList.add('hidden') }

function downloadBomTxt() {
  const d = BODY_DEFS[simState.bodyId]
  const c = lastCirc
  const report = [
    'FIDGO RC 3D LAB — ELEKTRONIKA SXEMALAR FANIDAN MUSTAQIL ISH HISOBOTI',
    '====================================================================',
    `Sahna: ${simState.sceneMode === 'lab' ? 'Laboratoriya (dinamometr stendi)' : 'Sinov yo\'li'}`,
    `Kuzov: ${d.name} (Cx = ${d.cx}, A = ${d.area} sm², massa = ${d.mass} g)`,
    `Maksimal tezlik (PWM ${simState.maxPwm}%): ${bodyVmax(simState.bodyId, simState.maxPwm).toFixed(1)} km/soat`,
    `Batareya kuchlanishi: ${simState.batteryVoltage.toFixed(2)} V`,
    `Umumiy yuklama toki: ${Math.round(simState.currentMa)} mA`,
    `LED cheklovchi rezistor: ${simState.ledResistorOhm} Ohm`,
    `Piezo rezonans chastotasi: ${simState.piezoFreqKhz.toFixed(1)} kHz (L = ${simState.lcInductanceUh} uH)`,
    `H-Bridge harorati: ${simState.chipTempC.toFixed(1)} °C`,
    '',
    'ZANJIR YECHIMI (MNA + Nyuton-Rafson):',
    `  Batareya EYuK E = ${c.E.toFixed(3)} V, klemma kuchlanishi U = ${c.V1.toFixed(3)} V, zaryad ${(c.soc * 100).toFixed(1)} %`,
    `  Batareya toki I = ${(c.iBat * 1000).toFixed(0)} mA, LED toki ${(c.iLed * 1000).toFixed(1)} mA (U_LED = ${c.V2.toFixed(3)} V)`,
    `  Motor toki ${(c.iMotor * 1000).toFixed(0)} mA, LC rezonans f0 = ${c.f0.toFixed(1)} kHz (K = ${(c.resK * 100).toFixed(0)} %)`,
    `  Nyuton iteratsiyalari: ${c.iters}, BMS: ${c.bms ? 'UZILGAN' : 'normal'}`,
    '',
    'HISOBLASH USULLARI:',
    '  1) Elektr zanjiri — tugun potensiallari usuli (MNA, Kirxgofning tok qonuni):',
    '     G·V = I tenglamalar tizimi Gauss usulida yechiladi.',
    '     LED (diod) nochiziqli: I = Is·(exp(U/(n·Vt)) − 1) — Nyuton-Rafson iteratsiyasi bilan.',
    '  2) Li-Ion batareya: EYuK zaryad darajasiga bog\'liq (OCV egri chizig\'i) + ichki qarshilik 0.12 Ω,',
    '     BMS 3.0 V da uzadi, TP4056 zaryadlovchi CC (1 A) / CV (4.2 V).',
    '  3) H-ko\'prik va DC motor: U_m = D·U − k_e·ω, I = U_m / (R_m + 2·R_ds), F = k_f·I.',
    '     Issiqlik: P = I²·2·R_ds, harorat birinchi tartibli RC model bilan.',
    '  4) Bug\' generatori: LC kontur, f0 = 1 / (2π·√(L·C)), rezonans egri chizig\'i (Q = 8).',
    '  5) Harakat: sinov yo\'lida cannon.js RaycastVehicle (prujina-amortizator osma, shina ishqalanishi,',
    '     og\'irlik markazi, to\'qnashuvlar); stendda m·dv/dt = F_motor − k·v² − F_g\'ildirash.',
    '',
    'Kuzovlar taqqoslamasi:',
    ...ALL_BODIES().map((id) => {
      const b = BODY_DEFS[id]
      return `  - ${b.name}${b.kind === 'model' ? ' (3D model)' : ''}: Cx=${b.cx}, A=${b.area} sm², m=${b.mass} g, v_max=${bodyVmax(id, 100).toFixed(1)} km/soat`
    }),
    '',
    'FOYDALANILGAN OCHIQ MANBALAR:',
    '  - three.js r128 (3D grafika) — MIT litsenziya',
    '  - cannon.js 0.6.2 (fizika dvigateli) — MIT litsenziya',
    '  - Kenney Car Kit (8 ta 3D mashina modeli, kenney.nl) — CC0 (erkin)',
    '  - Tailwind CSS (interfeys) — MIT litsenziya',
  ].join('\n')
  const blob = new Blob([report], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'FIDGO_RC_Lab_Hisobot.txt'
  a.click()
  URL.revokeObjectURL(url)
}

// =========================================================================
// 9. ELEKTRONIKA SIMULYATSIYASI, GRAFIKLAR, OSSILLOGRAF
// =========================================================================
const trendHistory = { current: [], temp: [], speed: [] }
for (let i = 0; i < 60; i++) {
  trendHistory.current.push(145)
  trendHistory.temp.push(26.4)
  trendHistory.speed.push(0)
}
let dynoPeak = 0

let lastCirc = null
let ledBurnWarned = false
let bmsWarned = false
let uiFrame = 0
const setText = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t }

// har kadrda: zanjir tenglamalari (MNA + Nyuton) yechiladi, natija telemetriya, fizika va displeylarga beriladi
function updateElectronicsSimulation(dt) {
  const def = BODY_DEFS[simState.bodyId]
  const duty = (simState.usbCharging ? 0 : simState.throttle) * (simState.maxPwm / 100)
  const c = Circuit.step({
    duty,
    speed: carSpeed,
    stall: simState.faults.stall,
    lights: simState.lightsOn,
    ledFault: simState.faults.ledBurn,
    Rled: simState.ledResistorOhm,
    vapor: simState.vaporOn,
    dryTank: simState.faults.dryTank,
    L_uH: simState.lcInductanceUh,
    usb: simState.usbCharging,
    lowBat: simState.faults.lowBat,
    sonar: simState.autopilot,
    dt,
  })
  lastCirc = c
  simState.currentPwm = c.bms || simState.usbCharging ? 0 : Math.round(Math.abs(duty) * 100)
  simState.batteryVoltage = c.V1
  simState.piezoFreqKhz = c.f0
  simState.chipTempC = c.tempC
  simState.currentMa = (simState.usbCharging ? c.iChg : c.iBat) * 1000

  const usbBanner = document.getElementById('usb-status-banner')
  if (simState.usbCharging) {
    usbLed.material.color.setHex(c.chgDone ? 0x10b981 : 0xef4444)
    usbBanner.textContent = c.chgDone ? 'TP4056 USB: TO\'LDI (4.20V yashil LED)' : `TP4056 USB: ${c.E < 4.17 ? 'CC 1.0 A' : 'CV 4.20 V'} — zaryad ${Math.round(c.soc * 100)}%`
    usbBanner.className = c.chgDone ? 'text-[10px] text-emerald-400' : 'text-[10px] text-amber-400'
  } else {
    usbBanner.textContent = `TP4056 USB: Uzilgan (Batareya ${Math.round(c.soc * 100)}%)`
    usbBanner.className = 'text-[10px] text-slate-400'
  }

  // LED fara: yorqinlik tokka bog'liq (20 mA = to'liq)
  beamMeshes.forEach((b) => {
    b.visible = c.ledOn && c.iLed > 0.002
    b.material.opacity = 0.22 * Math.min(1.3, c.iLed / 0.02)
  })
  if (c.ledOn) headLedMat.color.setRGB(1, 0.98, 0.76).multiplyScalar(0.35 + 0.65 * Math.min(1, c.iLed / 0.02))
  else headLedMat.color.setHex(0x334155)
  if (c.ledBurnt && !ledBurnWarned) toast(`LED kuydi! Tok ${(c.iLed * 1000).toFixed(0)} mA > 45 mA. Rezistorni ≥ 33 Ω qiling — LED almashtiriladi`)
  ledBurnWarned = c.ledBurnt
  if (c.bms && !bmsWarned) toast('BMS himoyasi: kuchlanish 3.0 V dan tushdi — zanjir uzildi')
  bmsWarned = c.bms

  const powerW = simState.usbCharging ? 0 : c.V1 * c.iBat
  const runtimeMin = c.iBat > 0.015 ? Math.round(((c.soc * Circuit.P.capacityAh) / c.iBat) * 60) : 999

  if (simState.thermalMode) {
    pcbBoard.material.color.setHSL(Math.max(0, 0.35 - (simState.chipTempC - 26) * 0.012), 0.9, 0.45)
    rearMotorMesh.material.color.setHSL(Math.max(0, 0.55 - (simState.chipTempC - 26) * 0.015), 0.85, 0.5)
  } else {
    pcbBoard.material.color.setHex(0x15803d)
    rearMotorMesh.material.color.setHex(0xe2e8f0)
  }

  simState.speedKmh = Math.abs(carSpeed) * 1.152
  const v = simState.speedKmh / 3.6
  simState.dragMn = 0.5 * 1.225 * def.cx * (def.area / 1e4) * v * v * 1000
  simState.torqueMnm = Math.abs(c.iMotor) * 15.3 // reduktor chiqishida: k_t · i · N
  const distFromRemote = carRoot.position.distanceTo(remoteGroup.position)
  simState.rfSignalDbm = Math.max(-95, Math.round(-38 - distFromRemote * 0.65))
  if (simState.sceneMode === 'lab') dynoPeak = Math.max(dynoPeak, simState.speedKmh)

  trendHistory.current.push(simState.currentMa); trendHistory.current.shift()
  trendHistory.temp.push(simState.chipTempC); trendHistory.temp.shift()
  trendHistory.speed.push(simState.speedKmh); trendHistory.speed.shift()

  // DOM har 4-kadrda yangilanadi
  if (uiFrame++ % 4 === 0) {
    const lay = def.wheels
    const motorRpm = Math.round((Math.abs(carSpeed) / (2 * Math.PI * lay.r)) * 60 * 9)
    setText('tel-voltage', simState.batteryVoltage.toFixed(2) + ' V')
    setText('tel-current', Math.round(simState.currentMa) + ' mA')
    setText('tel-power', powerW.toFixed(2) + ' W')
    setText('tel-runtime', `Ishlash vaqti: ~${runtimeMin} daq`)
    setText('tel-pwm', simState.currentPwm + ' %')
    setText('tel-rpm', `${motorRpm} RPM • 16 kHz`)
    setText('tel-temp', simState.chipTempC.toFixed(1) + ' °C')
    setText('tel-torque', `Moment: ${simState.torqueMnm.toFixed(1)} mN·m`)
    setText('tel-rf', `${simState.rfSignalDbm} dBm`)
    setText('tel-speed', `Tezlik: ${simState.speedKmh.toFixed(1)} km/soat`)
    setText('aero-vmax', bodyVmax(simState.bodyId, simState.maxPwm).toFixed(1) + ' km/h')
    setText('aero-drag', `F_havo = ½·ρ·Cx·A·v² = ${simState.dragMn.toFixed(0)} mN  (v = ${v.toFixed(1)} m/s)`)

    // MNA kartasi
    setText('mna-E', c.E.toFixed(3) + ' V')
    setText('mna-U', c.V1.toFixed(3) + ' V')
    setText('mna-ibat', (c.iBat * 1000).toFixed(0) + ' mA')
    setText('mna-iled', (c.iLed * 1000).toFixed(1) + ' mA')
    setText('mna-uled', (c.ledOn ? c.V2 : 0).toFixed(3) + ' V')
    setText('mna-imot', (c.iMotor * 1000).toFixed(0) + ' mA')
    setText('mna-emf', (Circuit.P.ke * (simState.faults.stall ? 0 : carSpeed)).toFixed(2) + ' V')
    setText('mna-f0', c.f0.toFixed(1) + ' kHz')
    setText('mna-k', (c.resK * 100).toFixed(0) + ' %')
    setText('mna-iter', String(c.iters))
    setText('mna-soc', (c.soc * 100).toFixed(1) + ' %')
    setText('mna-force', (c.force / 150 * 0.32).toFixed(2) + ' m/s²')

    // parametrik laboratoriya natijalari
    const iLedMa = c.iLed * 1000
    setText('whatif-r-val', `${simState.ledResistorOhm} Ω (${iLedMa.toFixed(1)} mA)`)
    setText('whatif-r-status', c.ledBurnt ? 'LED KUYDI! (I > 45 mA) — R ≥ 33 Ω qo\'ying' : iLedMa > 30 ? 'XAVFLI! Tok chegaraga yaqin' : iLedMa > 0 && iLedMa < 15 ? 'Tejamkor xira yorug\'lik' : iLedMa > 0 ? 'Optimal yorqinlik (Nominal)' : 'LED o\'chiq')
    setText('whatif-l-val', `${simState.lcInductanceUh} µH → ${c.f0.toFixed(1)} kHz`)
    setText('whatif-l-status', c.resK > 0.55 ? `Rezonansda: K = ${(c.resK * 100).toFixed(0)}% (Bug' faol)` : `Rezonansdan chiqdi: K = ${(c.resK * 100).toFixed(0)}% (Bug' to'xtadi)`)

    const badge = document.getElementById('system-status-badge')
    const hasFault = c.bms || c.ledBurnt || simState.faults.lowBat || simState.faults.dryTank || simState.faults.stall || simState.faults.ledBurn
    if (hasFault) {
      badge.className = 'text-[10px] font-mono-tech px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center gap-1'
      badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-rose-400 status-dot"></span> ${c.bms ? 'BMS UZDI' : 'HIMOYA / XATO'}`
    } else {
      badge.className = 'text-[10px] font-mono-tech px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1'
      badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot"></span> NORMAL'
    }
    updateMultimeterReading(simState.selectedComp)
  }
  updateQuizProgress(c.iLed * 1000)
  return powerW
}

function updateMultimeterReading(compId) {
  const readoutEl = document.getElementById('mm-readout')
  const nodeEl = document.getElementById('mm-node-name')
  const modeEl = document.getElementById('mm-mode-tag')
  if (compId === 'battery') {
    modeEl.textContent = 'DC VOLT (V)'
    readoutEl.textContent = `${simState.batteryVoltage.toFixed(2)} V`
    nodeEl.textContent = 'Nuqta: Li-Ion 18650 (BAT+ / GND)'
  } else if (compId === 'driveMotor') {
    modeEl.textContent = 'PWM VOLT (V)'
    readoutEl.textContent = `${((simState.currentPwm / 100) * simState.batteryVoltage).toFixed(2)} V`
    nodeEl.textContent = 'Nuqta: 130 DC motor (M1+ / M1-)'
  } else if (compId === 'leds') {
    modeEl.textContent = 'LED VOLT (V)'
    readoutEl.textContent = `${(lastCirc && lastCirc.ledOn ? lastCirc.V2 : 0).toFixed(2)} V`
    nodeEl.textContent = `Nuqta: old LED faralar (${simState.ledResistorOhm}Ω)`
  } else {
    modeEl.textContent = 'MCU 3.3V LDO'
    readoutEl.textContent = lastCirc && lastCirc.bms ? '0.00 V' : '3.30 V'
    nodeEl.textContent = 'Nuqta: JH2601R13V3 plata (VCC)'
  }
}

function updateQuizProgress(ledCurrent) {
  const setDone = (id, done) => {
    const el = document.querySelector(`#${id} .task-badge`)
    if (el && done) {
      el.textContent = 'BAJARILDI ✅'
      el.className = 'task-badge font-mono-tech text-emerald-400 whitespace-nowrap'
    }
  }
  if (ledCurrent > 0 && ledCurrent < 15) setDone('task-1', true)
  if (Math.abs(simState.piezoFreqKhz - 113.1) <= 5 && lastCirc.vaporOn) setDone('task-2', true)
  if (lastCirc.bms) setDone('task-3', true)
  if (simState.sceneMode === 'lab' && simState.speedKmh >= 20) setDone('task-4', true)
  if (simState.usbCharging) setDone('task-5', true)
  if (simState.bodyChanged) setDone('task-6', true)
}

function drawRadarHud() {
  const canvas = document.getElementById('radar-canvas')
  const ctx = canvas.getContext('2d')
  const w = canvas.width
  const h = canvas.height
  const cx = w / 2
  const cy = h / 2
  ctx.clearRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)'
  ctx.lineWidth = 1
  ;[14, 26, 36].forEach((r) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke() })
  ctx.beginPath(); ctx.moveTo(cx, 2); ctx.lineTo(cx, h - 2); ctx.moveTo(2, cy); ctx.lineTo(w - 2, cy); ctx.stroke()
  ctx.fillStyle = '#f59e0b'
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill()
  const vx = cx + Math.max(-32, Math.min(32, carRoot.position.x * 0.45))
  const vz = cy + Math.max(-32, Math.min(32, carRoot.position.z * 0.45))
  ctx.fillStyle = '#38bdf8'
  ctx.beginPath(); ctx.arc(vx, vz, 3.8, 0, Math.PI * 2); ctx.fill()
  document.getElementById('hud-speed-val').textContent = simState.speedKmh.toFixed(1)
  document.getElementById('hud-dist-val').textContent = carRoot.position.distanceTo(remoteGroup.position).toFixed(1)
}

function drawTelemetryChart() {
  const canvas = document.getElementById('telemetry-chart-canvas')
  const ctx = canvas.getContext('2d')
  const w = (canvas.width = canvas.clientWidth || 300)
  const h = (canvas.height = canvas.clientHeight || 96)
  ctx.clearRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)'
  ctx.lineWidth = 1
  for (let y = 24; y < h; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
  function plotSeries(arr, maxVal, color) {
    ctx.beginPath()
    ctx.strokeStyle = color
    ctx.lineWidth = 1.8
    arr.forEach((v, i) => {
      const x = (i / (arr.length - 1)) * w
      const y = h - 8 - Math.min(1, v / maxVal) * (h - 16)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()
  }
  plotSeries(trendHistory.current, 1600, '#fbbf24')
  plotSeries(trendHistory.temp, 80, '#fb7185')
  plotSeries(trendHistory.speed, 30, '#38bdf8')
}

let oscPhase = 0
const oscCanvas = document.getElementById('oscilloscope-canvas')
function drawOscilloscope() {
  const ctx = oscCanvas.getContext('2d')
  const w = oscCanvas.clientWidth || 340
  const h = oscCanvas.clientHeight || 128
  if (oscCanvas.width !== w) oscCanvas.width = w
  if (oscCanvas.height !== h) oscCanvas.height = h
  ctx.fillStyle = '#050811'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.9)'
  ctx.lineWidth = 1
  for (let x = 0; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
  for (let y = 0; y < h; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
  oscPhase += 0.14
  ctx.beginPath()
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 2
  const duty = simState.currentPwm / 100
  for (let x = 0; x < w; x++) {
    const cycle = (x * 0.045 + oscPhase * 0.3) % 1
    const y = duty > 0 && cycle < duty ? 18 : 46
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.beginPath()
  ctx.strokeStyle = '#f59e0b'
  ctx.lineWidth = 1.6
  const amp = lastCirc && lastCirc.vaporOn ? 2 + 14 * lastCirc.resK : lastCirc && simState.vaporOn ? 2 + 6 * lastCirc.resK : 1
  for (let x = 0; x < w; x++) {
    const y = 78 + Math.sin(x * 0.28 + oscPhase * 2.5) * amp
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.beginPath()
  ctx.strokeStyle = '#10b981'
  ctx.lineWidth = 1.8
  const batY = h - 14 - ((simState.batteryVoltage - 2.8) / 1.5) * 16
  ctx.moveTo(0, batY)
  ctx.lineTo(w, batY)
  ctx.stroke()
}

function drawRfSpectrum() {
  const canvas = document.getElementById('rf-spectrum-canvas')
  const ctx = canvas.getContext('2d')
  const w = (canvas.width = canvas.clientWidth || 300)
  const h = (canvas.height = canvas.clientHeight || 80)
  ctx.clearRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.6)'
  ctx.lineWidth = 1
  for (let y = 20; y < h; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
  const badge = document.getElementById('rf-channel-badge')
  if (simState.faults.rfNoise && Math.random() < 0.08) {
    simState.rfChannel = 10 + Math.floor(Math.random() * 68)
    badge.textContent = `FHSS HOP: CH-${simState.rfChannel} (${2400 + simState.rfChannel} MHz)`
  } else if (!simState.faults.rfNoise) {
    simState.rfChannel = 14
    badge.textContent = 'CH-14 (2414 MHz)'
  }
  const centerRatio = simState.rfChannel / 80
  ctx.beginPath()
  for (let x = 0; x < w; x++) {
    const dist = Math.abs(x / w - centerRatio)
    const carrier = Math.exp(-(dist * dist) / 0.0012) * (h - 18)
    const noiseFloor = (simState.faults.rfNoise ? 22 : 6) * Math.random()
    const y = h - 6 - Math.min(h - 10, carrier + noiseFloor)
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = simState.faults.rfNoise ? '#f59e0b' : '#38bdf8'
  ctx.lineWidth = 2
  ctx.stroke()
}

// =========================================================================
// 10. SICHQONCHA VA KLAVIATURA
// =========================================================================
const raycaster = new THREE.Raycaster()
const mouseVec = new THREE.Vector2()
let downAt = null
renderer.domElement.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]))
renderer.domElement.addEventListener('pointerup', (event) => {
  if (!downAt || Math.hypot(event.clientX - downAt[0], event.clientY - downAt[1]) > 6) return
  const rect = renderer.domElement.getBoundingClientRect()
  mouseVec.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
  mouseVec.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(mouseVec, camera)
  const targets = [...clickableParts]
  if (!simState.xrayMode && !simState.exploded) targets.push(...bodyMeshes)
  if (simState.sceneMode === 'lab') targets.push(...lab.pickables)
  const hits = raycaster.intersectObjects(targets, false)
  if (!hits.length) return
  const ud = hits[0].object.userData
  if (ud.bodyId) setBody(ud.bodyId)
  else if (ud.compId) selectComponent(ud.compId)
})

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return
  const k = e.key.toLowerCase()
  if (k === 'w' || e.key === 'ArrowUp') setControl('throttle', 1)
  if (k === 's' || e.key === 'ArrowDown') setControl('throttle', -1)
  if (k === 'a' || e.key === 'ArrowLeft') setControl('steer', -1)
  if (k === 'd' || e.key === 'ArrowRight') setControl('steer', 1)
  if (e.code === 'Space') { e.preventDefault(); toggleVapor() }
  if (k === 'l') toggleLights()
  if (k === 'r') resetCar()
})
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase()
  if (k === 'w' || k === 's' || e.key === 'ArrowUp' || e.key === 'ArrowDown') setControl('throttle', 0)
  if (k === 'a' || k === 'd' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') setControl('steer', 0)
})

// =========================================================================
// 11. ASOSIY SIKL
// =========================================================================
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const clock = new THREE.Clock()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _fwd = new THREE.Vector3()
let wheelSpin = 0
let flipTimer = 0
let lastGridX = null
let lastGridZ = null
let lastCrash = 0
let labAccel = 0

function resetCar() {
  if (simState.sceneMode !== 'track') return
  Phys.reset({ x: carRoot.position.x, y: 0, z: carRoot.position.z, yaw: carYaw })
  toast('Mashina yo\'lga qaytarildi')
}

Phys.onCrash((v) => {
  const now = performance.now()
  if (now - lastCrash < 1500) return
  lastCrash = now
  toast(`To'qnashuv! Zarba tezligi ${(v * 1.152).toFixed(1)} km/soat`)
})

// shahar bloklarini mashina atrofiga ko'chirish (va ularning qattiq jismlarini)
function recenterCity() {
  const gx0 = Math.round(carRoot.position.x / BLOCK_STEP) * BLOCK_STEP
  const gz0 = Math.round(carRoot.position.z / BLOCK_STEP) * BLOCK_STEP
  grassGround.position.set(carRoot.position.x, 0, carRoot.position.z)
  if (gx0 === lastGridX && gz0 === lastGridZ) return
  lastGridX = gx0
  lastGridZ = gz0
  cityRoadsNS.forEach((r, idx) => r.position.set(gx0 + (idx - 4) * BLOCK_STEP, 0.01, gz0))
  cityRoadsEW.forEach((r, idx) => r.position.set(gx0, 0.012, gz0 + (idx - 4) * BLOCK_STEP))
  let sIdx = 0
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 3; gz++) {
      const sec = citySectors[sIdx++]
      sec.position.set(gx0 + gx * BLOCK_STEP + BLOCK_STEP / 2, 0, gz0 + gz * BLOCK_STEP + BLOCK_STEP / 2)
      syncSectorColliders(sec)
    }
  }
}

function animate() {
  requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  const def = BODY_DEFS[simState.bodyId]
  const lay = def.wheels
  const inLab = simState.sceneMode === 'lab'
  const bmsOff = lastCirc && lastCirc.bms

  // Avtopilot: o'ng qator chizig'i bo'ylab (PD-rostlagich)
  const sBanner = document.getElementById('sonar-status-banner')
  if (simState.autopilot && !inLab && !bmsOff && !simState.usbCharging) {
    const roadCenterX = Math.round(carRoot.position.x / BLOCK_STEP) * BLOCK_STEP
    const dirSign = Math.cos(carYaw) >= 0 ? 1 : -1
    const lateralErr = roadCenterX + dirSign * 2.35 - carRoot.position.x
    let angleDiff = (dirSign > 0 ? 0 : Math.PI) - carYaw
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2
    simState.steer = Math.max(-1, Math.min(1, -(lateralErr * dirSign * 0.3 + angleDiff * 1.6)))
    simState.throttle = 0.68
    simState.sonarDistCm = 240
    sBanner.textContent = `1-polosa avtopilot: chiziqda (og'ish: ${Math.round(Math.abs(lateralErr) * 32)} sm) • Sonar: 240 sm`
  } else {
    sBanner.textContent = inLab ? `Dinamometr: eng yuqori tezlik ${dynoPeak.toFixed(1)} km/soat` : 'HC-SR04 Sonar: kutish rejimi'
  }

  // rul (servo inertsiyasi bilan)
  const effectiveSteer = !bmsOff ? simState.steer : 0
  const targetSteer = -effectiveSteer * ((simState.maxSteerDeg * Math.PI) / 180)
  currentSteerAngle += (targetSteer - currentSteerAngle) * (1 - Math.exp(-dt * 14))
  frontSteerPivots.forEach((p) => (p.rotation.y = currentSteerAngle))
  document.getElementById('live-steer-deg').textContent = Math.round((-currentSteerAngle * 180) / Math.PI) + '°'

  // elektr zanjiri -> motor kuchi
  const powerW = updateElectronicsSimulation(dt)
  const force = lastCirc.force
  const dragK = dragKOf(def)

  if (inLab) {
    // dinamometr: m·dv/dt = F_motor − k·v·|v| − F_g'ildirash (roliklar inersiyasi +25%)
    const m = (def.mass / 460) * 150 * 1.25
    let f = force - dragK * carSpeed * Math.abs(carSpeed)
    if (Math.abs(carSpeed) > 0.05) f -= F_ROLL * Math.sign(carSpeed)
    else if (Math.abs(force) <= F_ROLL) { f = 0; carSpeed = 0 }
    const a = f / m
    carSpeed += a * dt
    labAccel += (a - labAccel) * 0.2
    carRoot.position.set(0, LAB_CAR_Y, 0)
    carRoot.quaternion.identity()
    carYaw = 0
    lab.rollers.forEach((r) => (r.rotation.x -= (carSpeed * dt) / 0.13))
    if (Math.abs(carSpeed) > 1.5) chassisBounceVel += (Math.random() - 0.5) * Math.abs(carSpeed) * 0.0006
  } else {
    // sinov yo'li: cannon.js RaycastVehicle
    const steerPhys = Math.max(-0.6, Math.min(0.6, currentSteerAngle)) / (1 + Math.abs(carSpeed) / 30)
    Phys.drive({ force, steer: steerPhys, brake: simState.throttle === 0 || bmsOff ? 1.0 : 0, dragK })
    Phys.step(dt)
    Phys.carTransform(_p, _q)
    carRoot.position.copy(_p)
    carRoot.quaternion.copy(_q)
    carRoot.updateMatrixWorld(true)
    carSpeed = Phys.forwardSpeed()
    _fwd.set(0, 0, 1).applyQuaternion(_q)
    carYaw = Math.atan2(_fwd.x, _fwd.z)
    // g'ildiraklar osmasi: fizikadagi haqiqiy holat
    for (let i = 0; i < 4; i++) {
      Phys.wheelWorld(i, _p)
      carRoot.worldToLocal(_p)
      carWheelPivots[i].position.y = _p.y
    }
    recenterCity()
    if (Phys.isFlipped()) {
      flipTimer += dt
      if (flipTimer > 2.5) {
        flipTimer = 0
        resetCar()
      }
    } else flipTimer = 0
  }

  wheelSpin += (carSpeed * dt) / lay.r
  wheels.forEach((w) => (w.rotation.x = wheelSpin))

  electronDots.forEach((ed) => {
    const curve = wireCurves[ed.curveIndex]
    let flowSpeed
    if (ed.type === 'motor') flowSpeed = lastCirc.iMotor * 0.02
    else if (ed.type === 'steer') flowSpeed = simState.steer * 0.025
    else flowSpeed = (simState.currentMa / 1000) * 0.025
    ed.progress = (ed.progress + flowSpeed + 10) % 1
    ed.mesh.position.copy(curve.getPointAt(ed.progress))
    ed.mesh.visible = !bmsOff && Math.abs(flowSpeed) > 0.0008
  })

  updateAudioEngine(carSpeed / 18, lastCirc.vaporOn)

  // kuzov tebranishi: stendda soddalashtirilgan, yo'lda — fizika o'zi qiladi
  const bounceForce = -0.18 * chassisBounceY
  chassisBounceVel = (chassisBounceVel + bounceForce) * 0.76
  chassisBounceY += chassisBounceVel
  const targetPitch = inLab ? -labAccel * 0.006 : 0
  chassisPitch += (targetPitch - chassisPitch) * 0.18
  chassisRoll += (0 - chassisRoll) * 0.18
  chassisGroup.position.y = chassisBounceY
  chassisGroup.rotation.x = chassisPitch
  chassisGroup.rotation.z = chassisRoll
  bodyShellGroup.position.y += (targetBodyY + chassisBounceY - bodyShellGroup.position.y) * 0.22
  bodyShellGroup.rotation.x = chassisPitch
  bodyShellGroup.rotation.z = chassisRoll

  suspensionStruts.forEach((st, idx) => {
    const isFront = idx < 2
    const pitchComp = isFront ? chassisPitch * 0.6 : -chassisPitch * 0.6
    const wheelUp = carWheelPivots[idx].position.y - lay.r
    const compFactor = Math.max(0.55, Math.min(1.35, 1.0 - chassisBounceY * 1.8 + pitchComp - wheelUp * 3))
    st.coilGroup.scale.y = compFactor
    st.strutGroup.position.y = 0.28 - (1 - compFactor) * 0.14
  })

  const t = performance.now() * 0.003
  sonarWaves.forEach((arc, i) => {
    const ph = (t * 1.1 + i * 0.33) % 1
    arc.scale.setScalar(0.6 + ph * 4.5)
    arc.material.opacity = (1 - ph) * 0.65
  })
  if (inLab) {
    remoteGroup.position.copy(lab.remoteSpot)
    remoteGroup.rotation.set(0, 0.4, 0)
    remoteGroup.scale.setScalar(0.45)
  } else {
    remoteGroup.scale.setScalar(1)
    remoteGroup.position.set(carRoot.position.x - 3.6, 0.95 + Math.sin(t * 1.4) * 0.06, carRoot.position.z + 2.2)
    remoteGroup.lookAt(carRoot.position.x, 0.8, carRoot.position.z)
  }
  rfWaves.forEach((ring, i) => {
    const phase = (t * 0.7 + i * 0.33) % 1
    ring.scale.setScalar(0.4 + phase * 2.4)
    ring.material.opacity = (1 - phase) * 0.45
  })

  const vp0 = def.vapor
  const vaporNow = lastCirc.vaporOn
  vaporParticles.forEach((vp, idx) => {
    vp.visible = vaporNow
    if (vaporNow) {
      const phase = (t * 0.9 + idx / vaporParticles.length) % 1
      vp.position.set(vp0.x + Math.sin(idx * 1.7) * 0.06, vp0.y + phase * vp0.up + bodyShellGroup.position.y, vp0.z - phase * vp0.back)
      vp.scale.setScalar((0.5 + phase * 1.4) * (0.4 + 0.6 * lastCirc.resK))
      vp.material.opacity = (1 - phase) * 0.42
    }
  })

  // soya yorug'ligi mashina bilan birga yuradi
  if (inLab) {
    dirLight.position.set(4, 11, 5)
    dirLight.target.position.set(0, 0, 0)
  } else {
    dirLight.position.set(carRoot.position.x + 16, 26, carRoot.position.z + 14)
    dirLight.target.position.copy(carRoot.position)
  }

  if (simState.fpvCam) {
    const fpvOffset = new THREE.Vector3(0, 1.05 + lay.r - 0.35, 0.25).applyAxisAngle(Y_AXIS, carYaw)
    const lookOffset = new THREE.Vector3(0, 0.85, 8.0).applyAxisAngle(Y_AXIS, carYaw)
    camera.position.lerp(carRoot.position.clone().add(fpvOffset), 0.35)
    controls.target.lerp(carRoot.position.clone().add(lookOffset), 0.35)
    controls.update()
    const deg = Math.round(((((carYaw * 180) / Math.PI) % 360) + 360) % 360)
    document.getElementById('fpv-heading').textContent = `HDG: ${String(deg).padStart(3, '0')}°`
    document.getElementById('fpv-spd').textContent = `SPD: ${simState.speedKmh.toFixed(1)} KM/H`
    document.getElementById('fpv-bat').textContent = `BAT: ${simState.batteryVoltage.toFixed(2)}V`
    document.getElementById('fpv-mode-text').textContent = simState.autopilot ? 'MODE: AUTOPILOT' : inLab ? 'MODE: DYNO TEST' : 'MODE: MANUAL RC'
    document.getElementById('fpv-sonar').textContent = `SONAR: ${simState.sonarDistCm} CM`
  } else if (simState.followCam) {
    const kc = Math.max(1, lay.r / 0.35) // katta modellar uchun kamera uzoqroq
    const behind = new THREE.Vector3(1.65 * kc, 2.05 * kc, -4.35 * kc).applyAxisAngle(Y_AXIS, carYaw)
    camera.position.lerp(carRoot.position.clone().add(behind), 0.08)
    controls.target.lerp(new THREE.Vector3(carRoot.position.x, carRoot.position.y + 0.78, carRoot.position.z), 0.16)
    controls.update()
  } else {
    controls.update()
  }

  drawRadarHud()
  drawTelemetryChart()
  drawOscilloscope()
  drawRfSpectrum()
  if (inLab) {
    lab.update({
      oscCanvas,
      voltage: simState.batteryVoltage,
      currentMa: simState.currentMa,
      mmText: document.getElementById('mm-readout').textContent,
      bodyId: simState.bodyId,
      body: def.short,
      speed: simState.speedKmh,
      power: powerW,
      drag: simState.dragMn,
      max: bodyVmax(simState.bodyId, simState.maxPwm),
    })
  }

  if (composer && useComposer) composer.render()
  else renderer.render(scene, camera)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
  resizeComposer()
})

// app.js modellar yuklangandan keyin ulanadi (index.html), shuning uchun darhol ishga tushadi
function initApp() {
  buildComposer()
  buildBodyCards()
  setBody('karton', true)
  simState.bodyChanged = false
  updateWhatIfParams()
  setSceneMode('lab')
  const loader = document.getElementById('loading-screen')
  if (loader) loader.remove()
  animate()
}
initApp()
