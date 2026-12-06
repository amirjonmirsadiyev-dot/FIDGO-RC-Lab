// FIDGO RC — sinov yo'li fizikasi (cannon.js, MIT litsenziya).
// RaycastVehicle: har bir g'ildirak — nur (raycast) bilan yerni sezadigan prujina + amortizator,
// shinalar ishqalanishi (sirpanish), og'irlik markazi, ag'darilish. Binolar va bordyurlar — qattiq jismlar.
// Masshtab: 1 sahna birligi ≈ 0.32 m, shuning uchun g = 9.81 / 0.32 ≈ 30 birlik/s².

const Phys = (() => {
  const G = 30
  const COM_Y = 0.45 // og'irlik markazining mashina tagidan balandligi
  const world = new CANNON.World()
  world.gravity.set(0, -G, 0)
  world.broadphase = new CANNON.SAPBroadphase(world)
  world.defaultContactMaterial.friction = 0.35
  world.defaultContactMaterial.restitution = 0.05

  const ground = new CANNON.Body({ mass: 0 })
  ground.addShape(new CANNON.Plane())
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2)
  world.addBody(ground)

  function staticBox(hx, hy, hz, x, y, z, rotX = 0, tag = '') {
    const b = new CANNON.Body({ mass: 0 })
    b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)))
    b.position.set(x, y, z)
    if (rotX) b.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), rotX)
    b.tag = tag
    world.addBody(b)
    return b
  }

  // tezlik to'siqlari (silindr o'qi cannon.js da Z bo'ylab — X ga buramiz)
  function bump(z) {
    const b = new CANNON.Body({ mass: 0 })
    const q = new CANNON.Quaternion()
    q.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), Math.PI / 2)
    b.addShape(new CANNON.Cylinder(0.14, 0.14, 8.8, 12), new CANNON.Vec3(), q)
    b.position.set(0, 0.02, z)
    world.addBody(b)
  }

  // tepalik: ko'tarilish va tushish qiyaliklari (cho'qqisi ~0.6 birlik = 19 sm)
  const RAMP = { z: 25, len: 6.1, angle: 0.1, width: 3.6, thick: 0.3 }
  RAMP.y = (RAMP.len / 2) * Math.sin(RAMP.angle) - (RAMP.thick / 2) * Math.cos(RAMP.angle)
  RAMP.z2 = RAMP.z + RAMP.len * Math.cos(RAMP.angle)
  function addRamp() {
    staticBox(RAMP.width / 2, RAMP.thick / 2, RAMP.len / 2, 0, RAMP.y, RAMP.z, -RAMP.angle, 'ramp')
    staticBox(RAMP.width / 2, RAMP.thick / 2, RAMP.len / 2, 0, RAMP.y, RAMP.z2, RAMP.angle, 'ramp')
  }

  let chassis = null
  let vehicle = null
  let layout = null
  let crashCb = null

  function createVehicle(def, lay, at) {
    if (vehicle) {
      vehicle.removeFromWorld(world)
      world.remove(chassis)
    }
    layout = lay
    const mass = (def.mass / 460) * 150
    chassis = new CANNON.Body({ mass })
    // kuzov qutisi: og'irlik markazidan biroz yuqorida
    chassis.addShape(new CANNON.Box(new CANNON.Vec3(Math.max(0.6, lay.x - 0.18), 0.28, lay.halfLen || 1.9)), new CANNON.Vec3(0, 0.12, 0))
    chassis.angularDamping = 0.25
    chassis.linearDamping = 0.01
    chassis.position.set(at ? at.x : 0, (at ? at.y : 0) + COM_Y + 0.08, at ? at.z : 0)
    if (at && at.yaw) chassis.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), at.yaw)
    chassis.addEventListener('collide', (e) => {
      if (e.body.tag !== 'building' || !crashCb) return
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal())
      if (v > 4) crashCb(v)
    })

    vehicle = new CANNON.RaycastVehicle({ chassisBody: chassis, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 })
    const conY = lay.r + 0.18 - COM_Y
    const base = {
      radius: lay.r,
      frictionSlip: lay.grip || 3.2,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: 55,
      suspensionRestLength: 0.32,
      dampingRelaxation: 2.6,
      dampingCompression: 4.2,
      maxSuspensionForce: 1e6,
      rollInfluence: 0.12,
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      maxSuspensionTravel: 0.25,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    }
    // tartib: 0 old-o'ng (-x), 1 old-chap (+x), 2 orqa-o'ng, 3 orqa-chap
    ;[[-lay.x, lay.zf], [lay.x, lay.zf], [-lay.x, lay.zr], [lay.x, lay.zr]].forEach(([x, z]) => {
      vehicle.addWheel({ ...base, chassisConnectionPointLocal: new CANNON.Vec3(x, conY, z) })
    })
    vehicle.addToWorld(world)
  }

  // har qadamda: motor kuchi (orqa g'ildiraklar), rul, havo qarshiligi, g'ildirash qarshiligi
  function drive({ force, steer, brake, dragK }) {
    if (!vehicle) return
    vehicle.applyEngineForce(-force / 2, 2)
    vehicle.applyEngineForce(-force / 2, 3)
    vehicle.setSteeringValue(steer, 0)
    vehicle.setSteeringValue(steer, 1)
    for (let i = 0; i < 4; i++) vehicle.setBrake(brake, i)
    const v = chassis.velocity
    const sp = Math.hypot(v.x, v.z)
    if (sp > 0.01) {
      const f = dragK * sp * sp + 30 // F = k·Cx·A·v² + g'ildirash qarshiligi
      chassis.applyForce(new CANNON.Vec3((-v.x / sp) * f, 0, (-v.z / sp) * f), chassis.position)
    }
  }

  function step(dt) {
    world.step(1 / 120, dt, 6)
  }

  // mashinaning oldinga tezligi (sahna birligi/s)
  function forwardSpeed() {
    if (!chassis) return 0
    const fwd = chassis.quaternion.vmult(new CANNON.Vec3(0, 0, 1))
    return chassis.velocity.dot(fwd)
  }

  // mashina koordinatalari: tag nuqtasi og'irlik markazidan COM_Y pastda
  function carTransform(pos, quat) {
    quat.set(chassis.quaternion.x, chassis.quaternion.y, chassis.quaternion.z, chassis.quaternion.w)
    const down = chassis.quaternion.vmult(new CANNON.Vec3(0, -COM_Y, 0))
    pos.set(chassis.position.x + down.x, chassis.position.y + down.y, chassis.position.z + down.z)
  }

  function wheelWorld(i, pos) {
    vehicle.updateWheelTransform(i)
    const t = vehicle.wheelInfos[i].worldTransform
    pos.set(t.position.x, t.position.y, t.position.z)
    return vehicle.wheelInfos[i]
  }

  function reset(at) {
    chassis.velocity.setZero()
    chassis.angularVelocity.setZero()
    chassis.position.set(at.x, at.y + COM_Y + 0.4, at.z)
    chassis.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), at.yaw || 0)
  }

  function isFlipped() {
    if (!chassis) return false
    const up = chassis.quaternion.vmult(new CANNON.Vec3(0, 1, 0))
    return up.y < 0.35
  }

  return {
    world, staticBox, bump, RAMP, addRamp, createVehicle, drive, step, forwardSpeed, carTransform, wheelWorld, reset, isFlipped,
    onCrash: (cb) => (crashCb = cb),
    get chassis() { return chassis },
    get vehicle() { return vehicle },
    get layout() { return layout },
  }
})()
