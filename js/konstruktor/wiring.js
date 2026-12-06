// FIDGO Konstruktor — elektronika: Arduino Nano pinlari, modullar, simlar va qoidalar tekshiruvi (DRC).

const KWiring = (() => {
  const DIGITAL = ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D13']
  const ANALOG = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5']
  const PWM = ['D3', 'D5', 'D6', 'D9', 'D10', 'D11']
  const ALL = [...DIGITAL, ...ANALOG]
  const isPwm = (p) => PWM.includes(p)
  const isAnalog = (p) => ANALOG.includes(p)
  const LOGIC_V = 5.0 // Nano chiqish pinining kuchlanishi
  const LED_VF = 3.1 // oq LED to'g'ri kuchlanishi (20 mA da)

  // pins: { nom: standart pin }, side: sxemada qaysi tomonda
  const DEFS = {
    drv: { name: 'H-ko\'prik drayveri (L9110S)', short: 'Motor drayveri', color: '#f97316', side: 'L', mass: 9, fixed: true, pins: { IN1: 'D5', IN2: 'D6' }, desc: 'Motorni oldinga/orqaga aylantiradi. IN1/IN2 ga PWM signal beriladi.' },
    servo: { name: 'Rul servosi (SG90)', short: 'Rul servosi', color: '#3b82f6', side: 'L', mass: 0, fixed: true, pins: { SIG: 'D9' }, desc: 'Old g\'ildiraklarni buradi: 90° — to\'g\'ri, 45°…135°.' },
    sonar: { name: 'Ultratovush sonar (HC-SR04)', short: 'Sonar', color: '#14b8a6', side: 'L', mass: 9, pins: { TRIG: 'D7', ECHO: 'D8' }, desc: 'Oldidagi to\'siqgacha masofani o\'lchaydi: 2–400 sm.' },
    leds: { name: 'LED faralar + rezistor', short: 'LED faralar', color: '#eab308', side: 'L', mass: 3, pins: { ANOD: 'D12' }, desc: 'Ikkita oq LED. Tok cheklovchi rezistorni tanlang.' },
    irL: { name: 'IR chiziq sensori (chap)', short: 'IR chap', color: '#a855f7', side: 'R', mass: 4, pins: { OUT: 'D2' }, desc: 'Tagidagi sirtni sezadi: qora chiziq — 1, oq maydon — 0.' },
    irR: { name: 'IR chiziq sensori (o\'ng)', short: 'IR o\'ng', color: '#d946ef', side: 'R', mass: 4, pins: { OUT: 'D4' }, desc: 'Tagidagi sirtni sezadi: qora chiziq — 1, oq maydon — 0.' },
    ldr: { name: 'Yorug\'lik sensori (LDR)', short: 'LDR', color: '#f59e0b', side: 'R', mass: 2, pins: { AO: 'A1' }, desc: 'Yorug\'lik darajasi: analogRead 0 (qorong\'i) … 1023 (yorug\').' },
    buzzer: { name: 'Buzzer (ovozli signal)', short: 'Buzzer', color: '#64748b', side: 'R', mass: 3, pins: { SIG: 'D10' }, desc: 'Signal chaladi: tone(pin, 2000 Hz, ms).' },
  }
  const ORDER = ['drv', 'servo', 'sonar', 'leds', 'irL', 'irR', 'ldr', 'buzzer']

  const modules = ORDER.map((id) => ({
    id,
    def: DEFS[id],
    installed: DEFS[id].fixed || id === 'sonar' || id === 'leds',
    pins: { ...DEFS[id].pins },
  }))
  let ledR = 100

  const mod = (id) => modules.find((m) => m.id === id)
  const pinOf = (id, pin) => {
    const m = mod(id)
    return m && m.installed ? m.pins[pin] || null : null
  }
  const ledCurrent = () => Math.max(0, (LOGIC_V - LED_VF) / ledR)

  // ---------- qoidalar tekshiruvi ----------
  function drc() {
    const out = []
    const used = {}
    modules.forEach((m) => {
      if (!m.installed) return
      Object.entries(m.pins).forEach(([pn, p]) => {
        if (!p) return
        ;(used[p] = used[p] || []).push(`${m.def.short}.${pn}`)
      })
    })
    Object.entries(used).forEach(([p, list]) => {
      if (list.length > 1) out.push({ lvl: 'err', text: `${p} pinida to'qnashuv: ${list.join(' va ')} — bitta pinga bitta signal` })
    })
    const d1 = pinOf('drv', 'IN1')
    const d2 = pinOf('drv', 'IN2')
    if (!d1 || !d2) out.push({ lvl: 'err', text: 'Motor drayveri (IN1/IN2) to\'liq ulanmagan — mashina yurmaydi' })
    else {
      ;[d1, d2].forEach((p) => {
        if (!isPwm(p)) out.push({ lvl: 'warn', text: `${p} PWM pin emas (~ belgisi yo'q) — tezlikni boshqarib bo'lmaydi, faqat 0 yoki 100 %` })
      })
    }
    if (!pinOf('servo', 'SIG')) out.push({ lvl: 'err', text: 'Rul servosi ulanmagan — mashina burila olmaydi' })
    const s = mod('sonar')
    if (s.installed && (!s.pins.TRIG || !s.pins.ECHO)) out.push({ lvl: 'warn', text: 'Sonar TRIG/ECHO to\'liq ulanmagan — masofa doim 0 sm o\'qiladi' })
    const l = mod('ldr')
    if (l.installed && l.pins.AO && !isAnalog(l.pins.AO)) out.push({ lvl: 'warn', text: `LDR ${l.pins.AO} raqamli pinda — faqat 0 yoki 1023 o'qiladi. Analog (A0–A5) pinga ulang` })
    if (l.installed && !l.pins.AO) out.push({ lvl: 'warn', text: 'LDR ulanmagan — qiymat tasodifiy "suzib" yuradi' })
    ;['irL', 'irR'].forEach((id) => {
      const m = mod(id)
      if (m.installed && !m.pins.OUT) out.push({ lvl: 'warn', text: `${m.def.short} ulanmagan — chiziq sezilmaydi` })
    })
    const led = mod('leds')
    if (led.installed) {
      const i = ledCurrent() * 1000
      if (!led.pins.ANOD) out.push({ lvl: 'warn', text: 'LED faralar ulanmagan' })
      if (i > 40) out.push({ lvl: 'err', text: `LED toki ${i.toFixed(0)} mA > 40 mA — Arduino pini va LED kuyadi! R ni kattalashtiring` })
      else if (i > 25) out.push({ lvl: 'warn', text: `LED toki ${i.toFixed(0)} mA — nominaldan (20 mA) yuqori, LED tez eskiradi` })
      else if (i < 5) out.push({ lvl: 'warn', text: `LED toki ${i.toFixed(1)} mA — faralar juda xira` })
      else out.push({ lvl: 'ok', text: `LED toki I = (5 V − 3.1 V) / ${ledR} Ω = ${i.toFixed(1)} mA — me'yorda` })
    }
    if (!out.some((o) => o.lvl === 'err')) out.unshift({ lvl: 'ok', text: 'Asosiy zanjir to\'g\'ri: drayver va servo ulangan' })
    return out
  }

  // ---------- SVG sxema ----------
  const NS = 'http://www.w3.org/2000/svg'
  let pending = null // { id, pin } — bosilgan modul pini, keyin Nano pini bosiladi
  let svgRef = null
  let changeCb = null

  function el(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag)
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v))
    if (text != null) e.textContent = text
    if (parent) parent.appendChild(e)
    return e
  }

  const MCU = { x: 420, y: 70, w: 160, h: 500 }
  function mcuPinPos(p) {
    const di = DIGITAL.indexOf(p)
    if (di >= 0) return { x: MCU.x, y: MCU.y + 40 + di * 36 }
    const ai = ANALOG.indexOf(p)
    return { x: MCU.x + MCU.w, y: MCU.y + 40 + ai * 36 }
  }

  function render(svg, onChange) {
    svgRef = svg
    if (onChange) changeCb = onChange
    svg.innerHTML = ''
    svg.setAttribute('viewBox', '0 0 1000 640')
    // Nano plata
    el('rect', { x: MCU.x, y: MCU.y, width: MCU.w, height: MCU.h, rx: 10, fill: '#1e3a8a', stroke: '#60a5fa', 'stroke-width': 2 }, svg)
    el('rect', { x: MCU.x + 50, y: MCU.y + 200, width: 60, height: 60, rx: 4, fill: '#0f172a' }, svg)
    el('text', { x: MCU.x + 80, y: MCU.y + 235, fill: '#94a3b8', 'font-size': 11, 'text-anchor': 'middle', 'font-family': 'Consolas' }, svg, 'ATmega328')
    el('text', { x: MCU.x + 80, y: MCU.y + 22, fill: '#e2e8f0', 'font-size': 15, 'font-weight': 700, 'text-anchor': 'middle' }, svg, 'Arduino Nano')
    el('rect', { x: MCU.x + 60, y: MCU.y - 14, width: 40, height: 18, rx: 3, fill: '#cbd5e1' }, svg)
    el('text', { x: MCU.x + 80, y: MCU.y + MCU.h - 30, fill: '#fca5a5', 'font-size': 12, 'text-anchor': 'middle', 'font-family': 'Consolas' }, svg, '5V ● GND ●')
    el('text', { x: MCU.x + 80, y: MCU.y + MCU.h - 12, fill: '#94a3b8', 'font-size': 10, 'text-anchor': 'middle' }, svg, '~ = PWM pin')

    const usedBy = {}
    modules.forEach((m) => m.installed && Object.values(m.pins).forEach((p) => p && (usedBy[p] = m)))
    ALL.forEach((p) => {
      const pos = mcuPinPos(p)
      const left = DIGITAL.includes(p)
      const g = el('g', { class: 'mcu-pin', style: 'cursor:pointer' }, svg)
      const busy = usedBy[p]
      el('circle', { cx: pos.x, cy: pos.y, r: 8, fill: busy ? busy.def.color : '#0f172a', stroke: pending ? '#facc15' : '#93c5fd', 'stroke-width': 2 }, g)
      el('text', { x: pos.x + (left ? 14 : -14), y: pos.y + 4, fill: '#e2e8f0', 'font-size': 12, 'font-family': 'Consolas', 'text-anchor': left ? 'start' : 'end' }, g, (isPwm(p) ? '~' : '') + p)
      g.addEventListener('click', () => {
        if (!pending) return
        const m = mod(pending.id)
        m.pins[pending.pin] = p
        pending = null
        render(svgRef)
        changeCb && changeCb()
      })
    })

    // modullar
    const cols = { L: { x: 40, y: 40 }, R: { x: 760, y: 40 } }
    modules.forEach((m) => {
      if (!m.installed) return
      const col = cols[m.def.side]
      const pins = Object.keys(m.pins)
      const h = 46 + pins.length * 26
      const x = col.x
      const y = col.y
      col.y += h + 18
      const w = 200
      el('rect', { x, y, width: w, height: h, rx: 8, fill: '#0f172a', stroke: m.def.color, 'stroke-width': 2 }, svg)
      el('text', { x: x + 12, y: y + 22, fill: m.def.color, 'font-size': 13, 'font-weight': 700 }, svg, m.def.short)
      pins.forEach((pn, i) => {
        const py = y + 46 + i * 26
        const px = m.def.side === 'L' ? x + w : x
        const g = el('g', { style: 'cursor:pointer' }, svg)
        const isPend = pending && pending.id === m.id && pending.pin === pn
        el('circle', { cx: px, cy: py, r: 7, fill: isPend ? '#facc15' : m.pins[pn] ? m.def.color : '#1e293b', stroke: m.def.color, 'stroke-width': 2 }, g)
        el('text', { x: m.def.side === 'L' ? px - 12 : px + 12, y: py + 4, fill: '#cbd5e1', 'font-size': 12, 'font-family': 'Consolas', 'text-anchor': m.def.side === 'L' ? 'end' : 'start' }, g, `${pn} → ${m.pins[pn] || '—'}`)
        g.addEventListener('click', () => {
          pending = isPend ? null : { id: m.id, pin: pn }
          render(svgRef)
        })
        // sim
        const p = m.pins[pn]
        if (p) {
          const t = mcuPinPos(p)
          const sameSide = (m.def.side === 'L') === DIGITAL.includes(p)
          let d
          if (sameSide) {
            const mx = (px + t.x) / 2
            d = `M${px},${py} C${mx},${py} ${mx},${t.y} ${t.x},${t.y}`
          } else {
            // plata tagidan aylanib o'tadi
            const below = MCU.y + MCU.h + 30 + i * 8
            const ox = m.def.side === 'L' ? px + 40 : px - 40
            const tx = DIGITAL.includes(p) ? t.x - 40 : t.x + 40
            d = `M${px},${py} C${ox},${py} ${ox},${below} ${(ox + tx) / 2},${below} S${tx},${t.y} ${t.x},${t.y}`
          }
          el('path', { d, fill: 'none', stroke: m.def.color, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.9 }, svg)
        }
      })
    })
    el('text', { x: 500, y: 630, fill: pending ? '#facc15' : '#64748b', 'font-size': 13, 'text-anchor': 'middle' }, svg,
      pending ? `${mod(pending.id).def.short}.${pending.pin} tanlandi — endi Arduino pinini bosing` : 'Simni ulash: modul pinini bosing, keyin Arduino pinini bosing')
  }

  return {
    DIGITAL, ANALOG, PWM, ALL, isPwm, isAnalog, modules, mod, pinOf, drc, render,
    get ledR() { return ledR },
    set ledR(v) { ledR = v },
    ledCurrent,
    serialize: () => ({ ledR, mods: modules.map((m) => ({ id: m.id, installed: m.installed, pins: m.pins })) }),
    load(data) {
      if (!data || !data.mods) return
      ledR = data.ledR || ledR
      data.mods.forEach((d) => {
        const m = mod(d.id)
        if (!m) return
        m.installed = m.def.fixed ? true : !!d.installed
        Object.keys(m.pins).forEach((k) => (m.pins[k] = d.pins && k in d.pins ? d.pins[k] : m.pins[k]))
      })
    },
  }
})()
