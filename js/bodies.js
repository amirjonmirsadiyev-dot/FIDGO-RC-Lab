// FIDGO RC 3D LAB — kuzovlar (avtomobil korpuslari).
// Har bir kuzov yon profil chizig'idan "siqib chiqarish" (extrude) usulida quriladi:
// pastki qism g'ildirak arkalari bilan, kabina oynalari bilan, keyin mayda detallar.
// Mashinaning oldi +Z tomonda, g'ildiraklar x = ±0.92, z = ±1.12 da turadi.

const BODY_ORDER = ['karton', 'sedan', 'sport', 'jip', 'pikap', 'formula']

const BODY_DEFS = {
  karton: {
    name: 'FIDGO karton maket', short: 'Karton maket', color: 0x9e7447, wheelScale: 1,
    mass: 410, cx: 0.52, area: 150,
    desc: 'Asl qo\'lda yasalgan karton korpus: issiq yelim choklari, yog\'och tayoqchalar, V8 bezak dvigateli va oq orqa qanot.',
    vapor: { x: 0, y: 1.18, z: -1.25, up: 1.35, back: 0.85 },
  },
  sedan: {
    name: 'Shahar sedani', short: 'Sedan', color: 0x2563eb, wheelScale: 1,
    mass: 460, cx: 0.32, area: 135,
    desc: 'To\'rt eshikli klassik sedan: silliq kapot, alohida yukxona, xrom eshik tutqichlari.',
    vapor: { x: 0.5, y: 0.25, z: -2.05, up: 0.7, back: 1.4 },
  },
  sport: {
    name: 'Sport kupe', short: 'Sport kupe', color: 0xdc2626, wheelScale: 1,
    mass: 430, cx: 0.29, area: 110,
    desc: 'Past va keng sport kupe: fastbek tom, havo olgichlar, old splitter va orqa antiqanot.',
    vapor: { x: 0, y: 0.26, z: -2.1, up: 0.6, back: 1.5 },
  },
  jip: {
    name: 'Yo\'ltanlamas 4x4', short: 'Jip 4x4', color: 0x4d7c0f, wheelScale: 1.12,
    mass: 560, cx: 0.45, area: 185,
    desc: 'Baland klirensli to\'rtburchak jip: himoya bamperi, tom bagajnigi, chiroq paneli va zaxira g\'ildirak.',
    vapor: { x: 0.62, y: 0.4, z: -2.08, up: 0.8, back: 1.3 },
  },
  pikap: {
    name: 'Pikap', short: 'Pikap', color: 0xea580c, wheelScale: 1.06,
    mass: 540, cx: 0.44, area: 175,
    desc: 'Ikki o\'rindiqli kabina va ochiq yuk kuzovi, xrom bamperlar va xavfsizlik ramasi.',
    vapor: { x: 0.62, y: 0.36, z: -2.1, up: 0.8, back: 1.3 },
  },
  formula: {
    name: 'Formula bolid', short: 'Formula', color: 0xe11d48, wheelScale: 1,
    mass: 350, cx: 0.55, area: 90,
    desc: 'Ochiq g\'ildirakli poyga bolidi: ingichka monokok, yon pontonlar, old va orqa qanotlar, Halo himoyasi.',
    vapor: { x: 0, y: 0.62, z: -1.95, up: 0.7, back: 1.3 },
  },
}

// tezlik koeffitsienti: quvvat cheklangan maksimal tezlik  v_max ~ (P / (Cx·A))^(1/3)
BODY_ORDER.forEach((id) => {
  const d = BODY_DEFS[id]
  d.kind = 'own'
  // g'ildiraklar joylashuvi: yarim iz (x), old va orqa o'q (z), radius
  d.wheels = { x: 0.92, zf: 1.12, zr: -1.12, r: 0.35 * d.wheelScale }
})

const buildBody = (() => {
  let cardTex = null
  function cardboardTexture() {
    if (cardTex) return cardTex
    const c = document.createElement('canvas')
    c.width = 1024; c.height = 1024
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#c49a6c'
    ctx.fillRect(0, 0, 1024, 1024)
    for (let y = 0; y < 1024; y += 16) {
      const grad = ctx.createLinearGradient(0, y, 0, y + 16)
      grad.addColorStop(0, 'rgba(65, 42, 20, 0.34)')
      grad.addColorStop(0.5, 'rgba(255, 238, 212, 0.22)')
      grad.addColorStop(1, 'rgba(65, 42, 20, 0.34)')
      ctx.fillStyle = grad
      ctx.fillRect(0, y, 1024, 16)
    }
    for (let i = 0; i < 18000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(40,25,10,0.06)'
      ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2)
    }
    ctx.fillStyle = 'rgba(45, 38, 32, 0.55)'
    ctx.fillRect(509, 0, 6, 1024)
    cardTex = new THREE.CanvasTexture(c)
    cardTex.anisotropy = 8
    cardTex.wrapS = THREE.RepeatWrapping
    cardTex.wrapT = THREE.RepeatWrapping
    return cardTex
  }

  // ---------- materiallar ----------
  // rang sRGB dan chiziqli fazoga o'tkaziladi, aks holda ekranda ochroq (pastel) chiqadi
  const paint = (color) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color).convertSRGBToLinear(), metalness: 0.25, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.1 })
  const glass = () => new THREE.MeshPhysicalMaterial({ color: 0x0b1220, metalness: 0.3, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.88 })
  const trim = () => new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.62, metalness: 0.2 })
  const chrome = () => new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.18, metalness: 0.92 })
  const lens = () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef9c3, emissiveIntensity: 0.55, roughness: 0.15 })
  const tail = () => new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xdc2626, emissiveIntensity: 0.85, roughness: 0.3 })

  // ---------- geometriya yordamchilari ----------
  // top: [z, y] nuqtalar old-pastdan tepadan o'tib orqa-pastgacha (z kamayib boradi)
  function sideShape(top, bottom, arches, straight) {
    const s = new THREE.Shape()
    const front = top[0]
    const rear = top[top.length - 1]
    s.moveTo(rear[0], bottom)
    arches
      .slice()
      .sort((a, b) => a[0] - b[0])
      .forEach(([zc, yc, r]) => {
        const dy = bottom - yc
        if (Math.abs(dy) >= r) return
        const dz = Math.sqrt(r * r - dy * dy)
        s.lineTo(zc - dz, bottom)
        s.absarc(zc, yc, r, Math.atan2(dy, -dz), Math.atan2(dy, dz), true)
      })
    s.lineTo(front[0], bottom)
    s.lineTo(front[0], front[1])
    if (straight) top.slice(1).forEach(([z, y]) => s.lineTo(z, y))
    else s.splineThru(top.slice(1).map(([z, y]) => new THREE.Vector2(z, y)))
    s.lineTo(rear[0], bottom)
    return s
  }

  function extrude(shape, width, bevel) {
    const depth = Math.max(0.01, width - 2 * bevel)
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel * 0.8,
      bevelSegments: 4,
      curveSegments: 28,
      steps: 1,
    })
    g.translate(0, 0, -depth / 2)
    g.rotateY(-Math.PI / 2) // profil uzunligi -> dunyo Z, siqish -> dunyo X
    g.computeVertexNormals()
    return g
  }

  function solid(top, { bottom = 0.2, arches = [], width = 1.7, bevel = 0.05, straight = false }, mat) {
    return new THREE.Mesh(extrude(sideShape(top, bottom, arches, straight), width, bevel), mat)
  }

  function box(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, rz)
    return m
  }

  function cyl(rt, rb, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 18) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, rz)
    return m
  }

  // a va b nuqtalar orasidagi tayoqcha (richag, rama)
  function rod(a, b, r, mat) {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const len = va.distanceTo(vb)
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat)
    m.position.copy(va).add(vb).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize())
    return m
  }

  // shisha plastina: profilning p0 -> p1 kesmasi bo'ylab, tashqariga biroz chiqarilgan
  function glassPlate(p0, p1, width, mat, out = 0.035) {
    const dz = p1[0] - p0[0]
    const dy = p1[1] - p0[1]
    const len = Math.hypot(dz, dy)
    const nz = dy / len
    const ny = -dz / len
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, 0.014, len * 0.88), mat)
    m.position.set(0, (p0[1] + p1[1]) / 2 + ny * out, (p0[0] + p1[0]) / 2 + nz * out)
    m.rotation.x = Math.atan2(-dy / len, dz / len)
    return m
  }

  function yAt(top, z) {
    for (let i = 0; i < top.length - 1; i++) {
      const [z0, y0] = top[i]
      const [z1, y1] = top[i + 1]
      if ((z <= z0 && z >= z1) || (z >= z0 && z <= z1)) {
        const t = z1 === z0 ? 0 : (z - z0) / (z1 - z0)
        return y0 + (y1 - y0) * t
      }
    }
    return top[0][1]
  }

  // kabina: bo'yalgan qobiq + yon oynalar + old/orqa oyna + ustunlar
  function cabin(group, top, { bottom, width, straight = false, pillars = [] }, paintMat, glassMat) {
    const shell = solid(top, { bottom, width, bevel: 0.035, straight }, paintMat)
    group.add(shell)

    // yon oynalar: kabina profilini markazga tomon kichraytirib olamiz
    const zs = top.map((p) => p[0])
    const cz = (Math.max(...zs) + Math.min(...zs)) / 2
    const maxY = Math.max(...top.map((p) => p[1]))
    const wb = bottom + 0.07
    const inner = top.map(([z, y]) => [cz + (z - cz) * 0.86, wb + (y - wb) * 0.8])
    const win = new THREE.Shape()
    const f = inner[0]
    const r = inner[inner.length - 1]
    win.moveTo(r[0], wb)
    win.lineTo(f[0], wb)
    if (straight) inner.slice(1, -1).forEach(([z, y]) => win.lineTo(z, y))
    else win.splineThru(inner.slice(1, -1).map(([z, y]) => new THREE.Vector2(z, y)))
    win.lineTo(r[0], wb)
    group.add(new THREE.Mesh(extrude(win, width + 0.026, 0), glassMat))

    pillars.forEach((pz) => {
      const ty = yAt(top, pz) - 0.02
      group.add(box(width + 0.04, Math.min(ty, maxY) - wb + 0.02, 0.08, paintMat, 0, (ty + wb) / 2, pz))
    })

    const shrink = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
    group.add(glassPlate(shrink(top[0], top[1], 0.08), top[1], width * 0.84, glassMat))
    const n = top.length
    group.add(glassPlate(top[n - 2], shrink(top[n - 1], top[n - 2], 0.08), width * 0.84, glassMat))
  }

  function headlight(group, x, y, z, w, h, lensMat, trimMat) {
    group.add(box(w + 0.04, h + 0.04, 0.05, trimMat, x, y, z - 0.01))
    group.add(box(w, h, 0.04, lensMat, x, y, z + 0.015))
  }

  function archFlare(group, x, z, r, mat) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 8, 22, Math.PI), mat)
    t.rotation.y = Math.PI / 2
    t.position.set(x, r * 0.86, z)
    group.add(t)
  }

  // ---------- kuzovlar ----------
  const BUILDERS = {
    karton(g, m) {
      const card = new THREE.MeshStandardMaterial({ color: 0x9e7447, map: cardboardTexture(), bumpMap: cardboardTexture(), bumpScale: 0.022, metalness: 0.02, roughness: 0.88 })
      const glue = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.35, metalness: 0.08, transparent: true, opacity: 0.85 })
      const wood = new THREE.MeshStandardMaterial({ color: 0xc2925a, roughness: 0.82 })
      const wing = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.05, roughness: 0.52 })
      m.paint.push(card)
      m.box = true

      g.add(box(1.56, 0.38, 1.05, card, 0, 0.56, 1.15, 0.2))
      ;[-0.8, 0.8].forEach((ax) => {
        ;[1.12, -1.12].forEach((az) => {
          const arch = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.045, 8, 18, Math.PI), card)
          arch.rotation.y = Math.PI / 2
          arch.position.set(ax, 0.36, az)
          g.add(arch)
        })
        g.add(cyl(0.016, 0.016, 1.52, glue, ax * 0.96, 0.72, 0, Math.PI / 2))
      })
      g.add(box(1.64, 0.17, 0.2, wood, 0, 0.36, 1.68))
      g.add(box(1.6, 0.045, 0.05, glue, 0, 0.45, 1.74))
      const steer = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 8, 18), m.trim)
      steer.position.set(0, 0.64, 0.55)
      steer.rotation.x = -0.5
      g.add(steer)
      ;[-0.32, 0.32].forEach((wx) => g.add(cyl(0.018, 0.018, 0.68, wood, wx, 0.58, -0.55, -0.45, 0, 0, 8)))
      g.add(box(1.58, 0.07, 1.02, card, 0, 0.74, -1.12))
      g.add(box(0.46, 0.28, 0.58, m.chrome, 0, 0.9, -1.08))
      ;[-0.22, 0.22].forEach((vx) => g.add(box(0.16, 0.14, 0.54, m.chrome, vx, 0.96, -1.08, 0, 0, vx < 0 ? 0.38 : -0.38)))
      g.add(cyl(0.11, 0.11, 0.06, m.trim, 0, 1.18, -1.02))
      g.add(cyl(0.11, 0.11, 0.52, m.chrome, 0, 1.06, -1.08, Math.PI / 2))
      ;[-0.45, 0.45].forEach((px) => g.add(cyl(0.022, 0.022, 0.42, wood, px, 0.96, -1.42, -0.22, 0, 0, 8)))
      g.add(box(1.66, 0.04, 0.34, wing, 0, 1.18, -1.48, 0.14))
      return [[-0.42, 0.5, 1.68], [0.42, 0.5, 1.68]]
    },

    sedan(g, m) {
      const p = paint(BODY_DEFS.sedan.color)
      m.paint.push(p)
      const lower = [[1.93, 0.22], [1.98, 0.4], [1.92, 0.56], [1.6, 0.66], [1.0, 0.72], [0.4, 0.75], [-0.6, 0.77], [-1.4, 0.78], [-1.85, 0.72], [-1.98, 0.5], [-1.95, 0.22]]
      g.add(solid(lower, { bottom: 0.2, width: 1.74, arches: [[1.12, 0.35, 0.43], [-1.12, 0.35, 0.43]] }, p))
      cabin(g, [[0.9, 0.74], [0.25, 1.12], [-0.45, 1.16], [-1.0, 1.1], [-1.55, 0.78]], { bottom: 0.73, width: 1.5, pillars: [-0.2] }, p, m.glass)
      ;[-0.58, 0.58].forEach((x) => headlight(g, x, 0.57, 1.9, 0.36, 0.11, m.lens, m.trim))
      ;[-0.62, 0.62].forEach((x) => g.add(box(0.34, 0.1, 0.05, m.tail, x, 0.66, -1.95)))
      g.add(box(0.72, 0.14, 0.05, m.trim, 0, 0.42, 1.98))
      g.add(box(1.62, 0.08, 0.1, m.trim, 0, 0.25, 1.95))
      g.add(box(1.62, 0.08, 0.1, m.trim, 0, 0.27, -1.95))
      ;[-1, 1].forEach((s) => {
        g.add(box(0.12, 0.07, 0.16, p, s * 0.86, 0.86, 0.62))
        g.add(box(0.02, 0.03, 0.14, m.chrome, s * 0.875, 0.65, 0.12))
        g.add(box(0.02, 0.03, 0.14, m.chrome, s * 0.875, 0.65, -0.72))
        g.add(box(0.015, 0.012, 2.6, m.chrome, s * 0.872, 0.73, -0.2))
      })
      g.add(cyl(0.05, 0.05, 0.16, m.chrome, 0.5, 0.25, -1.98, Math.PI / 2))
      return [[-0.58, 0.57, 1.94], [0.58, 0.57, 1.94]]
    },

    sport(g, m) {
      const p = paint(BODY_DEFS.sport.color)
      m.paint.push(p)
      const lower = [[2.02, 0.2], [2.08, 0.32], [2.0, 0.44], [1.5, 0.53], [0.8, 0.62], [0.0, 0.67], [-0.9, 0.69], [-1.6, 0.68], [-1.98, 0.6], [-2.04, 0.4], [-2.0, 0.2]]
      g.add(solid(lower, { bottom: 0.16, width: 1.84, arches: [[1.12, 0.35, 0.42], [-1.12, 0.35, 0.42]] }, p))
      cabin(g, [[0.7, 0.64], [0.05, 0.98], [-0.55, 1.0], [-1.3, 0.8], [-1.75, 0.68]], { bottom: 0.63, width: 1.34 }, p, m.glass)
      ;[-0.62, 0.62].forEach((x) => headlight(g, x, 0.46, 1.98, 0.38, 0.06, m.lens, m.trim))
      g.add(box(1.5, 0.05, 0.04, m.tail, 0, 0.6, -2.02))
      g.add(box(1.8, 0.035, 0.22, m.trim, 0, 0.17, 2.0))
      g.add(box(1.4, 0.12, 0.14, m.trim, 0, 0.24, -2.0))
      ;[-1, 1].forEach((s) => {
        g.add(box(0.04, 0.2, 0.5, m.trim, s * 0.93, 0.42, -0.55))
        g.add(box(0.16, 0.012, 0.32, m.trim, s * 0.32, 0.56, 1.25, -0.12))
        g.add(box(0.11, 0.06, 0.15, p, s * 0.78, 0.8, 0.42))
        g.add(cyl(0.022, 0.022, 0.3, m.trim, s * 0.5, 0.83, -1.75))
        g.add(box(0.03, 0.16, 0.4, m.trim, s * 0.9, 1.0, -1.8))
        g.add(cyl(0.055, 0.055, 0.14, m.chrome, s * 0.25, 0.25, -2.06, Math.PI / 2))
      })
      g.add(box(1.8, 0.04, 0.38, p, 0, 0.99, -1.8, 0.1))
      return [[-0.62, 0.46, 2.02], [0.62, 0.46, 2.02]]
    },

    jip(g, m) {
      const p = paint(BODY_DEFS.jip.color)
      p.metalness = 0.15
      p.roughness = 0.5
      m.paint.push(p)
      const lower = [[1.95, 0.36], [2.0, 0.62], [1.96, 0.88], [1.7, 0.93], [0.8, 0.96], [-1.9, 0.97], [-1.97, 0.92], [-2.0, 0.6], [-1.97, 0.36]]
      g.add(solid(lower, { bottom: 0.34, width: 1.86, straight: true, arches: [[1.12, 0.39, 0.49], [-1.12, 0.39, 0.49]] }, p))
      cabin(g, [[0.8, 0.95], [0.45, 1.45], [-1.85, 1.47], [-1.9, 0.96]], { bottom: 0.94, width: 1.66, straight: true, pillars: [-0.35, -1.15] }, p, m.glass)
      ;[-0.93, 0.93].forEach((x) => [1.12, -1.12].forEach((z) => archFlare(g, x, z, 0.52, m.trim)))
      ;[-0.62, 0.62].forEach((x) => {
        g.add(cyl(0.12, 0.12, 0.05, m.trim, x, 0.74, 1.98, Math.PI / 2))
        g.add(cyl(0.095, 0.095, 0.05, m.lens, x, 0.74, 2.0, Math.PI / 2))
      })
      g.add(box(0.8, 0.26, 0.05, m.trim, 0, 0.72, 1.99))
      // himoya bamperi
      g.add(cyl(0.035, 0.035, 1.5, m.trim, 0, 0.5, 2.1, 0, 0, Math.PI / 2))
      g.add(cyl(0.035, 0.035, 1.1, m.trim, 0, 0.78, 2.12, 0, 0, Math.PI / 2))
      ;[-0.5, 0.5].forEach((x) => g.add(rod([x, 0.42, 2.0], [x, 0.8, 2.12], 0.035, m.trim)))
      // tom bagajnigi va chiroq paneli
      ;[-0.7, 0.7].forEach((x) => g.add(box(0.05, 0.05, 2.1, m.trim, x, 1.55, -0.7)))
      ;[0.2, -0.5, -1.2].forEach((z) => g.add(box(1.45, 0.04, 0.05, m.trim, 0, 1.56, z)))
      g.add(box(1.2, 0.09, 0.1, m.trim, 0, 1.58, 0.4))
      ;[-0.45, -0.15, 0.15, 0.45].forEach((x) => g.add(box(0.22, 0.06, 0.02, m.lens, x, 1.58, 0.46)))
      // zaxira g'ildirak
      g.add(cyl(0.36, 0.36, 0.2, m.trim, 0, 0.95, -2.12, Math.PI / 2, 0, 0, 24))
      g.add(cyl(0.18, 0.18, 0.22, m.chrome, 0, 0.95, -2.12, Math.PI / 2))
      ;[-0.86, 0.86].forEach((x) => g.add(box(0.1, 0.26, 0.04, m.tail, x, 0.76, -1.99)))
      g.add(cyl(0.05, 0.05, 0.85, m.trim, 0.93, 1.25, 0.75))
      g.add(cyl(0.05, 0.05, 0.16, m.chrome, 0.62, 0.4, -2.02, Math.PI / 2))
      return [[-0.62, 0.74, 2.02], [0.62, 0.74, 2.02]]
    },

    pikap(g, m) {
      const p = paint(BODY_DEFS.pikap.color)
      m.paint.push(p)
      const lower = [[1.98, 0.32], [2.03, 0.55], [1.98, 0.76], [1.6, 0.84], [0.6, 0.88], [-1.97, 0.88], [-2.02, 0.6], [-1.98, 0.32]]
      g.add(solid(lower, { bottom: 0.3, width: 1.8, straight: true, arches: [[1.12, 0.37, 0.46], [-1.12, 0.37, 0.46]] }, p))
      cabin(g, [[0.5, 0.87], [0.15, 1.38], [-0.85, 1.4], [-0.95, 0.88]], { bottom: 0.86, width: 1.6, straight: true }, p, m.glass)
      // yuk kuzovi
      g.add(box(1.66, 0.03, 0.96, m.trim, 0, 0.9, -1.45))
      ;[-0.86, 0.86].forEach((x) => g.add(box(0.06, 0.2, 1.04, p, x, 0.98, -1.45)))
      g.add(box(1.78, 0.22, 0.06, p, 0, 0.98, -1.97))
      g.add(box(1.6, 0.2, 0.05, m.trim, 0, 0.98, -0.96))
      ;[-0.75, 0.75].forEach((x) => g.add(cyl(0.03, 0.03, 0.62, m.chrome, x, 1.18, -1.05)))
      g.add(cyl(0.03, 0.03, 1.5, m.chrome, 0, 1.49, -1.05, 0, 0, Math.PI / 2))
      ;[-0.62, 0.62].forEach((x) => headlight(g, x, 0.68, 1.99, 0.32, 0.13, m.lens, m.trim))
      g.add(box(0.95, 0.22, 0.05, m.trim, 0, 0.62, 2.03))
      g.add(box(1.82, 0.1, 0.12, m.chrome, 0, 0.36, 2.04))
      g.add(box(1.82, 0.1, 0.12, m.chrome, 0, 0.36, -2.02))
      ;[-0.88, 0.88].forEach((x) => g.add(box(0.06, 0.24, 0.04, m.tail, x, 0.8, -2.0)))
      ;[-1, 1].forEach((s) => g.add(box(0.12, 0.08, 0.16, m.trim, s * 0.87, 1.0, 0.3)))
      g.add(cyl(0.05, 0.05, 0.16, m.chrome, 0.62, 0.36, -2.04, Math.PI / 2))
      return [[-0.62, 0.68, 2.03], [0.62, 0.68, 2.03]]
    },

    formula(g, m) {
      const p = paint(BODY_DEFS.formula.color)
      m.paint.push(p)
      const mono = [[2.3, 0.18], [2.32, 0.26], [1.7, 0.36], [0.8, 0.48], [0.35, 0.6], [-0.2, 0.66], [-0.9, 0.74], [-1.45, 0.78], [-1.85, 0.55], [-1.95, 0.2]]
      g.add(solid(mono, { bottom: 0.14, width: 0.62, bevel: 0.06 }, p))
      ;[-0.48, 0.48].forEach((x) => {
        const pod = solid([[0.45, 0.18], [0.35, 0.44], [-0.2, 0.5], [-1.2, 0.44], [-1.6, 0.2]], { bottom: 0.14, width: 0.42, bevel: 0.05 }, p)
        pod.position.x = x
        g.add(pod)
        g.add(box(0.36, 0.2, 0.03, m.trim, x, 0.33, 0.46))
      })
      const airbox = solid([[-0.25, 0.66], [-0.35, 0.98], [-0.75, 0.96], [-1.3, 0.78]], { bottom: 0.62, width: 0.3, bevel: 0.04 }, p)
      g.add(airbox)
      g.add(box(0.44, 0.06, 0.7, m.trim, 0, 0.66, 0.15))
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 16), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.2 }))
      helmet.position.set(0, 0.8, -0.05)
      g.add(helmet)
      g.add(box(0.2, 0.06, 0.04, m.glass, 0, 0.82, 0.08))
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 8, 22, Math.PI), m.trim)
      halo.rotation.x = Math.PI / 2
      halo.position.set(0, 0.9, 0.02)
      g.add(halo)
      g.add(rod([0, 0.9, 0.28], [0, 0.62, 0.48], 0.028, m.trim))
      // old va orqa qanotlar
      g.add(box(1.95, 0.035, 0.34, p, 0, 0.12, 2.2))
      g.add(box(1.9, 0.03, 0.16, m.trim, 0, 0.18, 2.06, -0.25))
      ;[-0.98, 0.98].forEach((x) => g.add(box(0.03, 0.16, 0.4, m.trim, x, 0.17, 2.2)))
      g.add(box(1.5, 0.05, 0.32, p, 0, 1.0, -1.95))
      g.add(box(1.5, 0.03, 0.16, m.trim, 0, 1.08, -1.82, -0.35))
      ;[-0.76, 0.76].forEach((x) => g.add(box(0.03, 0.42, 0.5, m.trim, x, 0.86, -1.95)))
      g.add(box(0.06, 0.3, 0.08, m.trim, 0, 0.8, -1.88))
      // osma richaglari
      ;[1.12, -1.12].forEach((z) => {
        ;[-1, 1].forEach((s) => {
          g.add(rod([s * 0.3, 0.42, z + 0.12], [s * 0.8, 0.4, z], 0.018, m.trim))
          g.add(rod([s * 0.3, 0.3, z - 0.12], [s * 0.8, 0.3, z], 0.018, m.trim))
        })
      })
      g.add(box(0.12, 0.06, 0.03, m.tail, 0, 0.3, -1.98))
      g.add(cyl(0.05, 0.05, 0.14, m.chrome, 0, 0.62, -1.9, Math.PI / 2))
      return [[-0.17, 0.27, 2.2], [0.17, 0.27, 2.2]]
    },
  }

  return function buildBody(id) {
    const def = BODY_DEFS[id]
    if (def.kind === 'model') return KenneyModels.build(id)
    const group = new THREE.Group()
    const mats = { paint: [], glass: glass(), trim: trim(), chrome: chrome(), lens: lens(), tail: tail(), box: false }
    const headlights = BUILDERS[id](group, mats)
    group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    return { id, def, group, paintMats: mats.paint, boxUV: mats.box, headlights }
  }
})()
