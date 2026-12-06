// FIDGO Konstruktor — sahna, sinov maydoni, sensorlar, topshiriqlar va interfeys.

// =========================================================================
// 1. HOLAT VA SAQLASH
// =========================================================================
const DEFAULT_CFG = { chassis: 'std', motor: 'm130', battery: 'b1s', wheel: 'std', body: 'none' }
const cfg = { ...DEFAULT_CFG }
const STORE = 'fidgo-konstruktor-v1'
try {
  const saved = JSON.parse(localStorage.getItem(STORE) || 'null')
  if (saved) {
    Object.assign(cfg, saved.cfg || {})
    KWiring.load(saved.wiring)
    if (saved.program) KBlocks.load(saved.program)
  }
} catch (e) { /* saqlov yo'q */ }
function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ cfg, wiring: KWiring.serialize(), program: KBlocks.serialize() })) } catch (e) { /* xotira to'la */ }
}

let toastT = 0
function toast(msg) {
  const el = document.getElementById('toast')
  el.textContent = msg
  el.classList.remove('hidden')
  clearTimeout(toastT)
  toastT = setTimeout(() => el.classList.add('hidden'), 2800)
}

// =========================================================================
// 2. RENDERER VA SAHNA
// =========================================================================
const view = document.getElementById('view3d')
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.95
renderer.outputEncoding = THREE.sRGBEncoding
view.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b1018)
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300)
const controls = new THREE.OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.maxPolarAngle = Math.PI / 2 - 0.03

scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 0.55))
const sun = new THREE.DirectionalLight(0xfff7ed, 0.9)
sun.position.set(8, 16, 6)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
const sc = sun.shadow.camera
sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.far = 60
scene.add(sun, sun.target)

function resize() {
  const w = view.clientWidth || 800
  const h = view.clientHeight || 600
  renderer.setSize(w, h)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

// ---------- ish stoli (yig'ish rejimi) ----------
const bench = new THREE.Group()
scene.add(bench)
{
  const top = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.3, 64), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.3 }))
  top.position.y = -0.15
  top.receiveShadow = true
  bench.add(top)
  const grid = new THREE.GridHelper(8, 32, 0x22d3ee, 0x334155)
  grid.position.y = 0.002
  grid.material.transparent = true
  grid.material.opacity = 0.35
  bench.add(grid)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.03, 8, 96), new THREE.MeshBasicMaterial({ color: 0x22d3ee }))
  ring.rotation.x = Math.PI / 2
  bench.add(ring)
}

// ---------- sinov maydoni ----------
const arena = new THREE.Group()
arena.visible = false
scene.add(arena)
const AW = 18 // yarim kenglik (x)
const AD = 22 // yarim uzunlik (z)
// chiziq trassasi: stadion shakli (ikki to'g'ri + ikki yarim aylana)
const TRACK = { R: 6, S: 14, half: 0.16 }
const trackPts = (() => {
  const pts = []
  const { R, S } = TRACK
  const n = 60
  for (let i = 0; i <= n; i++) pts.push([R, -S / 2 + (S * i) / n])
  for (let i = 1; i <= n; i++) { const a = (Math.PI * i) / n; pts.push([R * Math.cos(a), S / 2 + R * Math.sin(a)]) }
  for (let i = 1; i <= n; i++) pts.push([-R, S / 2 - (S * i) / n])
  for (let i = 1; i < n; i++) { const a = Math.PI + (Math.PI * i) / n; pts.push([R * Math.cos(a), -S / 2 + R * Math.sin(a)]) }
  return pts
})()
const trackLen = trackPts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - trackPts[i - 1][0], p[1] - trackPts[i - 1][1]) : 0), 0) + Math.hypot(trackPts[0][0] - trackPts[trackPts.length - 1][0], trackPts[0][1] - trackPts[trackPts.length - 1][1])

function nearestTrack(x, z) {
  let best = 1e9
  let bi = 0
  for (let i = 0; i < trackPts.length; i++) {
    const a = trackPts[i]
    const b = trackPts[(i + 1) % trackPts.length]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
    const d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z)
    if (d < best) { best = d; bi = i + t }
  }
  return { d: best, idx: bi }
}

function floorTexture(withLine) {
  const c = document.createElement('canvas')
  c.width = c.height = 2048
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#d6d3d1'
  ctx.fillRect(0, 0, 2048, 2048)
  ctx.strokeStyle = 'rgba(120,113,108,0.35)'
  ctx.lineWidth = 2
  const toPx = (x, z) => [((x + AD) / (2 * AD)) * 2048, ((z + AD) / (2 * AD)) * 2048]
  for (let g = -AD; g <= AD; g += 2) {
    const [a] = toPx(g, 0)
    ctx.beginPath(); ctx.moveTo(a, 0); ctx.lineTo(a, 2048); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, a); ctx.lineTo(2048, a); ctx.stroke()
  }
  if (withLine) {
    ctx.strokeStyle = '#0a0a0a'
    ctx.lineWidth = ((TRACK.half * 2) / (2 * AD)) * 2048
    ctx.lineJoin = 'round'
    ctx.beginPath()
    trackPts.forEach(([x, z], i) => { const [px, pz] = toPx(x, z); i ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz) })
    ctx.closePath()
    ctx.stroke()
    // start chizig'i
    const [sx, sz] = toPx(TRACK.R, 0)
    ctx.fillStyle = '#16a34a'
    ctx.fillRect(sx - 30, sz - 4, 60, 8)
  }
  const t = new THREE.CanvasTexture(c)
  t.encoding = THREE.sRGBEncoding
  t.anisotropy = 8
  return t
}
const floorTexLine = floorTexture(true)
const floorTexPlain = floorTexture(false)
// pol kvadrat: AD x AD (x bo'yicha ham AD gacha chiziladi, devorlar AW da)
const floorMat = new THREE.MeshStandardMaterial({ map: floorTexLine, roughness: 0.8 })
const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * AD, 2 * AD), floorMat)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
arena.add(floor)
const outer = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.95 }))
outer.rotation.x = -Math.PI / 2
outer.position.y = -0.01
arena.add(outer)

const sonarTargets = [] // sonar "ko'radigan" jismlar
const wallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })
function addWall(w, h, d, x, z, mat = wallMat, group = arena) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, h / 2, z)
  m.castShadow = true
  m.receiveShadow = true
  group.add(m)
  sonarTargets.push(m)
  const b = Phys.staticBox(w / 2, h / 2, d / 2, x, h / 2, z, 0, 'building')
  return { mesh: m, body: b }
}
addWall(2 * AW + 0.6, 1.2, 0.3, 0, AD)
addWall(2 * AW + 0.6, 1.2, 0.3, 0, -AD)
addWall(0.3, 1.2, 2 * AD, AW, 0)
addWall(0.3, 1.2, 2 * AD, -AW, 0)

// ---------- topshiriqlar ----------
const MISSIONS = {
  free: {
    name: 'Erkin sinov',
    line: true,
    start: { x: TRACK.R, z: -2, yaw: 0 },
    desc: 'Maydonda chiziq trassasi va bir nechta to\'siq bor. Istalgan dasturni sinab ko\'ring. Topshiriq shartlari yo\'q.',
    obstacles: [[-12, -15, 2.5, 2.5], [12, 15, 2.5, 2.5], [-12, 15, 2, 4], [12, -15, 4, 2]],
  },
  obstacle: {
    name: 'To\'siqdan qochish',
    line: false,
    start: { x: 0, z: -18, yaw: 0 },
    desc: '<b>Shart:</b> 45 soniya davomida <b>hech narsaga urilmasdan</b> yurish va kamida 8 m masofa bosish.<br><b>Kerak:</b> sonar (HC-SR04). Shablon: "To\'siqdan qochish".<br><b>Maslahat:</b> to\'siqqa qancha masofada burilishni o\'zgartirib ko\'ring.',
    obstacles: [[-6, -10, 3, 1.5], [7, -6, 2, 3], [-2, 0, 3, 3], [-11, 6, 2.5, 2.5], [9, 8, 3, 2], [0, 13, 4, 1.5], [-8, 17, 2, 2], [12, 18, 2, 2], [13, -16, 2, 2], [-13, -17, 2.5, 2]],
  },
  line: {
    name: 'Chiziq bo\'ylab',
    line: true,
    start: { x: TRACK.R, z: -2, yaw: 0 },
    desc: '<b>Shart:</b> qora chiziq bo\'ylab <b>to\'liq bir aylana</b> yurish. Chiziqdan 3 soniyadan ortiq chiqib ketmaslik.<br><b>Kerak:</b> ikkala IR sensor. Shablon: "Chiziq bo\'ylab yurish".<br><b>Maslahat:</b> tezlik katta bo\'lsa burilishda chiziqdan chiqib ketadi — tezlikni kamaytiring yoki uzun shassi oling.',
    obstacles: [],
  },
  tunnel: {
    name: 'Tunnel: avtomatik faralar',
    line: false,
    start: { x: 0, z: -18, yaw: 0 },
    desc: '<b>Shart:</b> qorong\'i tunneldan o\'tish. Tunnel ichida faralar vaqtning kamida 80 % qismida yonib tursin, chiqqandan so\'ng 2 soniyada o\'chsin.<br><b>Kerak:</b> LDR (yorug\'lik sensori) va LED faralar. Shablon: "Avtomatik faralar".',
    obstacles: [],
    tunnel: true,
  },
}
let mission = 'obstacle'
let missionBodies = []
const missionGroup = new THREE.Group()
arena.add(missionGroup)
const TUN = { z0: -6, z1: 6, w: 4.2 }

function buildMission() {
  missionBodies.forEach((b) => Phys.world.remove(b))
  missionBodies = []
  for (let i = sonarTargets.length - 1; i >= 4; i--) sonarTargets.splice(i, 1)
  while (missionGroup.children.length) missionGroup.remove(missionGroup.children[0])
  const m = MISSIONS[mission]
  floorMat.map = m.line ? floorTexLine : floorTexPlain
  floorMat.needsUpdate = true
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
  m.obstacles.forEach(([x, z, w, d]) => missionBodies.push(addWall(w, 1.4, d, x, z, boxMat, missionGroup).body))
  if (m.tunnel) {
    const tMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    const len = TUN.z1 - TUN.z0
    const zc = (TUN.z0 + TUN.z1) / 2
    missionBodies.push(addWall(0.4, 2.6, len, -TUN.w / 2 - 0.2, zc, tMat, missionGroup).body)
    missionBodies.push(addWall(0.4, 2.6, len, TUN.w / 2 + 0.2, zc, tMat, missionGroup).body)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(TUN.w + 0.8, 0.3, len), tMat)
    roof.position.set(0, 2.75, zc)
    roof.castShadow = true
    missionGroup.add(roof)
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(TUN.w, len), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }))
    inside.rotation.x = -Math.PI / 2
    inside.position.set(0, 0.005, zc)
    missionGroup.add(inside)
    // yo'l yo'naltiruvchilari
    ;[-1, 1].forEach((s) => {
      missionBodies.push(addWall(0.3, 0.5, 9, s * (TUN.w / 2 + 0.2), TUN.z0 - 4.5, tMat, missionGroup).body)
      missionBodies.push(addWall(0.3, 0.5, 9, s * (TUN.w / 2 + 0.2), TUN.z1 + 4.5, tMat, missionGroup).body)
    })
  }
}

// =========================================================================
// 3. MASHINA
// =========================================================================
let car = null
function rebuildCar() {
  if (car) {
    car.root.parent.remove(car.root)
    car.root.traverse((o) => { if (o.geometry) o.geometry.dispose() })
  }
  car = buildKCar(cfg, KWiring.modules)
  car.root.traverse((o) => { if (o.isMesh) { o.castShadow = true } })
  scene.add(car.root)
  if (tab === 'sim') resetSim()
}

// =========================================================================
// 4. SIMULYATSIYA
// =========================================================================
const sim = {
  running: false,
  gen: null,
  duty: 0,
  steerTarget: 0,
  steerDeg: 0,
  led: false,
  ledBurnt: false,
  beepUntil: 0,
  soc: 0.95,
  speed: 0,
  iMotor: 0,
  t: 0,
  dist: 0,
  crashes: 0,
  curBlock: null,
  state: 'Kutish',
  mstate: '—',
  // topshiriq o'lchovlari
  progress: 0,
  lastIdx: null,
  offLine: 0,
  tunIn: 0,
  tunLedOn: 0,
  exitT: null,
  done: false,
  failed: false,
  sensors: { dist: 0, irL: 0, irR: 0, light: 0 },
}
let follow = true
let audioCtx = null

Phys.onCrash(() => {
  if (tab !== 'sim' || !sim.running) return
  sim.crashes++
  toast(`To'qnashuv! (${sim.crashes})`)
  if (mission === 'obstacle' && !sim.done) { sim.failed = true; sim.mstate = '✕ Urilib ketdi — dasturni yaxshilab qayta urinib ko\'ring' }
})

function resetSim() {
  const sp = car.specs
  const st = MISSIONS[mission].start
  Phys.createVehicle({ mass: sp.mass }, sp.layout, { x: st.x, y: 0, z: st.z, yaw: st.yaw })
  Phys.chassis.mass = sp.massPhys
  Phys.chassis.updateMassProperties()
  Object.assign(sim, {
    running: false, gen: null, duty: 0, steerTarget: 0, steerDeg: 0, led: false, ledBurnt: false, soc: 0.95, speed: 0, iMotor: 0,
    t: 0, dist: 0, crashes: 0, curBlock: null, state: 'Kutish', mstate: 'Dasturni ishga tushiring', progress: 0, lastIdx: null, offLine: 0,
    tunIn: 0, tunLedOn: 0, exitT: null, done: false, failed: false,
  })
  KBlocks.setActive(null)
  updateRunState()
}

function runProgram() {
  const errs = KWiring.drc().filter((d) => d.lvl === 'err')
  if (errs.some((e) => e.text.includes('kuyadi'))) sim.ledBurnt = true
  sim.gen = KBlocks.runProgram(io)
  sim.running = true
  sim.state = 'Ishlamoqda'
  if (errs.length) toast('Diqqat: sxemada xatolar bor — Elektronika bo\'limini tekshiring')
  updateRunState()
}
function stopProgram() {
  sim.running = false
  sim.duty = 0
  sim.state = 'To\'xtatildi'
  updateRunState()
}
function updateRunState() {
  document.getElementById('run-state').textContent = sim.state
}

const _v = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _fwd = new THREE.Vector3()
const ray = new THREE.Raycaster()
const Y_UP = new THREE.Vector3(0, 1, 0)
const LDR_PIN = () => KWiring.pinOf('ldr', 'AO')

// mikrokontroller bilan dunyo orasidagi "pinlar"
const io = {
  motor(d) {
    const p1 = KWiring.pinOf('drv', 'IN1')
    const p2 = KWiring.pinOf('drv', 'IN2')
    if (!p1 || !p2) { sim.duty = 0; return }
    const pin = d >= 0 ? p1 : p2
    // PWM bo'lmagan pin: analogWrite 128 dan kichikni LOW, kattasini HIGH qiladi
    if (!KWiring.isPwm(pin)) d = Math.abs(d) >= 0.5 ? Math.sign(d) : 0
    sim.duty = d
  },
  steer(deg) {
    if (!KWiring.pinOf('servo', 'SIG')) return
    sim.steerTarget = Math.max(-45, Math.min(45, deg))
  },
  led(on) { sim.led = !!on && !!KWiring.pinOf('leds', 'ANOD') },
  beep(ms) {
    if (!KWiring.pinOf('buzzer', 'SIG')) return
    sim.beepUntil = performance.now() + ms
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
      const o = audioCtx.createOscillator()
      const g = audioCtx.createGain()
      o.frequency.value = 2000
      g.gain.value = 0.04
      o.connect(g); g.connect(audioCtx.destination)
      o.start(); o.stop(audioCtx.currentTime + ms / 1000)
    } catch (e) { /* ovoz yo'q */ }
  },
  dist: () => sim.sensors.dist,
  ir: (side) => (side === 'L' ? sim.sensors.irL : sim.sensors.irR),
  light: () => sim.sensors.light,
  onBlock(b) { sim.curBlock = b },
}

function readSensors() {
  const s = sim.sensors
  const has = (id) => KWiring.mod(id).installed
  // sonar: oldinga nur
  if (has('sonar') && KWiring.pinOf('sonar', 'TRIG') && KWiring.pinOf('sonar', 'ECHO') && car.anchors.sonar) {
    _v.copy(car.anchors.sonar).applyMatrix4(car.root.matrixWorld)
    _fwd.set(0, 0, 1).applyQuaternion(car.root.quaternion)
    _fwd.y = 0
    _fwd.normalize()
    // HC-SR04 sezish konusi ~30°: 7 ta nur, eng yaqin aks-sado olinadi
    ray.far = 12.5 // 400 sm
    let best = Infinity
    for (let k = -3; k <= 3; k++) {
      const dir = _fwd.clone().applyAxisAngle(Y_UP, (k * 5 * Math.PI) / 180)
      ray.set(_v, dir)
      const hit = ray.intersectObjects(sonarTargets, false)[0]
      if (hit) best = Math.min(best, hit.distance)
    }
    s.dist = best < Infinity ? Math.max(2, Math.round(best * 32)) : 450
  } else s.dist = 0
  // IR chiziq sensorlari
  const line = MISSIONS[mission].line
  ;[['irL', 'irL'], ['irR', 'irR']].forEach(([id, key]) => {
    if (!has(id) || !car.anchors[id]) { s[key] = 0; return }
    if (!KWiring.pinOf(id, 'OUT')) { s[key] = Math.random() < 0.5 ? 1 : 0; return }
    _v.copy(car.anchors[id]).applyMatrix4(car.root.matrixWorld)
    s[key] = line && nearestTrack(_v.x, _v.z).d < TRACK.half ? 1 : 0
  })
  // LDR
  if (has('ldr')) {
    const p = LDR_PIN()
    const pos = car.root.position
    const inTunnel = MISSIONS[mission].tunnel && Math.abs(pos.x) < TUN.w / 2 + 0.3 && pos.z > TUN.z0 + 0.6 && pos.z < TUN.z1 - 0.3
    let v = inTunnel ? 70 + Math.random() * 20 : 760 + Math.random() * 40
    if (!p) v = 200 + Math.random() * 600
    else if (!KWiring.isAnalog(p)) v = v > 512 ? 1023 : 0
    s.light = Math.round(v)
  } else s.light = 0
}

function simStep(dt) {
  const sp = car.specs
  // dastur
  if (sim.running && sim.gen) {
    try { sim.gen.next(dt * 1000) } catch (e) { console.error(e); stopProgram() }
    if (sim.curBlock) KBlocks.setActive(sim.curBlock.id)
  }
  // servo: SG90 ~ 0.1 s / 60°
  const dS = sim.steerTarget - sim.steerDeg
  sim.steerDeg += Math.sign(dS) * Math.min(Math.abs(dS), 600 * dt)
  // motor + batareya
  const E = sp.ba.E * (0.88 + 0.12 * sim.soc)
  const d = sim.running && sim.soc > 0.02 ? sim.duty : 0
  const vBack = sp.mo.ke * sim.speed
  let I = d !== 0 ? (d * E - vBack) / (sp.Rt + d * d * sp.ba.rInt) : 0
  sim.iMotor = I
  const force = sp.mo.kf * I
  const iTot = Math.abs(I) * Math.abs(d) + 0.1 + (sim.led && !sim.ledBurnt ? 2 * KWiring.ledCurrent() : 0)
  sim.soc = Math.max(0, sim.soc - (iTot * dt * 20) / (sp.ba.ah * 3600))
  const steerRad = Math.max(-0.6, Math.min(0.6, (-sim.steerDeg * Math.PI) / 180)) / (1 + Math.abs(sim.speed) / 30)
  Phys.drive({ force, steer: steerRad, brake: d === 0 ? 1.2 : 0, dragK: sp.kd * sp.c })
  Phys.step(dt)
  Phys.carTransform(_v, _q)
  car.root.position.copy(_v)
  car.root.quaternion.copy(_q)
  car.root.updateMatrixWorld(true)
  sim.speed = Phys.forwardSpeed()
  // g'ildiraklar
  for (let i = 0; i < 4; i++) {
    Phys.wheelWorld(i, _v)
    car.root.worldToLocal(_v)
    car.pivots[i].position.y = _v.y
    car.spinners[i].rotation.x += (sim.speed * dt) / sp.layout.r
  }
  car.pivots[0].rotation.y = car.pivots[1].rotation.y = steerRad
  // LED
  if (sim.led && KWiring.ledCurrent() > 0.04 && !sim.ledBurnt) {
    sim.ledBurnt = true
    toast('LED kuydi! Tok 40 mA dan oshdi — Elektronika bo\'limida rezistorni kattalashtiring')
  }
  const ledOn = sim.led && !sim.ledBurnt
  car.ledMeshes.forEach((m) => m.material.color.setHex(ledOn ? 0xfef9c3 : sim.ledBurnt ? 0x1c1917 : 0x334155))
  readSensors()
  if (Phys.isFlipped()) { sim.flip = (sim.flip || 0) + dt; if (sim.flip > 2.5) { sim.flip = 0; const p = car.root.position; Phys.reset({ x: p.x, y: 0, z: p.z, yaw: 0 }); toast('Mashina ag\'darildi — qayta qo\'yildi') } } else sim.flip = 0
  if (sim.running) {
    sim.t += dt
    sim.dist += Math.abs(sim.speed) * dt
    missionCheck(dt, ledOn)
  }
}

function missionCheck(dt, ledOn) {
  if (sim.done || sim.failed) return
  const p = car.root.position
  if (mission === 'free') { sim.mstate = `Erkin rejim • ${sim.t.toFixed(0)} s`; return }
  if (mission === 'obstacle') {
    sim.mstate = `${sim.t.toFixed(0)} / 45 s • ${(sim.dist * 0.32).toFixed(1)} / 8 m • urilish: ${sim.crashes}`
    if (sim.t >= 45) {
      if (sim.dist * 0.32 >= 8) { sim.done = true; sim.mstate = '✓ BAJARILDI: 45 s urilmasdan yurdi!' }
      else { sim.failed = true; sim.mstate = '✕ Juda kam yurdi (8 m dan kam) — tezlikni oshiring' }
    }
    return
  }
  if (mission === 'line') {
    const n = nearestTrack(p.x, p.z)
    const N = trackPts.length
    if (sim.lastIdx != null) {
      let di = n.idx - sim.lastIdx
      if (di > N / 2) di -= N
      if (di < -N / 2) di += N
      sim.progress += di
    }
    sim.lastIdx = n.idx
    sim.offLine = n.d > 1.0 ? sim.offLine + dt : 0
    const pct = Math.max(0, Math.min(100, (Math.abs(sim.progress) / N) * 100))
    sim.mstate = `Aylana: ${pct.toFixed(0)} % • chiziqdan og'ish: ${(n.d * 32).toFixed(0)} sm`
    if (sim.offLine > 3) { sim.failed = true; sim.mstate = '✕ Chiziqdan chiqib ketdi — tezlikni kamaytiring yoki rul burchagini o\'zgartiring' }
    else if (pct >= 100) { sim.done = true; sim.mstate = `✓ BAJARILDI: to'liq aylana ${sim.t.toFixed(1)} s da (${(trackLen * 0.32).toFixed(1)} m)` }
    return
  }
  if (mission === 'tunnel') {
    const inT = Math.abs(p.x) < TUN.w / 2 + 0.3 && p.z > TUN.z0 && p.z < TUN.z1
    if (inT) { sim.tunIn += dt; if (ledOn) sim.tunLedOn += dt }
    const ratio = sim.tunIn > 0 ? sim.tunLedOn / sim.tunIn : 0
    if (p.z >= TUN.z1 && sim.tunIn > 0.5) {
      if (sim.exitT == null) sim.exitT = sim.t
      if (ratio < 0.8) { sim.failed = true; sim.mstate = `✕ Tunnelda faralar faqat ${(ratio * 100).toFixed(0)} % vaqt yondi (kerak ≥ 80 %)`; return }
      if (!ledOn) { sim.done = true; sim.mstate = `✓ BAJARILDI: tunnelda faralar ${(ratio * 100).toFixed(0)} % yondi va chiqishda o'chdi` ; return }
      if (sim.t - sim.exitT > 2) { sim.failed = true; sim.mstate = '✕ Tunneldan chiqqach faralar o\'chmadi' ; return }
    }
    sim.mstate = inT ? `Tunnel ichida • faralar ${(ratio * 100).toFixed(0)} % yongan` : p.z < TUN.z0 ? 'Tunnelga yaqinlashmoqda…' : 'Tunneldan chiqdi…'
  }
}

// =========================================================================
// 5. INTERFEYS
// =========================================================================
let tab = 'cad'
function setTab(t) {
  tab = t
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === t))
  document.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== t))
  const is3d = t === 'cad' || t === 'sim'
  document.getElementById('view3d').classList.toggle('hidden', !is3d)
  document.getElementById('view-elec').classList.toggle('hidden', t !== 'elec')
  document.getElementById('view-code').classList.toggle('hidden', t !== 'code')
  document.getElementById('sim-hud').classList.toggle('hidden', t !== 'sim')
  document.getElementById('cad-hint').classList.toggle('hidden', t !== 'cad')
  bench.visible = t === 'cad'
  arena.visible = t === 'sim'
  if (t === 'cad') {
    car.root.position.set(0, 0, 0)
    car.root.quaternion.identity()
    car.pivots.forEach((p) => (p.position.y = car.specs.layout.r))
    car.pivots[0].rotation.y = car.pivots[1].rotation.y = 0
    scene.background.setHex(0x0b1018)
    camera.position.set(4.2, 3.0, 4.6)
    controls.target.set(0, 0.5, 0)
  } else if (t === 'sim') {
    scene.background.setHex(0x0f172a)
    buildMission()
    resetSim()
    camera.position.set(8, 9, -26)
    controls.target.set(0, 0, -10)
  } else if (t === 'elec') renderElec()
  else if (t === 'code') { KBlocks.renderEditor(document.getElementById('kb-editor')); renderCpp() }
  if (is3d) resize()
  controls.update()
}
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)))

// ---------- 1. yig'ish ----------
function optGroup(title, key, entries) {
  return `<div><div class="text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">${title}</div><div class="space-y-1.5">${entries.map(([id, name, sub]) =>
    `<button class="opt${cfg[key] === id ? ' on' : ''}" data-key="${key}" data-id="${id}"><div class="text-[12px] font-bold text-white">${name}</div>${sub ? `<div class="text-[10.5px] text-slate-400 mt-0.5">${sub}</div>` : ''}</button>`).join('')}</div></div>`
}
function renderCad() {
  const P = KParts
  const ents = (obj, extra) => Object.entries(obj).map(([id, d]) => [id, d.name, extra ? extra(d) : d.desc])
  document.getElementById('cad-left').innerHTML = [
    optGroup('Shassi', 'chassis', ents(P.chassis, (d) => `Baza ${(d.wb * 32).toFixed(0)} sm • ${d.mass} g — ${d.desc}`)),
    optGroup('Motor', 'motor', ents(P.motor, (d) => `${d.mass} g — ${d.desc}`)),
    optGroup('Batareya', 'battery', ents(P.battery, (d) => `${d.ah * 1000} mAh • ${d.mass} g — ${d.desc}`)),
    optGroup('G\'ildiraklar', 'wheel', ents(P.wheel, (d) => `${d.mass} g × 4 — ${d.desc}`)),
    optGroup('Kuzov', 'body', [['none', 'Kuzovsiz (ochiq rama)', 'Sensorlar yaxshi ko\'rinadi, lekin havo qarshiligi katta (Cx 0.60)'], ...BODY_ORDER.map((id) => [id, BODY_DEFS[id].name, `Cx ${BODY_DEFS[id].cx.toFixed(2)} • A ${BODY_DEFS[id].area} sm²`])]),
  ].join('')
  document.querySelectorAll('#cad-left .opt').forEach((b) => b.addEventListener('click', () => {
    cfg[b.dataset.key] = b.dataset.id
    renderCad()
    rebuildCar()
    save()
  }))
  const sp = kSpecs(cfg, KWiring.modules)
  const stat = (k, v, c = 'text-white') => `<div class="stat"><div class="k">${k}</div><div class="v ${c}">${v}</div></div>`
  document.getElementById('cad-right').innerHTML = `
    <div class="text-xs font-bold uppercase tracking-wider text-slate-300">Hisoblangan xususiyatlar</div>
    <div class="grid grid-cols-2 gap-1.5">
      ${stat('Umumiy massa', sp.mass + ' g')}
      ${stat('Maks. tezlik (PWM 100%)', sp.vmaxKmh.toFixed(1) + ' km/soat', 'text-cyan-300')}
      ${stat('Ishlash vaqti (~70%)', '≈ ' + sp.runtime + ' daq', 'text-emerald-300')}
      ${stat('Tiqilish toki', sp.iStall.toFixed(2) + ' A', sp.iStall > 2.5 ? 'text-rose-400' : 'text-amber-300')}
      ${stat('Batareya EYuK', sp.ba.E.toFixed(1) + ' V')}
      ${stat('Cx · A', (sp.body.cx * sp.body.area).toFixed(1) + ' sm²')}
    </div>
    ${sp.warnings.length ? `<div class="space-y-1">${sp.warnings.map((w) => `<div class="text-[11px] rounded-lg px-2 py-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-200">⚠ ${w}</div>`).join('')}</div>` : '<div class="text-[11px] rounded-lg px-2 py-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-200">✓ Qismlar bir-biriga mos</div>'}
    <div class="card rounded-xl p-2.5 text-[11px] text-slate-300 leading-relaxed">
      <div class="font-bold text-slate-200 mb-1">Qanday hisoblanadi</div>
      <div class="font-mono-tech text-[10.5px] text-cyan-200">I = (D·E − k<sub>e</sub>·v) / (R<sub>m</sub> + 2R<sub>ds</sub> + D²·r<sub>bat</sub>)</div>
      <div class="font-mono-tech text-[10.5px] text-cyan-200">F = k<sub>f</sub>·I − k·Cx·A·v² − F<sub>g'ild</sub></div>
      <div class="mt-1">Maks. tezlikda motor kuchi havo va g'ildirash qarshiligiga teng bo'ladi. Og'ir mashina sekinroq tezlanadi, katta Cx·A — tezlikni pasaytiradi.</div>
    </div>
    <div class="card rounded-xl p-2.5">
      <div class="text-xs font-bold text-slate-200 mb-1">Qismlar ro'yxati (BOM)</div>
      <div class="text-[11px] text-slate-400 space-y-0.5 font-mono-tech">
        <div>• ${sp.ch.name} — ${sp.ch.mass} g</div><div>• ${sp.mo.name} — ${sp.mo.mass} g</div><div>• ${sp.ba.name} — ${sp.ba.mass} g</div>
        <div>• G'ildirak ${sp.wh.name} × 4 — ${sp.wh.mass * 4} g</div><div>• Arduino Nano + L9110S + SG90 — 35 g</div>
        ${KWiring.modules.filter((m) => m.installed && !m.def.fixed).map((m) => `<div>• ${m.def.name} — ${m.def.mass} g</div>`).join('')}
        ${cfg.body !== 'none' ? `<div>• Kuzov: ${sp.body.name} — ${Math.round(sp.body.mass * 0.45)} g</div>` : ''}
      </div>
    </div>`
}

// ---------- 2. elektronika ----------
const LED_RS = [22, 33, 47, 68, 100, 150, 220, 330, 470]
function renderElec() {
  const pinSel = (m, pn) => `<select class="sel" data-m="${m.id}" data-p="${pn}"><option value="">— ulanmagan —</option>${KWiring.ALL.map((p) =>
    `<option value="${p}"${m.pins[pn] === p ? ' selected' : ''}>${KWiring.isPwm(p) ? '~' : ''}${p}</option>`).join('')}</select>`
  document.getElementById('elec-left').innerHTML = KWiring.modules.map((m) => `
    <div class="card rounded-xl p-2.5" style="border-left:4px solid ${m.def.color}">
      <label class="flex items-center gap-2 text-[12px] font-bold text-white">
        <input type="checkbox" data-inst="${m.id}" ${m.installed ? 'checked' : ''} ${m.def.fixed ? 'disabled' : ''}> ${m.def.name}</label>
      <div class="text-[10.5px] text-slate-400 mt-0.5">${m.def.desc}</div>
      ${m.installed ? `<div class="mt-1.5 space-y-1">${Object.keys(m.pins).map((pn) => `<div class="flex items-center justify-between text-[11px] font-mono-tech text-slate-300">${pn}${pinSel(m, pn)}</div>`).join('')}
      ${m.id === 'leds' ? `<div class="flex items-center justify-between text-[11px] font-mono-tech text-slate-300">Rezistor<select class="sel" id="led-r">${LED_RS.map((r) => `<option value="${r}"${KWiring.ledR === r ? ' selected' : ''}>${r} Ω</option>`).join('')}</select></div>` : ''}</div>` : ''}
    </div>`).join('')
  document.querySelectorAll('#elec-left [data-inst]').forEach((c) => c.addEventListener('change', () => {
    KWiring.mod(c.dataset.inst).installed = c.checked
    elecChanged(true)
  }))
  document.querySelectorAll('#elec-left select[data-m]').forEach((s) => s.addEventListener('change', () => {
    KWiring.mod(s.dataset.m).pins[s.dataset.p] = s.value || null
    elecChanged()
  }))
  const lr = document.getElementById('led-r')
  if (lr) lr.addEventListener('change', () => { KWiring.ledR = +lr.value; elecChanged() })
  KWiring.render(document.getElementById('wiring-svg'), () => elecChanged())
  renderDrc()
}
function renderDrc() {
  const list = KWiring.drc()
  const col = { ok: 'emerald', warn: 'amber', err: 'rose' }
  const ico = { ok: '✓', warn: '⚠', err: '✕' }
  document.getElementById('drc-list').innerHTML = list.map((d) =>
    `<div class="text-[11px] rounded-lg px-2 py-1.5 bg-${col[d.lvl]}-500/10 border border-${col[d.lvl]}-500/30 text-${col[d.lvl]}-200">${ico[d.lvl]} ${d.text}</div>`).join('')
  document.querySelector('.tab[data-tab="elec"]').classList.toggle('err', list.some((d) => d.lvl === 'err'))
}
function elecChanged(rebuild) {
  renderElec()
  if (rebuild) { rebuildCar(); renderCad() }
  save()
}

// ---------- 3. kod ----------
function highlight(src) {
  const esc = src.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return esc.split('\n').map((line) => {
    const ci = line.indexOf('//')
    let code = ci >= 0 ? line.slice(0, ci) : line
    const com = ci >= 0 ? line.slice(ci) : ''
    code = code
      .replace(/\b(void|int|long|if|else|for|return|#include|#define)\b/g, '<span class="c-kw">$1</span>')
      .replace(/\b(\d+)\b/g, '<span class="c-num">$1</span>')
      .replace(/\b([a-zA-Z_]\w*)(?=\()/g, '<span class="c-fn">$1</span>')
    return code + (com ? `<span class="${com.includes('ULANMAGAN') ? 'c-err' : 'c-com'}">${com}</span>` : '')
  }).join('\n')
}
function renderCpp() {
  document.getElementById('cpp').innerHTML = highlight(KBlocks.genCpp(KWiring))
}
KBlocks.onChange(() => { renderCpp(); save() })
document.getElementById('kb-templates').innerHTML = Object.entries(KBlocks.TEMPLATES).map(([k, t]) =>
  `<button class="btn bg-slate-800 hover:bg-slate-700 text-slate-200 text-left" data-tpl="${k}">${t.name}</button>`).join('')
document.querySelectorAll('[data-tpl]').forEach((b) => b.addEventListener('click', () => {
  KBlocks.loadTemplate(b.dataset.tpl)
  toast(`Shablon yuklandi: ${KBlocks.TEMPLATES[b.dataset.tpl].name}`)
}))
KBlocks.renderPalette(document.getElementById('kb-palette'))
document.getElementById('kb-clear').addEventListener('click', () => KBlocks.clearAll())
document.getElementById('btn-copy').addEventListener('click', () => {
  navigator.clipboard && navigator.clipboard.writeText(KBlocks.genCpp(KWiring)).then(() => toast('Kod nusxalandi'), () => toast('Nusxalab bo\'lmadi'))
})
document.getElementById('btn-ino').addEventListener('click', () => {
  const blob = new Blob([KBlocks.genCpp(KWiring)], { type: 'text/plain;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'fidgo_konstruktor.ino'
  a.click()
  URL.revokeObjectURL(a.href)
})

// ---------- 4. sinov ----------
function renderMissions() {
  document.getElementById('mission-list').innerHTML = Object.entries(MISSIONS).map(([k, m]) =>
    `<button class="opt${mission === k ? ' on' : ''}" data-mis="${k}"><div class="text-[12px] font-bold text-white">${m.name}</div></button>`).join('')
  document.getElementById('mission-desc').innerHTML = MISSIONS[mission].desc
  document.querySelectorAll('[data-mis]').forEach((b) => b.addEventListener('click', () => {
    mission = b.dataset.mis
    renderMissions()
    buildMission()
    resetSim()
  }))
}
document.getElementById('btn-run').addEventListener('click', () => { if (sim.done || sim.failed || sim.t > 0) resetSim(); runProgram() })
document.getElementById('btn-stop').addEventListener('click', stopProgram)
document.getElementById('btn-reset').addEventListener('click', resetSim)
document.getElementById('btn-cam').addEventListener('click', (e) => {
  follow = !follow
  e.target.textContent = follow ? 'Kamera: kuzatish' : 'Kamera: erkin'
})
document.getElementById('btn-new').addEventListener('click', () => {
  if (!confirm('Yangi loyiha: barcha tanlovlar, simlar va dastur standart holatga qaytadi. Davom etilsinmi?')) return
  localStorage.removeItem(STORE)
  location.reload()
})

let uiFrame = 0
function renderSimStats() {
  const s = sim.sensors
  const sp = car.specs
  const E = sp.ba.E * (0.88 + 0.12 * sim.soc)
  const stat = (k, v, c = 'text-white') => `<div class="stat"><div class="k">${k}</div><div class="v ${c}">${v}</div></div>`
  const has = (id) => KWiring.mod(id).installed
  document.getElementById('sim-stats').innerHTML = [
    stat('Tezlik', (Math.abs(sim.speed) * 1.152).toFixed(1) + ' km/soat', 'text-cyan-300'),
    stat('Vaqt', sim.t.toFixed(1) + ' s'),
    stat('Batareya', `${E.toFixed(2)} V • ${(sim.soc * 100).toFixed(0)}%`, 'text-emerald-300'),
    stat('Motor toki', (sim.iMotor * 1000).toFixed(0) + ' mA', 'text-amber-300'),
    stat('PWM (D)', (sim.duty * 100).toFixed(0) + ' %', 'text-purple-300'),
    stat('Rul (servo)', (90 + Math.round(sim.steerDeg)) + '°'),
    stat('Sonar', has('sonar') ? s.dist + ' sm' : 'yo\'q', 'text-teal-300'),
    stat('IR chap / o\'ng', `${has('irL') ? s.irL : '–'} / ${has('irR') ? s.irR : '–'}`, 'text-fuchsia-300'),
    stat('LDR (analogRead)', has('ldr') ? String(s.light) : 'yo\'q', 'text-amber-200'),
    stat('Faralar', sim.ledBurnt ? 'KUYGAN' : sim.led ? 'YONIQ' : 'o\'chiq', sim.ledBurnt ? 'text-rose-400' : sim.led ? 'text-yellow-200' : 'text-slate-400'),
    stat('Masofa', (sim.dist * 0.32).toFixed(1) + ' m'),
    stat('Urilishlar', String(sim.crashes), sim.crashes ? 'text-rose-400' : 'text-white'),
  ].join('')
  document.getElementById('cur-block').textContent = sim.running ? KBlocks.describe(sim.curBlock) : '—'
  const ms = document.getElementById('mission-state')
  ms.textContent = sim.mstate
  ms.className = 'text-sm font-bold ' + (sim.done ? 'text-emerald-400' : sim.failed ? 'text-rose-400' : 'text-slate-200')
  if ((sim.done || sim.failed) && sim.running && sim.state === 'Ishlamoqda') {
    sim.state = sim.done ? 'Bajarildi ✓' : 'Muvaffaqiyatsiz ✕'
    updateRunState()
  }
}

// =========================================================================
// 6. ASOSIY SIKL
// =========================================================================
const clock = new THREE.Clock()
function animate() {
  requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  if (tab === 'cad') {
    car.root.rotation.y += dt * 0.25
  } else if (tab === 'sim') {
    simStep(dt)
    if (follow) {
      const yaw = Math.atan2(_fwd.set(0, 0, 1).applyQuaternion(car.root.quaternion).x, _fwd.z)
      const back = new THREE.Vector3(Math.sin(yaw) * -6, 4.2, Math.cos(yaw) * -6)
      camera.position.lerp(car.root.position.clone().add(back), 0.06)
      controls.target.lerp(car.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 0.12)
    }
    sun.position.set(car.root.position.x + 8, 16, car.root.position.z + 6)
    sun.target.position.copy(car.root.position)
    if (uiFrame++ % 6 === 0) renderSimStats()
  }
  controls.update()
  if (tab === 'cad' || tab === 'sim') renderer.render(scene, camera)
}

// =========================================================================
// 7. ISHGA TUSHIRISH
// =========================================================================
rebuildCar()
renderCad()
renderMissions()
renderDrc()
renderCpp()
setTab('cad')
resize()
animate()
