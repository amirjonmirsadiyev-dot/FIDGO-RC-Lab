// FIDGO RC — elektr zanjirini haqiqiy hisoblash.
//
// 1) Umumiy DC yechuvchi: Modified Nodal Analysis (MNA, Kirxgofning tok qonuni har bir tugun uchun)
//    + nochiziqli elementlar (LED diod, Shokli tenglamasi) uchun Nyuton-Rafson iteratsiyasi.
// 2) Mashinaning quvvat tizimi modeli:
//    Li-Ion 18650 (EYuK SOC ga bog'liq + ichki qarshilik) -> BMS -> yuklamalar:
//      - MCU + 2.4 GHz radio (o'zgarmas tok)
//      - LED fara: R_led + oq LED (Shokli diodi)
//      - bug' generatori: 113.1 kHz drayver + LC kontur (rezonans egri chizig'i)
//      - H-ko'prik + 130 DC motor: U_m = D·U - k_e·v, I = U_m / (R_m + 2·R_ds)
//    TP4056 zaryadlovchi (CC/CV), H-ko'prik issiqlik modeli (P = I²·R, issiqlik RC zanjiri).

const Circuit = (() => {
  // ---------- chiziqli tenglamalar tizimi: Gauss usuli (asosiy elementni tanlash bilan) ----------
  function gauss(A, b) {
    const n = b.length
    for (let c = 0; c < n; c++) {
      let p = c
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
      ;[A[c], A[p]] = [A[p], A[c]]
      ;[b[c], b[p]] = [b[p], b[c]]
      const d = A[c][c] || 1e-15
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / d
        if (!f) continue
        for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]
        b[r] -= f * b[c]
      }
    }
    const x = new Array(n).fill(0)
    for (let r = n - 1; r >= 0; r--) {
      let s = b[r]
      for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]
      x[r] = s / (A[r][r] || 1e-15)
    }
    return x
  }

  // elementlar: { t:'R', a, b, r } | { t:'G', a, b, g } | { t:'I', a, b, i } (tok a dan b ga)
  //             | { t:'D', a, b, Is, nVt } (diod, anod a, katod b). 0 — yer (GND).
  function solveDC(nNodes, elements, guess) {
    let v = guess && guess.length === nNodes + 1 ? guess.slice() : new Array(nNodes + 1).fill(0)
    let iters = 0
    for (; iters < 80; iters++) {
      const A = Array.from({ length: nNodes }, () => new Array(nNodes).fill(0))
      const z = new Array(nNodes).fill(0)
      const G = (a, b, g) => {
        if (a) A[a - 1][a - 1] += g
        if (b) A[b - 1][b - 1] += g
        if (a && b) { A[a - 1][b - 1] -= g; A[b - 1][a - 1] -= g }
      }
      const I = (a, b, i) => {
        if (a) z[a - 1] -= i
        if (b) z[b - 1] += i
      }
      for (const e of elements) {
        if (e.t === 'R') G(e.a, e.b, 1 / e.r)
        else if (e.t === 'G') G(e.a, e.b, e.g)
        else if (e.t === 'I') I(e.a, e.b, e.i)
        else if (e.t === 'D') {
          // Shokli: I = Is·(exp(Vd/(n·Vt)) - 1), Nyuton uchun chiziqlashtiriladi
          const vd = Math.min(v[e.a] - v[e.b], 6)
          const ex = Math.exp(vd / e.nVt)
          const id = e.Is * (ex - 1)
          const gd = (e.Is * ex) / e.nVt + 1e-12
          G(e.a, e.b, gd)
          I(e.a, e.b, id - gd * vd)
        }
      }
      const x = gauss(A, z)
      let maxDv = 0
      for (let k = 1; k <= nNodes; k++) {
        let dv = x[k - 1] - v[k]
        if (Math.abs(dv) > 0.3) dv = Math.sign(dv) * 0.3 // diod uchun qadamni cheklash
        v[k] += dv
        maxDv = Math.max(maxDv, Math.abs(dv))
      }
      if (maxDv < 1e-7) break
    }
    return { v, iters: iters + 1 }
  }

  // ---------- komponent parametrlari ----------
  const P = {
    capacityAh: 1.2,
    rInt: 0.12, // batareyaning ichki qarshiligi, Ω
    bmsCut: 3.0, // BMS uzish kuchlanishi
    iMcu: 0.085, // MCU + radio, A
    iSonar: 0.015,
    ledIs: 2.67e-17, // oq LED: 20 mA da ~3.10 V
    ledNVt: 0.0905,
    ledBurnA: 0.045, // shundan katta tokda LED kuyadi
    vaporR: 16.7, // rezonansda bug' drayveri qarshiligi (≈240 mA)
    vaporQ: 8, // LC konturning sifat koeffitsienti
    driveKHz: 113.1, // drayver chastotasi
    C_nF: 9,
    Rm: 2.6, // motor yakori qarshiligi, Ω (I_stall ≈ 1.45 A)
    Rds: 0.12, // har bir MOSFET kanali, Ω
    ke: 0.138, // teskari EYuK: V / (sahna birligi/s)
    kf: 615, // tortish kuchi: sahna kuchi / A
    rth: 90, // H-ko'prik issiqlik qarshiligi, °C/W
    tauTh: 8, // issiqlik vaqt doimiysi, s
    tAmb: 25.8,
    timeScale: 20, // batareya zaryadi 20 marta tezlashtirilgan (ko'rish uchun)
  }

  // Li-Ion EYuK (ochiq zanjir kuchlanishi) zaryad darajasiga bog'liq
  const OCV = [[0, 3.0], [0.05, 3.45], [0.1, 3.6], [0.3, 3.72], [0.6, 3.85], [0.8, 3.98], [0.95, 4.12], [1, 4.2]]
  function ocv(soc) {
    soc = Math.max(0, Math.min(1, soc))
    for (let i = 0; i < OCV.length - 1; i++) {
      const [s0, v0] = OCV[i]
      const [s1, v1] = OCV[i + 1]
      if (soc <= s1) return v0 + ((v1 - v0) * (soc - s0)) / (s1 - s0)
    }
    return 4.2
  }

  function resonance(L_uH) {
    const f0 = 1 / (2 * Math.PI * Math.sqrt(L_uH * 1e-6 * P.C_nF * 1e-9)) / 1000
    const x = P.driveKHz / f0 - f0 / P.driveKHz
    return { f0, k: 1 / Math.sqrt(1 + P.vaporQ * P.vaporQ * x * x) }
  }

  const state = {
    soc: 0.93,
    bmsTripped: false,
    ledBurnt: false,
    tempC: 26.4,
    v: null,
    last: null,
  }

  // in: { duty (-1..1), speed (sahna birligi/s, oldinga +), stall, lights, ledFault, Rled, vapor, dryTank,
  //       L_uH, usb, lowBat, sonar, dt }
  function step(inp) {
    const dt = Math.min(inp.dt, 0.05)
    if (inp.lowBat) state.soc = Math.min(state.soc, 0.004)
    else if (state.soc < 0.02) state.soc = 0.6 // nosozlik o'chirilsa, yangi batareya
    const E = ocv(state.soc)
    const res = resonance(inp.L_uH)

    // BMS: yuklama ostida kuchlanish 3.0 V dan tushsa, zanjirni uzadi; EYuK tiklansa ulaydi
    if (state.bmsTripped && E > 3.3 && !inp.lowBat) state.bmsTripped = false
    if (state.ledBurnt && inp.Rled >= 33) state.ledBurnt = false

    const on = !state.bmsTripped
    const d = inp.usb || !on ? 0 : Math.max(-1, Math.min(1, inp.duty))
    const ad = Math.abs(d)
    const Rt = P.Rm + 2 * P.Rds
    const vBack = inp.stall ? 0 : P.ke * inp.speed
    const ledOn = on && inp.lights && !inp.ledFault && !state.ledBurnt
    const vaporOn = on && inp.vapor && !inp.dryTank && res.k > 0.55
    const gVap = vaporOn ? res.k / P.vaporR : 0

    // tugunlar: 1 — batareya klemmasi (BMS dan keyin), 2 — LED anodi
    const el = [
      { t: 'I', a: 0, b: 1, i: E / P.rInt }, // Norton ekvivalenti: E va r_ichki
      { t: 'G', a: 1, b: 0, g: 1 / P.rInt },
      { t: 'I', a: 1, b: 0, i: on ? P.iMcu + (inp.sonar ? P.iSonar : 0) : 0 },
      { t: 'G', a: 1, b: 0, g: gVap },
      // H-ko'prik o'rtacha modeli: I_kirish = D²/Rt · U - D·E_b/Rt
      { t: 'G', a: 1, b: 0, g: (ad * ad) / Rt },
      { t: 'I', a: 1, b: 0, i: -(d * vBack) / Rt },
    ]
    if (ledOn) {
      el.push({ t: 'R', a: 1, b: 2, r: inp.Rled })
      el.push({ t: 'D', a: 2, b: 0, Is: P.ledIs, nVt: P.ledNVt })
    } else {
      el.push({ t: 'G', a: 2, b: 0, g: 1e-9 })
    }
    const sol = solveDC(2, el, state.v)
    state.v = sol.v
    const V1 = sol.v[1]
    const V2 = sol.v[2]
    const iLed = ledOn ? Math.max(0, (V1 - V2) / inp.Rled) : 0
    const iMotor = ad > 0 ? (d * V1 - vBack) / Rt : 0 // motor chulg'amidagi tok (ishorali)
    const iVap = gVap * V1
    let iBat = (E - V1) / P.rInt

    if (ledOn && iLed > P.ledBurnA) state.ledBurnt = true
    if (on && V1 < P.bmsCut && (ad > 0 || inp.lowBat)) state.bmsTripped = true

    // TP4056: CC 1 A gacha, 4.2 V da CV va tok kamayadi
    let iChg = 0
    let uTerm = on ? V1 : E
    if (inp.usb) {
      iChg = E < 4.17 ? 1.0 : Math.max(0, (4.2 - E) / 0.03)
      uTerm = Math.min(4.2, E + iChg * P.rInt)
    }
    const net = iChg - (on ? iBat : 0)
    state.soc = Math.max(0, Math.min(1, state.soc + (net * dt * P.timeScale) / (P.capacityAh * 3600)))

    // H-ko'prik harorati: P = I²·2·R_ds + almashtirish yo'qotishi
    const pLoss = iMotor * iMotor * 2 * P.Rds + ad * 0.02
    const tTarget = P.tAmb + pLoss * P.rth + (inp.stall && ad > 0 ? 8 : 0)
    state.tempC += (tTarget - state.tempC) * Math.min(1, dt / P.tauTh)

    state.last = {
      E, V1: uTerm, V2, iBat: on ? iBat : 0, iLed, iMotor, iVap, iChg, soc: state.soc,
      force: P.kf * iMotor * (inp.stall ? 0 : 1),
      tempC: state.tempC, iters: sol.iters, bms: state.bmsTripped, ledBurnt: state.ledBurnt,
      f0: res.f0, resK: res.k, vaporOn, ledOn, chgDone: inp.usb && iChg < 0.1,
    }
    return state.last
  }

  // turg'un holatdagi maksimal tezlik: k_d·c·v² + (k_f·k_e/Rt)·v - k_f·D·U/Rt + F_g'ildirak = 0
  function vmax(c, duty, U, kd, fRoll) {
    const Rt = P.Rm + 2 * P.Rds
    const a = kd * c
    const b = (P.kf * P.ke) / Rt
    const cc = fRoll - (P.kf * duty * U) / Rt
    if (cc >= 0) return 0
    return (-b + Math.sqrt(b * b - 4 * a * cc)) / (2 * a)
  }

  function reset() {
    state.soc = 0.93
    state.bmsTripped = false
    state.ledBurnt = false
  }

  return { solveDC, step, vmax, ocv, resonance, reset, P, state }
})()
