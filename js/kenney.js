// FIDGO RC 3D LAB — haqiqiy mashina modellari (Kenney Car Kit, CC0).
// Har bir model g'ildiraklar orasidagi masofa (baza) bizning shassiga (2.24) teng bo'ladigan qilib
// masshtablanadi, shunda JH2601 plata, batareya va motor kuzov ichida qoladi.
// Modelning o'z g'ildiraklari ajratib olinadi va fizika bilan aylantiriladi.

const MODEL_ORDER = ['k-sedan', 'k-sedan-sports', 'k-hatchback-sports', 'k-suv', 'k-suv-luxury', 'k-truck', 'k-van', 'k-race']

Object.assign(BODY_DEFS, {
  'k-sedan': { file: 'sedan', name: 'Klassik sedan', short: 'Klassik sedan', mass: 470, cx: 0.3, area: 140 },
  'k-sedan-sports': { file: 'sedan-sports', name: 'Sport sedan', short: 'Sport sedan', mass: 450, cx: 0.28, area: 125 },
  'k-hatchback-sports': { file: 'hatchback-sports', name: 'Sport xetchbek', short: 'Xetchbek', mass: 420, cx: 0.31, area: 130 },
  'k-suv': { file: 'suv', name: 'Krossover', short: 'Krossover', mass: 540, cx: 0.38, area: 170 },
  'k-suv-luxury': { file: 'suv-luxury', name: 'Lyuks SUV', short: 'Lyuks SUV', mass: 560, cx: 0.36, area: 175 },
  'k-truck': { file: 'truck', name: 'Yuk pikapi', short: 'Yuk pikapi', mass: 600, cx: 0.46, area: 190 },
  'k-van': { file: 'van', name: 'Furgon', short: 'Furgon', mass: 580, cx: 0.4, area: 200 },
  'k-race': { file: 'race', name: 'Poyga mashinasi', short: 'Poyga', mass: 360, cx: 0.5, area: 85 },
})
MODEL_ORDER.forEach((id) => {
  const d = BODY_DEFS[id]
  d.kind = 'model'
  d.color = null
  d.desc = `Kenney Car Kit 3D modeli (CC0 — erkin litsenziya). Kuzov ichiga FIDGO RC shassisi: JH2601R13V3 plata, 18650 batareya va 130 motor o'rnatilgan.`
})

const KenneyModels = (() => {
  const templates = {}
  const WHEELBASE = 2.24
  const WHEEL_NAMES = ['wheel-front-right', 'wheel-front-left', 'wheel-back-right', 'wheel-back-left']

  function b64ToBuffer(b64) {
    const bin = atob(b64)
    const u8 = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
    return u8.buffer
  }

  // bir guruhdagi barcha mesh'larni ildiz koordinatalariga "pishirib", markazini (0,0,0) ga keltiradi
  function bakeWheel(node, root, scale) {
    root.updateMatrixWorld(true)
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
    const meshes = []
    node.traverse((o) => {
      if (!o.isMesh) return
      const g = o.geometry.clone()
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))
      g.scale(scale, scale, scale)
      meshes.push({ g, m: o.material })
    })
    const box = new THREE.Box3()
    meshes.forEach(({ g }) => { g.computeBoundingBox(); box.union(g.boundingBox) })
    const c = box.getCenter(new THREE.Vector3())
    meshes.forEach(({ g }) => g.translate(-c.x, -c.y, -c.z))
    return { meshes, center: c, radius: (box.max.y - box.min.y) / 2 }
  }

  function prepare(id, scene) {
    scene.updateMatrixWorld(true)
    const nodes = {}
    scene.traverse((o) => { if (WHEEL_NAMES.includes(o.name)) nodes[o.name] = o })
    const centerOf = (n) => new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3())
    const zf = centerOf(nodes['wheel-front-left']).z
    const zr = centerOf(nodes['wheel-back-left']).z
    const s = WHEELBASE / (zf - zr)
    const dz = -(zf + zr) / 2
    const wheels = WHEEL_NAMES.map((n) => bakeWheel(nodes[n], scene, s))
    wheels.forEach((w) => (w.center.z += dz * s)) // markazlarni kuzov koordinatalariga o'tkazamiz
    WHEEL_NAMES.forEach((n) => nodes[n].parent.remove(nodes[n]))

    // kuzovni masshtablab, o'qlar o'rtasini z = 0 ga keltiramiz
    const holder = new THREE.Group()
    scene.scale.setScalar(s)
    scene.position.set(0, 0, dz * s)
    holder.add(scene)
    holder.updateMatrixWorld(true)
    const bb = new THREE.Box3().setFromObject(holder)
    const x = (Math.abs(wheels[0].center.x) + Math.abs(wheels[1].center.x)) / 2
    const r = (wheels[0].radius + wheels[2].radius) / 2
    templates[id] = {
      holder,
      wheels,
      layout: { x, zf: WHEELBASE / 2, zr: -WHEELBASE / 2, r },
      bounds: bb,
    }
  }

  function load() {
    const loader = new THREE.GLTFLoader()
    return Promise.all(
      MODEL_ORDER.map(
        (id) =>
          new Promise((resolve) => {
            loader.parse(b64ToBuffer(KENNEY_GLB[BODY_DEFS[id].file]), '', (gltf) => {
              prepare(id, gltf.scene)
              const t = templates[id]
              const d = BODY_DEFS[id]
              d.wheels = t.layout
              d.wheelScale = t.layout.r / 0.35
              const b = t.bounds
              d.vapor = { x: t.layout.x * 0.45, y: 0.32, z: b.min.z - 0.08, up: 0.7, back: 1.3 }
              resolve()
            }, (e) => { console.error('model', id, e); resolve() })
          }),
      ),
    )
  }

  // yangi nusxa: materiallar alohida (X-ray har bir nusxaga alohida qo'llanadi)
  function build(id) {
    const t = templates[id]
    const group = t.holder.clone(true)
    group.traverse((o) => {
      if (o.isMesh) {
        o.material = o.material.clone()
        // glTF da metallik ko'rsatilmasa 1 bo'ladi — plastmassa/bo'yoq ko'rinishi uchun pasaytiramiz
        if (o.material.metalness > 0.5) o.material.metalness = 0.2
        o.material.roughness = Math.max(0.35, o.material.roughness)
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    const b = t.bounds
    const hy = b.min.y + (b.max.y - b.min.y) * 0.4
    const hx = (b.max.x - b.min.x) * 0.3
    return {
      id,
      def: BODY_DEFS[id],
      group,
      paintMats: [],
      boxUV: false,
      model: true,
      headlights: [[-hx, hy, b.max.z - 0.02], [hx, hy, b.max.z - 0.02]],
      wheelMeshes: () =>
        t.wheels.map((w) => {
          const g = new THREE.Group()
          w.meshes.forEach(({ g: geo, m }) => {
            const mesh = new THREE.Mesh(geo, m)
            mesh.castShadow = true
            g.add(mesh)
          })
          return g
        }),
    }
  }

  return { load, build, templates }
})()
