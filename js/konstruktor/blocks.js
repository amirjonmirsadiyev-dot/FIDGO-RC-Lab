// FIDGO Konstruktor — blokli dasturlash: muharrir, Arduino C++ generatori va interpretator.

const KBlocks = (() => {
  const CAT = {
    move: { name: 'Harakat', color: '#3b82f6' },
    ctrl: { name: 'Boshqaruv', color: '#f59e0b' },
    sense: { name: 'Sensorlar', color: '#14b8a6' },
    out: { name: 'Chiqish', color: '#a855f7' },
  }
  const num = (k, def, min, max, suffix) => ({ k, type: 'num', def, min, max, suffix })
  const sel = (k, def, opts) => ({ k, type: 'sel', def, opts })
  const DEFS = {
    fwd: { cat: 'move', label: 'Oldinga yur', fields: [num('speed', 70, 0, 100, '%')] },
    back: { cat: 'move', label: 'Orqaga yur', fields: [num('speed', 50, 0, 100, '%')] },
    stop: { cat: 'move', label: 'To\'xta', fields: [] },
    steer: { cat: 'move', label: 'Rulni bur', fields: [num('angle', 0, -45, 45, '° (− chap, + o\'ng)')] },
    wait: { cat: 'ctrl', label: 'Kut', fields: [num('ms', 500, 0, 20000, 'ms')] },
    repeat: { cat: 'ctrl', label: 'Takrorla', fields: [num('n', 3, 1, 100, 'marta')], bodies: ['do'] },
    ifDist: { cat: 'sense', label: 'Agar sonar masofasi', fields: [sel('op', '<', [['<', '<'], ['>', '>']]), num('cm', 40, 2, 400, 'sm')], bodies: ['then', 'else'] },
    ifLine: { cat: 'sense', label: 'Agar IR', fields: [sel('side', 'L', [['L', 'chap'], ['R', 'o\'ng']]), sel('state', '1', [['1', 'qora chiziqda'], ['0', 'oq maydonda']])], bodies: ['then', 'else'] },
    ifLight: { cat: 'sense', label: 'Agar yorug\'lik', fields: [sel('op', '<', [['<', '<'], ['>', '>']]), num('val', 300, 0, 1023, '(0…1023)')], bodies: ['then', 'else'] },
    led: { cat: 'out', label: 'Faralarni', fields: [sel('on', '1', [['1', 'yoq'], ['0', 'o\'chir']])] },
    beep: { cat: 'out', label: 'Signal chal', fields: [num('ms', 200, 10, 3000, 'ms')] },
  }

  let uid = 1
  function make(t, f = {}) {
    const d = DEFS[t]
    const b = { id: uid++, t, f: {} }
    d.fields.forEach((fd) => (b.f[fd.k] = fd.k in f ? f[fd.k] : fd.def))
    ;(d.bodies || []).forEach((k) => (b[k] = []))
    return b
  }

  // ---------- tayyor shablonlar ----------
  const TEMPLATES = {
    obstacle: {
      name: 'To\'siqdan qochish',
      build: () => {
        // juda yaqin — burilib orqaga; yaqin — sekin burilib aylanib o'tish; yo'l ochiq — to'g'riga
        const a = make('ifDist', { op: '<', cm: 80 })
        a.then.push(make('steer', { angle: -45 }), make('back', { speed: 60 }), make('wait', { ms: 700 }))
        const b = make('ifDist', { op: '<', cm: 170 })
        b.then.push(make('steer', { angle: 45 }), make('fwd', { speed: 40 }))
        b.else.push(make('steer', { angle: 0 }), make('fwd', { speed: 55 }))
        a.else.push(b)
        return [a]
      },
    },
    line: {
      name: 'Chiziq bo\'ylab yurish',
      build: () => {
        const l = make('ifLine', { side: 'L', state: '1' })
        l.then.push(make('steer', { angle: -35 }), make('fwd', { speed: 45 }))
        const r = make('ifLine', { side: 'R', state: '1' })
        r.then.push(make('steer', { angle: 35 }), make('fwd', { speed: 45 }))
        r.else.push(make('steer', { angle: 0 }), make('fwd', { speed: 55 }))
        l.else.push(r)
        return [l]
      },
    },
    lights: {
      name: 'Avtomatik faralar',
      build: () => {
        const l = make('ifLight', { op: '<', val: 300 })
        l.then.push(make('led', { on: '1' }))
        l.else.push(make('led', { on: '0' }))
        return [make('fwd', { speed: 45 }), l]
      },
    },
    square: {
      name: 'Kvadrat bo\'ylab',
      build: () => {
        const r = make('repeat', { n: 4 })
        r.do.push(make('steer', { angle: 0 }), make('fwd', { speed: 60 }), make('wait', { ms: 1500 }), make('steer', { angle: 45 }), make('wait', { ms: 900 }))
        return [r, make('stop'), make('wait', { ms: 2000 })]
      },
    },
  }

  const program = { loop: TEMPLATES.obstacle.build() }
  let target = { list: program.loop }
  let changeCb = null
  let activeId = null

  // ---------- muharrir ----------
  function renderPalette(el) {
    el.innerHTML = Object.entries(CAT).map(([ck, c]) => `
      <div class="text-[10px] font-bold uppercase tracking-wider mt-2 mb-1" style="color:${c.color}">${c.name}</div>
      <div class="grid grid-cols-2 gap-1">${Object.entries(DEFS).filter(([, d]) => d.cat === ck).map(([t, d]) =>
        `<button class="kb-pal" style="border-color:${c.color}" data-t="${t}">${d.label}${d.bodies ? ' …' : ''}</button>`).join('')}</div>`).join('')
    el.querySelectorAll('.kb-pal').forEach((b) => b.addEventListener('click', () => {
      target.list.push(make(b.dataset.t))
      changed()
    }))
  }

  function fieldHtml(b, fd) {
    if (fd.type === 'num') return `<input class="kb-in" type="number" data-b="${b.id}" data-k="${fd.k}" value="${b.f[fd.k]}" min="${fd.min}" max="${fd.max}"><span class="kb-suf">${fd.suffix || ''}</span>`
    return `<select class="kb-in" data-b="${b.id}" data-k="${fd.k}">${fd.opts.map(([v, l]) => `<option value="${v}"${String(b.f[fd.k]) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`
  }
  const BODY_LABEL = { then: 'bo\'lsa:', else: 'aks holda:', do: 'ichida:' }

  function listHtml(list, owner, key) {
    const isTarget = target.list === list
    return `<div class="kb-list${isTarget ? ' kb-target' : ''}" data-owner="${owner}" data-key="${key}">
      ${list.map((b) => blockHtml(b)).join('')}
      <button class="kb-slot" data-owner="${owner}" data-key="${key}">${isTarget ? '▶ yangi bloklar shu yerga qo\'shiladi' : '+ shu yerga qo\'shish'}</button></div>`
  }
  function blockHtml(b) {
    const d = DEFS[b.t]
    const c = CAT[d.cat].color
    return `<div class="kb-block${b.id === activeId ? ' kb-active' : ''}" style="border-left-color:${c}" data-id="${b.id}">
      <div class="kb-row"><span class="kb-lab" style="color:${c}">${d.label}</span>${d.fields.map((fd) => fieldHtml(b, fd)).join('')}
        <span class="kb-tools"><button data-act="up" data-b="${b.id}">↑</button><button data-act="down" data-b="${b.id}">↓</button><button data-act="del" data-b="${b.id}">✕</button></span></div>
      ${(d.bodies || []).map((k) => `<div class="kb-sub"><div class="kb-sublab">${BODY_LABEL[k]}</div>${listHtml(b[k], b.id, k)}</div>`).join('')}
    </div>`
  }

  function findList(list, id) {
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.id === id) return { list, i, b }
      for (const k of DEFS[b.t].bodies || []) {
        const r = findList(b[k], id)
        if (r) return r
      }
    }
    return null
  }

  let editorEl = null
  function renderEditor(el) {
    if (el) editorEl = el
    if (!editorEl) return
    editorEl.innerHTML = `<div class="kb-block kb-root"><div class="kb-row"><span class="kb-lab" style="color:#f8fafc">void loop() — doimiy takrorlanadi</span></div>${listHtml(program.loop, 'root', 'loop')}</div>`
    editorEl.querySelectorAll('.kb-slot').forEach((s) => s.addEventListener('click', () => {
      const owner = s.dataset.owner
      target = { list: owner === 'root' ? program.loop : findList(program.loop, +owner).b[s.dataset.key] }
      renderEditor()
    }))
    editorEl.querySelectorAll('.kb-in').forEach((inp) => inp.addEventListener('change', () => {
      const r = findList(program.loop, +inp.dataset.b)
      const fd = DEFS[r.b.t].fields.find((f) => f.k === inp.dataset.k)
      let v = inp.value
      if (fd.type === 'num') v = Math.max(fd.min, Math.min(fd.max, Math.round(+v || 0)))
      r.b.f[fd.k] = v
      changed(true)
    }))
    editorEl.querySelectorAll('.kb-tools button').forEach((btn) => btn.addEventListener('click', () => {
      const r = findList(program.loop, +btn.dataset.b)
      if (!r) return
      if (btn.dataset.act === 'del') {
        r.list.splice(r.i, 1)
        if (!listAlive(target.list)) target = { list: program.loop }
      } else {
        const j = btn.dataset.act === 'up' ? r.i - 1 : r.i + 1
        if (j < 0 || j >= r.list.length) return
        ;[r.list[r.i], r.list[j]] = [r.list[j], r.list[r.i]]
      }
      changed()
    }))
  }
  function listAlive(list, root = program.loop) {
    if (list === root) return true
    return root.some((b) => (DEFS[b.t].bodies || []).some((k) => listAlive(list, b[k])))
  }

  function changed(noRerender) {
    if (!noRerender) renderEditor()
    changeCb && changeCb()
  }

  function loadTemplate(key) {
    program.loop = TEMPLATES[key].build()
    target = { list: program.loop }
    changed()
  }
  function clearAll() {
    program.loop = []
    target = { list: program.loop }
    changed()
  }

  // ---------- Arduino C++ generatori ----------
  function genCpp(W) {
    const P = (id, pin) => W.pinOf(id, pin)
    const def = (name, p, note) => `#define ${name.padEnd(10)} ${p ? (p.startsWith('A') ? p : p.slice(1)) : '-1'}${p ? '' : '   // ULANMAGAN!'}${note ? '   // ' + note : ''}`
    const usesDist = usesType(program.loop, 'ifDist')
    const usesLine = usesType(program.loop, 'ifLine')
    const usesLight = usesType(program.loop, 'ifLight')
    const usesLed = usesType(program.loop, 'led')
    const usesBeep = usesType(program.loop, 'beep')
    const L = []
    L.push('// FIDGO Konstruktor — bloklardan avtomatik yaratilgan Arduino kodi')
    L.push('// Plata: Arduino Nano (ATmega328), drayver: L9110S, servo: SG90')
    L.push('#include <Servo.h>', '')
    L.push(def('IN1', P('drv', 'IN1'), 'motor drayveri, PWM'))
    L.push(def('IN2', P('drv', 'IN2'), 'motor drayveri, PWM'))
    L.push(def('SERVO_PIN', P('servo', 'SIG')))
    if (usesDist) { L.push(def('TRIG', P('sonar', 'TRIG'))); L.push(def('ECHO', P('sonar', 'ECHO'))) }
    if (usesLine) { L.push(def('IR_CHAP', P('irL', 'OUT'))); L.push(def('IR_ONG', P('irR', 'OUT'))) }
    if (usesLight) L.push(def('LDR_PIN', P('ldr', 'AO')))
    if (usesLed) L.push(def('LED_PIN', P('leds', 'ANOD'), `rezistor ${W.ledR} Ohm`))
    if (usesBeep) L.push(def('BUZZER', P('buzzer', 'SIG')))
    L.push('', 'Servo rul;', '')
    L.push('void setup() {')
    L.push('  pinMode(IN1, OUTPUT);', '  pinMode(IN2, OUTPUT);')
    if (usesDist) L.push('  pinMode(TRIG, OUTPUT);', '  pinMode(ECHO, INPUT);')
    if (usesLine) L.push('  pinMode(IR_CHAP, INPUT);', '  pinMode(IR_ONG, INPUT);')
    if (usesLed) L.push('  pinMode(LED_PIN, OUTPUT);')
    if (usesBeep) L.push('  pinMode(BUZZER, OUTPUT);')
    L.push('  rul.attach(SERVO_PIN);', '  rul.write(90);   // to\'g\'ri', '}', '')
    L.push('void oldinga(int tezlik) {   // tezlik 0..100 %', '  analogWrite(IN1, map(tezlik, 0, 100, 0, 255));', '  analogWrite(IN2, 0);', '}')
    L.push('void orqaga(int tezlik) {', '  analogWrite(IN1, 0);', '  analogWrite(IN2, map(tezlik, 0, 100, 0, 255));', '}')
    L.push('void toxta() {', '  analogWrite(IN1, 0);', '  analogWrite(IN2, 0);', '}')
    L.push('void rulniBur(int burchak) {   // manfiy — chapga, musbat — o\'ngga', '  rul.write(90 + burchak);', '}')
    if (usesDist) L.push('long masofaSm() {   // HC-SR04: tovush qaytish vaqti / 58', '  digitalWrite(TRIG, LOW);  delayMicroseconds(2);', '  digitalWrite(TRIG, HIGH); delayMicroseconds(10);', '  digitalWrite(TRIG, LOW);', '  return pulseIn(ECHO, HIGH, 30000) / 58;', '}')
    L.push('', 'void loop() {')
    genList(program.loop, 1, L)
    L.push('}')
    return L.join('\n')
  }
  function usesType(list, t) {
    return list.some((b) => b.t === t || (DEFS[b.t].bodies || []).some((k) => usesType(b[k], t)))
  }
  function genList(list, ind, L) {
    const sp = '  '.repeat(ind)
    if (!list.length) L.push(sp + '// (bo\'sh)')
    list.forEach((b) => {
      const f = b.f
      switch (b.t) {
        case 'fwd': L.push(`${sp}oldinga(${f.speed});`); break
        case 'back': L.push(`${sp}orqaga(${f.speed});`); break
        case 'stop': L.push(`${sp}toxta();`); break
        case 'steer': L.push(`${sp}rulniBur(${f.angle});`); break
        case 'wait': L.push(`${sp}delay(${f.ms});`); break
        case 'led': L.push(`${sp}digitalWrite(LED_PIN, ${f.on === '1' ? 'HIGH' : 'LOW'});`); break
        case 'beep': L.push(`${sp}tone(BUZZER, 2000, ${f.ms});`); break
        case 'repeat':
          L.push(`${sp}for (int i = 0; i < ${f.n}; i++) {`)
          genList(b.do, ind + 1, L)
          L.push(`${sp}}`)
          break
        default: {
          let cond
          if (b.t === 'ifDist') cond = `masofaSm() ${f.op} ${f.cm}`
          else if (b.t === 'ifLine') cond = `digitalRead(${f.side === 'L' ? 'IR_CHAP' : 'IR_ONG'}) == ${f.state === '1' ? 'HIGH' : 'LOW'}`
          else cond = `analogRead(LDR_PIN) ${f.op} ${f.val}`
          L.push(`${sp}if (${cond}) {`)
          genList(b.then, ind + 1, L)
          if (b.else.length) {
            L.push(`${sp}} else {`)
            genList(b.else, ind + 1, L)
          }
          L.push(`${sp}}`)
        }
      }
    })
  }

  // ---------- interpretator (simulyatsiyada mikrokontroller o'rnida) ----------
  // io: { motor(d), steer(deg), led(on), beep(ms), dist(), ir(side), light(), onBlock(b) }
  function* runList(list, io) {
    for (const b of list) yield* runBlock(b, io)
  }
  function* runBlock(b, io) {
    io.onBlock(b)
    const f = b.f
    switch (b.t) {
      case 'fwd': io.motor(f.speed / 100); break
      case 'back': io.motor(-f.speed / 100); break
      case 'stop': io.motor(0); break
      case 'steer': io.steer(+f.angle); break
      case 'led': io.led(f.on === '1'); break
      case 'beep': io.beep(+f.ms); break
      case 'wait': {
        let rem = +f.ms
        while (rem > 0) rem -= yield
        break
      }
      case 'repeat':
        for (let i = 0; i < +f.n; i++) {
          yield* runList(b.do, io)
          yield 0
        }
        break
      default: {
        let ok
        if (b.t === 'ifDist') { const d = io.dist(); ok = f.op === '<' ? d < f.cm : d > f.cm }
        else if (b.t === 'ifLine') ok = io.ir(f.side) === +f.state
        else { const v = io.light(); ok = f.op === '<' ? v < f.val : v > f.val }
        yield* runList(ok ? b.then : b.else, io)
      }
    }
  }
  function* runProgram(io) {
    for (;;) {
      yield* runList(program.loop, io)
      yield 0 // har loop() takrori kamida bitta kadr
    }
  }

  function setActive(id) {
    if (id === activeId) return
    if (editorEl) {
      const prev = editorEl.querySelector('.kb-active')
      if (prev) prev.classList.remove('kb-active')
      const cur = editorEl.querySelector(`.kb-block[data-id="${id}"]`)
      if (cur) cur.classList.add('kb-active')
    }
    activeId = id
  }

  function describe(b) {
    if (!b) return '—'
    const d = DEFS[b.t]
    return d.label + ' ' + d.fields.map((fd) => (fd.type === 'sel' ? fd.opts.find(([v]) => v === String(b.f[fd.k]))[1] : b.f[fd.k] + (fd.suffix ? ' ' + fd.suffix.split(' ')[0] : ''))).join(' ')
  }

  return {
    DEFS, TEMPLATES, program, renderPalette, renderEditor, loadTemplate, clearAll, genCpp, runProgram, setActive, describe, usesType,
    onChange: (cb) => (changeCb = cb),
    serialize: () => JSON.stringify(program.loop),
    load(json) {
      try {
        const strip = (list) => list.map((b) => {
          const nb = make(b.t, b.f)
          ;(DEFS[b.t].bodies || []).forEach((k) => (nb[k] = strip(b[k] || [])))
          return nb
        })
        program.loop = strip(JSON.parse(json))
        target = { list: program.loop }
      } catch (e) { /* buzilgan saqlov — standart dastur qoladi */ }
    },
  }
})()
