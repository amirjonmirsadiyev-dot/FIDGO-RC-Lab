// FIDGO Konstruktor — qismlar katalogi va 3D mashina yig'uvchisi.
// Masshtab FIDGO laboratoriyasi bilan bir xil: 1 sahna birligi = 0.32 m, oldinga +z, chapga +x.

const KParts = {
  chassis: {
    short: { name: 'Qisqa shassi', wb: 1.8, tw: 0.8, len: 2.55, mass: 70, desc: 'Burilish radiusi kichik, chaqqon, lekin yuqori tezlikda beqaror.' },
    std: { name: 'Standart shassi', wb: 2.24, tw: 0.92, len: 3.15, mass: 85, desc: 'FIDGO RC asl shassisi — muvozanatli tanlov.' },
    long: { name: 'Uzun shassi', wb: 2.6, tw: 0.95, len: 3.5, mass: 100, desc: 'Tezlikda barqaror, chiziq bo\'ylab yurishga qulay, burilishi kengroq.' },
  },
  motor: {
    m130: { name: '130 DC motor + 1:9 reduktor', Rm: 2.6, ke: 0.138, kf: 615, mass: 38, vMaxV: 6, desc: 'Arzon, ko\'p ishlatiladigan motor. 3–6 V uchun.' },
    m180: { name: '180 DC motor (kuchli)', Rm: 1.6, ke: 0.15, kf: 700, mass: 52, vMaxV: 7.5, desc: 'Ko\'proq tok tortadi, tezroq. Batareyani tez bo\'shatadi.' },
    n20: { name: 'N20 metall reduktorli (1:30)', Rm: 6.0, ke: 0.3, kf: 1350, mass: 12, vMaxV: 9, desc: 'Sekin, lekin kuchli tortadi va kam tok sarflaydi.' },
  },
  battery: {
    b1s: { name: '1 × Li-Ion 18650 (3.7 V)', E: 4.0, rInt: 0.12, ah: 1.2, mass: 46, desc: 'FIDGO asl batareyasi. BMS 3.0 V da uzadi.' },
    b2s: { name: '2 × Li-Ion 18650 (7.4 V)', E: 8.0, rInt: 0.24, ah: 1.2, mass: 94, desc: 'Ikki baravar kuchlanish — tezroq, lekin motorlar qiziydi.' },
    b4aa: { name: '4 × AA batareya (6 V)', E: 5.8, rInt: 0.6, ah: 2.0, mass: 100, desc: 'Sig\'imi katta, lekin ichki qarshiligi yuqori — yuklamada kuchlanish tushadi.' },
  },
  wheel: {
    small: { name: 'Kichik (Ø 19 sm)', r: 0.3, grip: 3.0, mass: 18, desc: 'Yengil, tez aylanadi, lekin to\'siqdan o\'tishi qiyin.' },
    std: { name: 'Standart (Ø 22 sm)', r: 0.35, grip: 3.2, mass: 22, desc: 'Asl FIDGO g\'ildiraklari.' },
    big: { name: 'Katta off-road (Ø 29 sm)', r: 0.45, grip: 4.0, mass: 34, desc: 'Yaxshi ilashadi, lekin tezlanishi sekinroq.' },
  },
  // kuzovsiz ochiq rama uchun aerodinamika
  openFrame: { name: 'Kuzovsiz (ochiq rama)', cx: 0.6, area: 120, mass: 0 },
}

// tanlangan konfiguratsiya bo'yicha hisob-kitob
function kSpecs(cfg, modules) {
  const ch = KParts.chassis[cfg.chassis]
  const mo = KParts.motor[cfg.motor]
  const ba = KParts.battery[cfg.battery]
  const wh = KParts.wheel[cfg.wheel]
  const body = cfg.body === 'none' ? KParts.openFrame : BODY_DEFS[cfg.body]
  const bodyMass = cfg.body === 'none' ? 0 : Math.round(body.mass * 0.45) // kuzovning o'zi (elektronikasiz)
  const modMass = modules.reduce((s, m) => s + (m.installed ? m.def.mass : 0), 0)
  const mass = ch.mass + mo.mass + ba.mass + wh.mass * 4 + 12 /* MCU plata */ + 9 /* drayver */ + 14 /* servo */ + modMass + bodyMass
  const Rt = mo.Rm + 0.24
  const c = (body.cx * body.area) / 43.2
  const kd = 0.6
  const fRoll = 30 * (mass / 300)
  // turg'un tezlik: kd·c·v² + (kf·ke/Rt)·v − kf·E/Rt + F_roll = 0  (D = 100 %)
  const a = kd * c
  const b = (mo.kf * mo.ke) / (Rt + ba.rInt)
  const cc = fRoll - (mo.kf * ba.E) / (Rt + ba.rInt)
  const v = cc >= 0 ? 0 : (-b + Math.sqrt(b * b - 4 * a * cc)) / (2 * a)
  const iStall = ba.E / (Rt + ba.rInt)
  const iCruise = Math.max(0, (0.7 * ba.E - mo.ke * v * 0.7) / (Rt + 0.49 * ba.rInt)) + 0.12
  const runtime = ((ba.ah / iCruise) * 60) | 0
  const warnings = []
  if (ba.E > mo.vMaxV) warnings.push(`${ba.E.toFixed(1)} V bu motor uchun yuqori (max ${mo.vMaxV} V) — qizib ketadi`)
  if (iStall > 2.5) warnings.push(`Tiqilish toki ${iStall.toFixed(1)} A — H-ko'prik drayveri (max 2.5 A) qiziydi`)
  if (cfg.chassis === 'short' && wh.r > 0.4) warnings.push('Qisqa shassiga katta g\'ildirak — ag\'darilishga moyil')
  return {
    ch, mo, ba, wh, body, mass, Rt, c, kd, fRoll, iStall, runtime, warnings,
    vmaxKmh: v * 1.152,
    massPhys: (mass / 460) * 150,
    layout: { x: ch.tw, zf: ch.wb / 2, zr: -ch.wb / 2, r: wh.r, grip: wh.grip, halfLen: Math.max(1.1, ch.len / 2 - 0.1) },
  }
}

// ---------- 3D mashina ----------
const KMat = (() => {
  const std = (color, roughness = 0.5, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  return {
    plate: std(0x18181b, 0.7, 0.2),
    pcb: std(0x15803d, 0.45, 0.2),
    pcbBlue: std(0x1d4ed8, 0.45, 0.2),
    chip: std(0x111827, 0.4, 0.2),
    metal: std(0xcbd5e1, 0.3, 0.8),
    battery: std(0x0284c7, 0.45, 0.25),
    aa: std(0x16a34a, 0.45, 0.2),
    tire: std(0x18181b, 0.85),
    rim: std(0xcbd5e1, 0.25, 0.85),
    servo: std(0x2563eb, 0.5, 0.1),
    sonar: std(0x0e7490, 0.4, 0.3),
    eye: std(0xe2e8f0, 0.3, 0.7),
    ir: std(0x7c3aed, 0.5, 0.1),
    ldr: std(0xf59e0b, 0.5, 0.1),
    buzzer: std(0x111827, 0.5, 0.2),
    std,
  }
})()

function kBox(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}
function kCyl(rt, rb, h, mat, x, y, z, rx, rz, parent, seg = 18) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)
  m.position.set(x, y, z)
  m.rotation.set(rx || 0, 0, rz || 0)
  m.castShadow = true
  parent.add(m)
  return m
}

// cfg: { chassis, motor, battery, wheel, body }, modules: [{ id, installed, def }]
function buildKCar(cfg, modules) {
  const sp = kSpecs(cfg, modules)
  const { ch, wh } = sp
  const root = new THREE.Group()
  const frame = new THREE.Group()
  root.add(frame)
  const halfL = ch.len / 2
  const deckY = wh.r * 0.8 + 0.04

  // rama
  kBox(ch.tw * 1.55, 0.06, ch.len, KMat.plate, 0, deckY, 0, frame)
  // o'qlar
  ;[sp.layout.zf, sp.layout.zr].forEach((z) => kCyl(0.03, 0.03, ch.tw * 2, KMat.metal, 0, wh.r, z, 0, Math.PI / 2, frame, 8))

  // motor (orqa o'q yonida)
  const mot = cfg.motor
  const mr = mot === 'n20' ? 0.07 : mot === 'm180' ? 0.15 : 0.13
  const ml = mot === 'n20' ? 0.3 : mot === 'm180' ? 0.42 : 0.36
  kCyl(mr, mr, ml, KMat.metal, 0.18, wh.r, sp.layout.zr + 0.32, 0, Math.PI / 2, frame)
  kBox(0.24, 0.22, 0.3, KMat.std(0xfacc15, 0.5), -0.12, wh.r, sp.layout.zr + 0.18, frame) // reduktor

  // batareya
  if (cfg.battery === 'b4aa') {
    kBox(0.62, 0.08, 0.5, KMat.chip, 0, deckY + 0.07, -0.25, frame)
    for (let i = 0; i < 4; i++) kCyl(0.065, 0.065, 0.48, KMat.aa, -0.21 + i * 0.14, deckY + 0.14, -0.25, Math.PI / 2, 0, frame, 14)
  } else {
    const n = cfg.battery === 'b2s' ? 2 : 1
    for (let i = 0; i < n; i++) kCyl(0.11, 0.11, 0.62, KMat.battery, 0, deckY + 0.13, -0.3 + (i ? 0.25 : 0) * 1 - (n === 2 ? 0.12 : 0), 0, Math.PI / 2, frame, 16)
  }

  // MCU plata (Arduino Nano kabi) va H-ko'prik drayveri
  const mcu = kBox(0.36, 0.03, 0.62, KMat.pcbBlue, -0.05, deckY + 0.05, 0.38, frame)
  kBox(0.14, 0.03, 0.14, KMat.chip, -0.05, deckY + 0.08, 0.38, frame)
  kBox(0.28, 0.03, 0.26, KMat.pcb, 0.32, deckY + 0.05, 0.1, frame)
  kBox(0.1, 0.04, 0.1, KMat.chip, 0.32, deckY + 0.085, 0.1, frame)
  // rul servosi
  kBox(0.32, 0.16, 0.18, KMat.servo, 0, deckY + 0.1, sp.layout.zf - 0.25, frame)
  // simlar (bezak)
  const wires = [0xdc2626, 0x111827, 0xfacc15, 0x22c55e]
  wires.forEach((c, i) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.05 + (i - 1.5) * 0.05, deckY + 0.07, 0.15),
      new THREE.Vector3(0.1 + i * 0.04, deckY + 0.2, 0.0),
      new THREE.Vector3(0.3, deckY + 0.07, 0.15 - i * 0.04),
    ])
    frame.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.012, 5, false), new THREE.MeshBasicMaterial({ color: c })))
  })

  // modullar
  const anchors = {}
  const ledMeshes = []
  const has = (id) => modules.some((m) => m.id === id && m.installed)
  if (has('sonar')) {
    const g = new THREE.Group()
    g.position.set(0, deckY + 0.2, halfL - 0.05)
    frame.add(g)
    kBox(0.5, 0.2, 0.04, KMat.sonar, 0, 0, 0, g)
    ;[-0.13, 0.13].forEach((x) => kCyl(0.075, 0.075, 0.08, KMat.eye, x, 0, 0.05, Math.PI / 2, 0, g, 16))
    anchors.sonar = new THREE.Vector3(0, deckY + 0.2, halfL + 0.05)
  }
  ;[['irL', 0.22], ['irR', -0.22]].forEach(([id, x]) => {
    if (!has(id)) return
    kBox(0.12, 0.03, 0.28, KMat.ir, x, deckY - 0.05, halfL - 0.12, frame)
    kCyl(0.025, 0.025, 0.05, KMat.chip, x, deckY - 0.09, halfL - 0.03, 0, 0, frame, 8)
    anchors[id] = new THREE.Vector3(x, 0, halfL - 0.03)
  })
  if (has('ldr')) {
    kCyl(0.05, 0.05, 0.05, KMat.ldr, -0.3, deckY + 0.06, 0.6, 0, 0, frame, 12)
  }
  if (has('buzzer')) kCyl(0.08, 0.08, 0.08, KMat.buzzer, 0.3, deckY + 0.08, -0.6, 0, 0, frame, 14)
  if (has('leds')) {
    ;[-0.35, 0.35].forEach((x) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), new THREE.MeshBasicMaterial({ color: 0x334155 }))
      m.position.set(x, deckY + 0.12, halfL)
      frame.add(m)
      ledMeshes.push(m)
    })
  }

  // kuzov
  if (cfg.body !== 'none') {
    const built = buildBody(cfg.body)
    built.group.scale.set(ch.tw / 0.92, 1, ch.wb / 2.24)
    built.group.traverse((o) => {
      if (o.isMesh) [].concat(o.material).forEach((m) => { m.transparent = true; m.opacity = Math.min(m.opacity, 0.88) })
    })
    root.add(built.group)
  }

  // g'ildiraklar: pivot (rul) -> spinner (aylanish)
  const pivots = []
  const spinners = []
  ;[[-1, sp.layout.zf], [1, sp.layout.zf], [-1, sp.layout.zr], [1, sp.layout.zr]].forEach(([s, z]) => {
    const pivot = new THREE.Group()
    pivot.position.set(s * ch.tw, wh.r, z)
    root.add(pivot)
    const spin = new THREE.Group()
    pivot.add(spin)
    const w = wh.r > 0.4 ? 0.36 : 0.28
    kCyl(wh.r, wh.r, w, KMat.tire, 0, 0, 0, 0, Math.PI / 2, spin, 28)
    kCyl(wh.r * 0.6, wh.r * 0.6, w + 0.01, KMat.rim, 0, 0, 0, 0, Math.PI / 2, spin, 16)
    for (let k = 0; k < 5; k++) {
      const spoke = kBox(w + 0.02, wh.r * 0.12, wh.r * 0.5, KMat.rim, 0, 0, 0, spin)
      spoke.rotation.x = (k * Math.PI * 2) / 5
    }
    pivots.push(pivot)
    spinners.push(spin)
  })

  return { root, pivots, spinners, anchors, ledMeshes, specs: sp, deckY }
}
