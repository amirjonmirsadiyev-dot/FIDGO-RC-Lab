// FIDGO RC 3D LAB — avtomobil elektronikasi laboratoriyasi xonasi.
// Xona 16 x 12 m, balandligi 5 m. O'rtada dinamometr stendi, orqa devorda ish stoli,
// chap devorda kuzovlar stellaji, o'ng devorda sxema doskasi va asboblar shkafi.

function buildLab() {
  const W = 16
  const D = 12
  const H = 5
  const group = new THREE.Group()
  const pickables = []

  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')
    draw(ctx, w, h)
    const t = new THREE.CanvasTexture(c)
    t.encoding = THREE.sRGBEncoding
    t.anisotropy = 8
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(repeat[0], repeat[1])
    }
    return { tex: t, ctx, canvas: c }
  }
  const std = (color, roughness = 0.6, metalness = 0.1, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  function box(w, h, d, mat, x, y, z, parent = group) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  function cyl(rt, rb, h, mat, x, y, z, rx = 0, rz = 0, parent = group, seg = 20) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)
    m.position.set(x, y, z)
    m.rotation.set(rx, 0, rz)
    m.castShadow = true
    parent.add(m)
    return m
  }
  function plane(w, h, mat, x, y, z, ry = 0, rx = 0, parent = group) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, 0)
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  function text(ctx, s, x, y, size, color, weight = 700, align = 'left', font = 'Segoe UI') {
    ctx.font = `${weight} ${size}px '${font}', sans-serif`
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(s, x, y)
  }

  // ---------- pol, devorlar, ship ----------
  const floorTex = canvasTex(1024, 1024, (ctx, w) => {
    ctx.fillStyle = '#4b5563'
    ctx.fillRect(0, 0, w, w)
    for (let i = 0; i < 26000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'
      ctx.fillRect(Math.random() * w, Math.random() * w, 2, 2)
    }
    ctx.strokeStyle = 'rgba(17,24,39,0.55)'
    ctx.lineWidth = 3
    for (let i = 0; i <= w; i += 256) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, w); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke()
    }
  }, [W / 4, D / 4])
  const floor = plane(W, D, new THREE.MeshStandardMaterial({ map: floorTex.tex, roughness: 0.42, metalness: 0.15 }), 0, 0, 0, 0, -Math.PI / 2)
  floor.name = 'labFloor'

  const wallTex = canvasTex(512, 512, (ctx, w) => {
    ctx.fillStyle = '#d5dbe3'
    ctx.fillRect(0, 0, w, w)
    ctx.fillStyle = '#9aa5b4'
    ctx.fillRect(0, w * 0.78, w, w * 0.22)
    ctx.fillStyle = '#f59e0b'
    ctx.fillRect(0, w * 0.765, w, 8)
    ctx.strokeStyle = 'rgba(71,85,105,0.25)'
    ctx.lineWidth = 3
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, w); ctx.moveTo(w - 1, 0); ctx.lineTo(w - 1, w); ctx.stroke()
  }, [4, 1])
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex.tex, roughness: 0.85 })
  plane(W, H, wallMat, 0, H / 2, -D / 2)
  plane(W, H, wallMat, 0, H / 2, D / 2, Math.PI)
  const sideWallMat = wallMat.clone()
  sideWallMat.map = wallTex.tex.clone()
  sideWallMat.map.needsUpdate = true
  sideWallMat.map.repeat.set(3, 1)
  plane(D, H, sideWallMat, -W / 2, H / 2, 0, Math.PI / 2)
  plane(D, H, sideWallMat, W / 2, H / 2, 0, -Math.PI / 2)
  plane(W, D, std(0xe5e7eb, 0.95), 0, H, 0, 0, Math.PI / 2)

  // shiftdagi chiroq panellari
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf8fafc, emissiveIntensity: 1.2 })
  ;[-4.5, 0, 4.5].forEach((x) => [-3, 1.5].forEach((z) => {
    box(1.8, 0.05, 0.7, std(0x94a3b8, 0.4, 0.6), x, H - 0.03, z)
    box(1.7, 0.02, 0.6, panelMat, x, H - 0.06, z)
  }))
  const lights = []
  ;[[-4, -2], [4, -2], [0, 3]].forEach(([x, z]) => {
    const l = new THREE.PointLight(0xfff7ed, 0.42, 16, 1.6)
    l.position.set(x, H - 0.4, z)
    group.add(l)
    lights.push(l)
  })

  // ---------- dinamometr stendi ----------
  const hazard = canvasTex(512, 512, (ctx, w) => {
    ctx.fillStyle = '#111827'
    ctx.fillRect(0, 0, w, w)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w, w)
    ctx.rect(36, 36, w - 72, w - 72)
    ctx.clip('evenodd')
    for (let i = -w; i < w * 2; i += 48) {
      ctx.fillStyle = '#facc15'
      ctx.beginPath()
      ctx.moveTo(i, 0); ctx.lineTo(i + 24, 0); ctx.lineTo(i + 24 - w, w); ctx.lineTo(i - w, w)
      ctx.fill()
    }
    ctx.restore()
    ctx.fillStyle = '#1f2937'
    ctx.fillRect(36, 36, w - 72, w - 72)
    text(ctx, 'DYNO', w / 2, w / 2, 60, 'rgba(148,163,184,0.35)', 800, 'center')
  })
  const dynoMat = new THREE.MeshStandardMaterial({ map: hazard.tex, roughness: 0.5, metalness: 0.3 })
  const DY = 0.012
  plane(3.2, 4.8, dynoMat, 0, DY, 0, 0, -Math.PI / 2)
  const slotMat = std(0x020617, 0.9)
  const rollerMat = std(0x9ca3af, 0.25, 0.85)
  const rollers = []
  ;[1.12, -1.12].forEach((z) => {
    plane(2.6, 0.5, slotMat, 0, DY + 0.002, z, 0, -Math.PI / 2)
    ;[-0.12, 0.12].forEach((dz) => {
      const r = cyl(0.13, 0.13, 2.5, rollerMat, 0, -0.04, z + dz, 0, Math.PI / 2)
      rollers.push(r)
    })
  })
  // dinamometr pulti (ekranli tumba)
  const dynoScreen = canvasTex(512, 320, () => {})
  const consoleG = new THREE.Group()
  consoleG.position.set(3.1, 0, -2.3)
  consoleG.rotation.y = -0.35
  group.add(consoleG)
  box(0.5, 1.0, 0.4, std(0x334155, 0.5, 0.4), 0, 0.5, 0, consoleG)
  const cHead = box(0.9, 0.6, 0.1, std(0x1e293b, 0.4, 0.4), 0, 1.3, 0.05, consoleG)
  cHead.rotation.x = -0.25
  const dScreen = plane(0.8, 0.5, new THREE.MeshBasicMaterial({ map: dynoScreen.tex }), 0, 1.31, 0.112, 0, -0.25, consoleG)

  // ---------- ish stoli (orqa devor) ----------
  const BZ = -D / 2 + 0.75
  const BY = 0.95
  const woodMat = std(0x9a6b3f, 0.7)
  const metal = std(0x475569, 0.35, 0.7)
  box(6.4, 0.07, 1.2, woodMat, 0, BY, BZ)
  ;[-3.05, 3.05].forEach((x) => [-0.5, 0.5].forEach((dz) => box(0.07, BY, 0.07, metal, x, BY / 2, BZ + dz)))
  box(6.2, 0.04, 1.0, std(0x64748b, 0.6, 0.3), 0, 0.3, BZ)
  // perforatsiyali devor paneli va asboblar
  const peg = canvasTex(1024, 340, (ctx, w, h) => {
    ctx.fillStyle = '#e7e5e4'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#a8a29e'
    for (let x = 16; x < w; x += 28) for (let y = 16; y < h; y += 28) {
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill()
    }
  })
  plane(6.2, 2.05, new THREE.MeshStandardMaterial({ map: peg.tex, roughness: 0.8 }), 0, 2.15, -D / 2 + 0.03)
  const toolMat = [std(0x94a3b8, 0.3, 0.9), std(0xdc2626, 0.5), std(0x2563eb, 0.5), std(0xf59e0b, 0.5)]
  for (let i = 0; i < 9; i++) {
    const x = -2.7 + i * 0.62
    const len = 0.35 + (i % 3) * 0.12
    box(0.05, len, 0.025, toolMat[0], x, 2.55 - len / 2, -D / 2 + 0.07)
    box(0.07, 0.14, 0.035, toolMat[1 + (i % 3)], x, 2.62, -D / 2 + 0.07)
  }
  ;[-2.4, -1.2, 0, 1.2, 2.4].forEach((x, i) => {
    box(0.42, 0.02, 0.3, metal, x, 1.55, -D / 2 + 0.2)
    box(0.36, 0.22, 0.26, toolMat[1 + (i % 3)], x, 1.67, -D / 2 + 0.2)
  })

  // quvvat manbai (displey jonli)
  const psuDisp = canvasTex(512, 256, () => {})
  const psu = new THREE.Group()
  psu.position.set(-2.1, BY + 0.035, BZ - 0.1)
  group.add(psu)
  box(0.7, 0.36, 0.48, std(0x1f2937, 0.45, 0.5), 0, 0.18, 0, psu)
  plane(0.44, 0.2, new THREE.MeshBasicMaterial({ map: psuDisp.tex }), -0.1, 0.23, 0.241, 0, 0, psu)
  ;[0.2, 0.28].forEach((x, i) => cyl(0.035, 0.035, 0.04, std(i ? 0x111827 : 0x9ca3af, 0.4, 0.6), x, 0.24, 0.25, Math.PI / 2, 0, psu))
  ;[[-0.2, 0xdc2626], [-0.08, 0x111827], [0.08, 0xdc2626], [0.2, 0x111827]].forEach(([x, c]) => cyl(0.018, 0.018, 0.04, std(c, 0.4), x, 0.08, 0.25, Math.PI / 2, 0, psu))

  // ossillograf (ekranida o'ng paneldagi jonli DSO)
  const osc = new THREE.Group()
  osc.position.set(-0.75, BY + 0.035, BZ - 0.12)
  group.add(osc)
  box(0.9, 0.5, 0.45, std(0xcbd5e1, 0.5, 0.2), 0, 0.25, 0, osc)
  box(0.6, 0.38, 0.02, std(0x0f172a, 0.3), -0.1, 0.27, 0.226, osc)
  const oscScreen = plane(0.56, 0.34, new THREE.MeshBasicMaterial({ color: 0xffffff }), -0.1, 0.27, 0.238, 0, 0, osc)
  for (let i = 0; i < 6; i++) cyl(0.025, 0.025, 0.03, std(0x334155, 0.4), 0.3 + (i % 2) * 0.08, 0.38 - Math.floor(i / 2) * 0.1, 0.235, Math.PI / 2, 0, osc)

  // multimetr
  const mmDisp = canvasTex(256, 128, () => {})
  const mm = new THREE.Group()
  mm.position.set(0.45, BY + 0.035, BZ + 0.15)
  mm.rotation.y = -0.3
  group.add(mm)
  box(0.24, 0.06, 0.4, std(0xf59e0b, 0.55), 0, 0.03, 0, mm)
  plane(0.18, 0.09, new THREE.MeshBasicMaterial({ map: mmDisp.tex }), 0, 0.062, -0.09, 0, -Math.PI / 2, mm)
  cyl(0.05, 0.05, 0.02, std(0x111827, 0.4), 0, 0.07, 0.06, 0, 0, mm)
  const probe = (color, pts) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.008, 6, false), std(color, 0.5))
    group.add(m)
  }
  probe(0xdc2626, [[0.48, BY + 0.06, BZ + 0.32], [0.7, BY + 0.05, BZ + 0.45], [0.95, BY + 0.045, BZ + 0.3]])
  probe(0x111827, [[0.42, BY + 0.06, BZ + 0.33], [0.6, BY + 0.045, BZ + 0.5], [0.85, BY + 0.045, BZ + 0.48]])

  // kavsharlash stansiyasi
  const solder = new THREE.Group()
  solder.position.set(1.45, BY + 0.035, BZ - 0.15)
  group.add(solder)
  box(0.42, 0.22, 0.32, std(0x0f766e, 0.5, 0.3), 0, 0.11, 0, solder)
  const solderDisp = canvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#022c22'; ctx.fillRect(0, 0, w, h)
    text(ctx, '350°C', w / 2, h / 2, 34, '#f97316', 800, 'center', 'Consolas')
  })
  plane(0.2, 0.09, new THREE.MeshBasicMaterial({ map: solderDisp.tex }), 0, 0.14, 0.161, 0, 0, solder)
  cyl(0.06, 0.08, 0.05, metal, 0.4, 0.025, 0.05, 0, 0, solder)
  cyl(0.04, 0.04, 0.22, std(0x94a3b8, 0.3, 0.8), 0.4, 0.12, 0.05, 0.6, 0, solder)
  cyl(0.018, 0.012, 0.32, std(0x1f2937, 0.5), 0.46, 0.17, 0.15, 0.9, 0.2, solder)
  cyl(0.06, 0.06, 0.06, std(0x9ca3af, 0.3, 0.9), -0.38, 0.03, 0.12, 0, 0, solder)

  // maket plata (breadboard) va qismlar qutilari
  box(0.55, 0.03, 0.2, std(0xf8fafc, 0.6), 2.35, BY + 0.05, BZ + 0.1)
  box(0.22, 0.012, 0.14, std(0x15803d, 0.5, 0.2), 2.3, BY + 0.072, BZ + 0.1)
  ;[0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b].forEach((c, i) => box(0.04, 0.03, 0.04, std(c, 0.4), 2.18 + i * 0.09, BY + 0.08, BZ + 0.12))
  for (let i = 0; i < 8; i++) box(0.18, 0.08, 0.14, std([0x93c5fd, 0xfca5a5, 0x86efac, 0xfde68a][i % 4], 0.4, 0, { transparent: true, opacity: 0.85 }), 2.4 + (i % 4) * 0.2, BY + 0.075, BZ - 0.35 + Math.floor(i / 4) * 0.16)

  // noutbuk
  const lapScreen = canvasTex(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#111a33'; ctx.fillRect(0, 0, w, 30)
    text(ctx, 'fidgo_rc_firmware.ino', 14, 15, 15, '#94a3b8', 600, 'left', 'Consolas')
    const lines = [
      ['#c084fc', '#define PWM_FREQ   16000'],
      ['#c084fc', '#define LED_R_OHM  47'],
      ['#94a3b8', '// H-ko\'prik: oldinga / orqaga'],
      ['#7dd3fc', 'void drive(int duty) {'],
      ['#e2e8f0', '  analogWrite(M1A, duty);'],
      ['#e2e8f0', '  analogWrite(M1B, 0);'],
      ['#7dd3fc', '}'],
      ['#94a3b8', '// BMS: U < 3.0 V -> to\'xtat'],
      ['#7dd3fc', 'if (vbat < 3.00) stopAll();'],
      ['#fbbf24', 'Serial.println(vbat);'],
    ]
    lines.forEach(([c, s], i) => text(ctx, s, 16, 50 + i * 26, 17, c, 500, 'left', 'Consolas'))
  })
  const lap = new THREE.Group()
  lap.position.set(-3.05 + 0.55, BY + 0.035, BZ + 0.05)
  lap.rotation.y = 0.35
  group.add(lap)
  box(0.62, 0.025, 0.42, std(0x9ca3af, 0.35, 0.7), 0, 0.012, 0, lap)
  const lid = new THREE.Group()
  lid.position.set(0, 0.025, -0.21)
  lid.rotation.x = -0.28
  lap.add(lid)
  box(0.62, 0.4, 0.018, std(0x9ca3af, 0.35, 0.7), 0, 0.2, 0, lid)
  plane(0.58, 0.36, new THREE.MeshBasicMaterial({ map: lapScreen.tex }), 0, 0.2, 0.011, 0, 0, lid)

  // pult turadigan joy
  const remoteSpot = new THREE.Vector3(2.75, BY + 0.2, BZ + 0.25)

  // ---------- kuzovlar stellaji (chap devor) ----------
  const sign = canvasTex(1024, 192, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#f97316'; ctx.fillRect(0, h - 14, w, 14)
    text(ctx, 'KUZOVLAR STELLAJI', w / 2, h / 2 - 22, 72, '#f8fafc', 800, 'center')
    text(ctx, 'Kerakli kuzovni bosing — mashinaga kiydiriladi', w / 2, h / 2 + 46, 34, '#94a3b8', 500, 'center')
  })
  plane(5.4, 1.0, new THREE.MeshBasicMaterial({ map: sign.tex }), -W / 2 + 0.03, 3.6, 0, Math.PI / 2)

  const pedestals = []
  const SX = -W / 2 + 1.25
  BODY_ORDER.forEach((id, i) => {
    const z = -3.9 + i * 1.56
    const ped = new THREE.Group()
    ped.position.set(SX, 0, z)
    group.add(ped)
    cyl(0.62, 0.68, 0.5, std(0x1e293b, 0.45, 0.4), 0, 0.25, 0, 0, 0, ped, 40)
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.02, 8, 48), ringMat)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.5
    ped.add(ring)
    const turn = new THREE.Group()
    turn.position.y = 0.51
    ped.add(turn)
    const built = buildBody(id)
    const mini = new THREE.Group()
    mini.add(built.group)
    const ws = built.def.wheelScale
    const tireMat = std(0x18181b, 0.85)
    const rimMat = std(0xcbd5e1, 0.25, 0.85)
    ;[[-0.92, 1.12], [0.92, 1.12], [-0.92, -1.12], [0.92, -1.12]].forEach(([x, wz]) => {
      cyl(0.35 * ws, 0.35 * ws, 0.29, tireMat, x, 0.35 * ws, wz, 0, Math.PI / 2, mini, 22)
      cyl(0.21 * ws, 0.21 * ws, 0.3, rimMat, x, 0.35 * ws, wz, 0, Math.PI / 2, mini, 16)
    })
    mini.scale.setScalar(0.27)
    turn.add(mini)
    // nom yorlig'i
    const lab = canvasTex(512, 128, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(15,23,42,0.88)'
      ctx.beginPath(); ctx.roundRect(4, 4, w - 8, h - 8, 26); ctx.fill()
      text(ctx, built.def.short, w / 2, 48, 44, '#f8fafc', 800, 'center')
      text(ctx, `Cx ${built.def.cx.toFixed(2)} · ${built.def.mass} g`, w / 2, 94, 28, '#7dd3fc', 600, 'center', 'Consolas')
    })
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: lab.tex, transparent: true }))
    sprite.scale.set(1.15, 0.29, 1)
    sprite.position.y = 1.32
    ped.add(sprite)
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 1.4), new THREE.MeshBasicMaterial({ visible: false }))
    hit.position.y = 0.8
    hit.userData.bodyId = id
    ped.add(hit)
    pickables.push(hit)
    pedestals.push({ id, ring, ringMat, turn })
  })

  // ---------- o'ng devor: sxema doskasi, plakat, shkaf ----------
  const board = canvasTex(1024, 560, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h)
    text(ctx, 'H-ko\'prik (Q1–Q4) + PWM', 40, 44, 40, '#1d4ed8', 800)
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 5
    const L = (a, b, c, d) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke() }
    L(90, 110, 560, 110); L(90, 480, 560, 480)
    ;[150, 500].forEach((x) => { L(x, 110, x, 170); L(x, 250, x, 330); L(x, 410, x, 480) })
    ;[[150, 170, 'Q1', '#059669'], [500, 170, 'Q2', '#d97706'], [150, 330, 'Q3', '#d97706'], [500, 330, 'Q4', '#059669']].forEach(([x, y, n, c]) => {
      ctx.strokeStyle = c; ctx.strokeRect(x - 40, y, 80, 80); text(ctx, n, x, y + 40, 32, c, 800, 'center'); ctx.strokeStyle = '#0f172a'
    })
    L(150, 290, 270, 290); L(380, 290, 500, 290)
    ctx.beginPath(); ctx.arc(325, 290, 55, 0, Math.PI * 2); ctx.stroke()
    text(ctx, 'M', 325, 292, 48, '#0f172a', 800, 'center')
    text(ctx, '+U bat', 600, 110, 28, '#dc2626', 700)
    text(ctx, 'GND', 600, 480, 28, '#334155', 700)
    text(ctx, 'D = t_on / T', 640, 220, 38, '#0f172a', 700, 'left', 'Consolas')
    text(ctx, 'U_o\'rt = D · U_bat', 640, 280, 38, '#0f172a', 700, 'left', 'Consolas')
    text(ctx, 'R = (U - U_f) / I_f', 640, 340, 38, '#0f172a', 700, 'left', 'Consolas')
    text(ctx, 'F = ½·ρ·Cx·A·v²', 640, 400, 38, '#b91c1c', 700, 'left', 'Consolas')
  })
  const boardG = new THREE.Group()
  boardG.position.set(W / 2 - 0.05, 2.5, -1.6)
  boardG.rotation.y = -Math.PI / 2
  group.add(boardG)
  box(3.9, 2.2, 0.05, std(0x94a3b8, 0.4, 0.6), 0, 0, -0.02, boardG)
  plane(3.75, 2.05, new THREE.MeshStandardMaterial({ map: board.tex, roughness: 0.35 }), 0, 0, 0.006, 0, 0, boardG)
  box(2.0, 0.05, 0.12, std(0x94a3b8, 0.4, 0.6), 0, -1.12, 0.05, boardG)

  const poster = canvasTex(512, 720, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#1e3a8a'); g.addColorStop(1, '#7c2d12')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    text(ctx, 'FIDGO RC', w / 2, 110, 84, '#f8fafc', 900, 'center')
    text(ctx, 'LABORATORIYA', w / 2, 190, 46, '#fdba74', 800, 'center')
    ;['JH2601R13V3 plata', '2.4 GHz radio boshqaruv', 'H-ko\'prik motor drayveri', 'Li-Ion 18650 + BMS', 'TP4056 USB zaryad', '113 kHz bug\' generatori'].forEach((s, i) =>
      text(ctx, '• ' + s, 50, 300 + i * 56, 30, '#e2e8f0', 600))
    text(ctx, 'Elektronika sxemalar fani', w / 2, h - 50, 28, '#cbd5e1', 600, 'center')
  })
  // plakat — orqa devorning o'ng tomonida
  plane(1.5, 2.1, new THREE.MeshStandardMaterial({ map: poster.tex, roughness: 0.6 }), 5.4, 2.5, -D / 2 + 0.03)

  const cab = new THREE.Group()
  cab.position.set(W / 2 - 0.45, 0, -4.6)
  cab.rotation.y = -Math.PI / 2
  group.add(cab)
  box(1.3, 1.1, 0.6, std(0xb91c1c, 0.4, 0.4), 0, 0.6, 0, cab)
  for (let i = 0; i < 5; i++) {
    box(1.22, 0.012, 0.01, std(0x450a0a, 0.5), 0, 0.2 + i * 0.2, 0.301, cab)
    box(0.3, 0.035, 0.04, std(0xd1d5db, 0.3, 0.8), 0, 0.28 + i * 0.2, 0.32, cab)
  }
  cyl(0.1, 0.1, 0.12, std(0x22c55e, 0.5), 0.35, 1.21, 0, 0, 0, cab)

  // o't o'chirgich
  cyl(0.11, 0.11, 0.6, std(0xdc2626, 0.35, 0.3), W / 2 - 0.25, 0.42, 5.65)
  cyl(0.04, 0.05, 0.1, std(0x111827, 0.4), W / 2 - 0.25, 0.77, 5.65)

  // javon: batareyalar va zaryadlovchilar
  const rack = new THREE.Group()
  rack.position.set(-W / 2 + 1.6, 0, -D / 2 + 0.45)
  group.add(rack)
  ;[-0.7, 0.7].forEach((x) => [-0.22, 0.22].forEach((z) => box(0.05, 2.0, 0.05, metal, x, 1.0, z, rack)))
  ;[0.4, 1.0, 1.6].forEach((y, s) => {
    box(1.5, 0.03, 0.5, metal, 0, y, 0, rack)
    for (let k = 0; k < 6; k++) {
      if (s === 1) cyl(0.04, 0.04, 0.17, std(k % 2 ? 0x0284c7 : 0x16a34a, 0.4, 0.3), -0.55 + k * 0.22, y + 0.1, 0, 0, 0, rack, 14)
      else box(0.2, 0.14, 0.3, std([0x60a5fa, 0xf87171, 0x4ade80, 0xfacc15][(k + s) % 4], 0.45), -0.6 + k * 0.24, y + 0.085, 0, rack)
    }
  })

  // ---------- o'ng devor: haqiqiy modellar vitrinasi (Kenney Car Kit, CC0) ----------
  const showcase = []
  const VX = W / 2 - 0.55 // vitrina markazi (x)
  const VZ0 = 0.9
  const VZ1 = 5.3
  const vitrina = new THREE.Group()
  group.add(vitrina)
  const frameMat = std(0x1f2937, 0.4, 0.6)
  const shelfMat = std(0xe2e8f0, 0.3, 0.2)
  const len = VZ1 - VZ0
  const midZ = (VZ0 + VZ1) / 2
  box(1.0, 0.5, len, frameMat, VX, 0.25, midZ, vitrina) // tumba
  ;[1.55, 2.6].forEach((y) => box(0.95, 0.04, len, shelfMat, VX, y - 0.02, midZ, vitrina))
  box(1.0, 0.06, len, frameMat, VX, 3.62, midZ, vitrina)
  ;[VZ0, VZ1].forEach((z) => box(1.0, 3.62, 0.06, frameMat, VX, 1.81, z, vitrina))
  box(0.04, 3.1, len, std(0x0f172a, 0.6), W / 2 - 0.04, 2.05, midZ, vitrina)
  // ichki yoritgich
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
  ;[1.5, 2.55, 3.56].forEach((y) => box(0.05, 0.02, len - 0.1, stripMat, VX - 0.4, y, midZ, vitrina))
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.1, depthWrite: false })
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.08, 3.1), glassMat)
  glassPane.position.set(VX - 0.5, 2.05, midZ)
  glassPane.rotation.y = -Math.PI / 2
  vitrina.add(glassPane)
  const vSign = canvasTex(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#22c55e'; ctx.fillRect(0, h - 12, w, 12)
    text(ctx, 'HAQIQIY MODELLAR', w / 2, h / 2 - 20, 64, '#f8fafc', 800, 'center')
    text(ctx, 'Kenney Car Kit · CC0 litsenziya · bosing — kiydiriladi', w / 2, h / 2 + 40, 30, '#94a3b8', 500, 'center')
  })
  plane(len - 0.2, 0.72, new THREE.MeshBasicMaterial({ map: vSign.tex }), W / 2 - 0.03, 4.15, midZ, -Math.PI / 2)
  const slotW = len / 4
  ;(typeof MODEL_ORDER !== 'undefined' ? MODEL_ORDER : []).forEach((id, i) => {
    const col = i % 4
    const y = i < 4 ? 2.6 : 1.55
    const z = VZ0 + slotW * (col + 0.5)
    const slot = new THREE.Group()
    slot.position.set(VX - 0.05, y, z)
    vitrina.add(slot)
    const turn = new THREE.Group()
    slot.add(turn)
    const built = buildBody(id)
    const mini = new THREE.Group()
    mini.add(built.group)
    const lay = built.def.wheels
    built.wheelMeshes().forEach((wm, k) => {
      wm.position.set(k % 2 ? lay.x : -lay.x, lay.r, k < 2 ? lay.zf : lay.zr)
      mini.add(wm)
    })
    mini.scale.setScalar(0.2)
    turn.add(mini)
    const tag = canvasTex(512, 128, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(15,23,42,0.88)'
      ctx.beginPath(); ctx.roundRect(4, 4, w - 8, h - 8, 26); ctx.fill()
      text(ctx, built.def.short, w / 2, 48, 44, '#f8fafc', 800, 'center')
      text(ctx, `Cx ${built.def.cx.toFixed(2)} · ${built.def.mass} g`, w / 2, 94, 28, '#86efac', 600, 'center', 'Consolas')
    })
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.tex, transparent: true }))
    sprite.scale.set(0.8, 0.2, 1)
    sprite.position.set(-0.35, 0.82, 0)
    slot.add(sprite)
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, slotW * 0.95), new THREE.MeshBasicMaterial({ visible: false }))
    hit.position.y = 0.45
    hit.userData.bodyId = id
    slot.add(hit)
    pickables.push(hit)
    showcase.push({ id, turn, sprite })
  })

  // ---------- jonli displeylarni chizish ----------
  let oscTex = null
  function drawPsu(v, a) {
    const { ctx, canvas, tex } = psuDisp
    ctx.fillStyle = '#04140c'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    text(ctx, v.toFixed(2) + ' V', 30, 80, 86, '#4ade80', 700, 'left', 'Consolas')
    text(ctx, (a / 1000).toFixed(3) + ' A', 30, 185, 70, '#fbbf24', 700, 'left', 'Consolas')
    text(ctx, 'CV', canvas.width - 30, 50, 34, '#22c55e', 800, 'right', 'Consolas')
    tex.needsUpdate = true
  }
  function drawMm(s) {
    const { ctx, canvas, tex } = mmDisp
    ctx.fillStyle = '#a3b18a'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    text(ctx, s, canvas.width - 14, canvas.height / 2 + 4, 52, '#111827', 700, 'right', 'Consolas')
    tex.needsUpdate = true
  }
  function drawDyno(info) {
    const { ctx, canvas, tex } = dynoScreen
    const w = canvas.width
    const h = canvas.height
    ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, w, h)
    text(ctx, 'DINAMOMETR', 22, 30, 26, '#94a3b8', 800)
    text(ctx, info.body, w - 22, 30, 24, '#fdba74', 700, 'right')
    text(ctx, info.speed.toFixed(1), 22, 112, 96, '#38bdf8', 800, 'left', 'Consolas')
    text(ctx, 'km/soat', 250, 130, 30, '#7dd3fc', 600)
    text(ctx, `P = ${info.power.toFixed(2)} W`, 22, 200, 34, '#4ade80', 700, 'left', 'Consolas')
    text(ctx, `F_havo = ${info.drag.toFixed(0)} mN`, 22, 246, 34, '#fca5a5', 700, 'left', 'Consolas')
    text(ctx, `Max: ${info.max.toFixed(1)} km/soat`, 22, 292, 28, '#facc15', 600, 'left', 'Consolas')
    tex.needsUpdate = true
  }

  let frame = 0
  function update(info) {
    frame++
    if (info.oscCanvas) {
      if (!oscTex || oscTex.image !== info.oscCanvas) {
        oscTex = new THREE.CanvasTexture(info.oscCanvas)
        oscTex.encoding = THREE.sRGBEncoding
        oscScreen.material.map = oscTex
        oscScreen.material.needsUpdate = true
      }
      oscTex.needsUpdate = true
    }
    if (frame % 6 === 0) {
      drawPsu(info.voltage, info.currentMa)
      drawMm(info.mmText)
      drawDyno(info)
    }
    const t = performance.now() * 0.001
    pedestals.forEach((p) => {
      const on = p.id === info.bodyId
      p.ringMat.color.setHex(on ? 0xf97316 : 0x38bdf8)
      p.ring.scale.setScalar(on ? 1 + Math.sin(t * 4) * 0.03 : 1)
      p.turn.rotation.y = t * 0.35 + (on ? 0 : 0)
    })
    showcase.forEach((p, i) => {
      const on = p.id === info.bodyId
      p.turn.rotation.y = on ? t * 1.2 : Math.sin(t * 0.5 + i) * 0.5 - Math.PI / 2
      p.sprite.material.color.setHex(on ? 0xfdba74 : 0xffffff)
    })
  }

  drawPsu(4.12, 145)
  drawMm('4.12 V')
  drawDyno({ body: '', speed: 0, power: 0, drag: 0, max: 0 })

  return { group, rollers, pickables, lights, remoteSpot, update, size: { W, D, H }, benchZ: BZ, benchY: BY, shelfX: SX, showcase: { x: VX, z: midZ } }
}
