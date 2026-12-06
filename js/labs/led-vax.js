// 1-laboratoriya ishi: LED ning volt-amper xarakteristikasi.
// Zanjir har o'zgarishda Circuit.solveDC (MNA + Nyuton-Rafson) bilan yechiladi.

const LEDS = {
  red: { name: 'Qizil (AlGaInP)', vf: 1.95, nvt: 0.05, color: '#ef4444' },
  yellow: { name: 'Sariq', vf: 2.05, nvt: 0.052, color: '#facc15' },
  green: { name: 'Yashil (InGaN)', vf: 2.95, nvt: 0.078, color: '#22c55e' },
  blue: { name: 'Ko\'k (InGaN)', vf: 3.05, nvt: 0.085, color: '#3b82f6' },
  white: { name: 'Oq (FIDGO faralari)', vf: 3.1, nvt: 0.0905, color: '#f8fafc' },
}
// Is shunday tanlanadiki, 20 mA da kuchlanish vf ga teng bo'ladi
Object.values(LEDS).forEach((l) => (l.Is = 0.02 / Math.exp(l.vf / l.nvt)))
const E12 = [10, 22, 33, 47, 68, 100, 150, 220, 330, 470, 680, 1000]
const BURN_A = 0.04
const R_SRC = 0.05 // manbaning ichki qarshiligi

const st = { U: 0, R: 100, led: 'red', burnt: false, points: [], res: null, guess: null }

function solve(U, R, led, burnt) {
  const L = LEDS[led]
  const el = [
    { t: 'I', a: 0, b: 1, i: U / R_SRC },
    { t: 'G', a: 1, b: 0, g: 1 / R_SRC },
    { t: 'R', a: 1, b: 2, r: R },
  ]
  if (burnt) el.push({ t: 'G', a: 2, b: 0, g: 1e-9 })
  else el.push({ t: 'D', a: 2, b: 0, Is: L.Is, nVt: L.nvt })
  const sol = Circuit.solveDC(2, el, st.guess)
  st.guess = sol.v
  const v1 = sol.v[1]
  const v2 = sol.v[2]
  const I = Math.max(0, (v1 - v2) / R)
  return { Us: v1, Ul: v2, I, Ur: v1 - v2, P: v2 * I, iters: sol.iters }
}

// ---------- sxema (SVG) ----------
const svg = document.getElementById('circuit')
function drawCircuit() {
  const r = st.res
  const L = LEDS[st.led]
  const glow = st.burnt ? 0 : Math.min(1, r.I / 0.02)
  const wire = r.I > 0.0005 ? '#38bdf8' : '#475569'
  svg.innerHTML = `
    <defs><radialGradient id="g"><stop offset="0%" stop-color="${L.color}" stop-opacity="${0.9 * glow}"/><stop offset="100%" stop-color="${L.color}" stop-opacity="0"/></radialGradient></defs>
    <path d="M110 70 H300 M390 70 H520 M600 70 H660 V140 M660 230 V260 H110 V200 M110 140 V70" stroke="${wire}" stroke-width="4" fill="none"/>
    <!-- manba -->
    <rect x="60" y="120" width="100" height="100" rx="12" fill="#0f172a" stroke="#22d3ee" stroke-width="2"/>
    <text x="110" y="148" fill="#94a3b8" font-size="12" text-anchor="middle">Quvvat manbai</text>
    <text x="110" y="180" fill="#67e8f9" font-size="22" font-weight="800" text-anchor="middle" font-family="Consolas">${r.Us.toFixed(2)} V</text>
    <text x="110" y="205" fill="#64748b" font-size="11" text-anchor="middle">+ yuqorida</text>
    <!-- rezistor -->
    <rect x="300" y="55" width="90" height="30" rx="4" fill="#d6a76c" stroke="#78350f" stroke-width="2"/>
    ${[318, 334, 350, 366].map((x, i) => `<rect x="${x}" y="55" width="7" height="30" fill="${['#a16207', '#111827', '#b91c1c', '#ca8a04'][i]}"/>`).join('')}
    <text x="345" y="45" fill="#e2e8f0" font-size="14" font-weight="700" text-anchor="middle">R = ${st.R} Ω</text>
    <text x="345" y="108" fill="#94a3b8" font-size="12" text-anchor="middle" font-family="Consolas">U_R = ${r.Ur.toFixed(3)} V</text>
    <!-- ampermetr -->
    <circle cx="560" cy="70" r="40" fill="#0f172a" stroke="#f59e0b" stroke-width="2"/>
    <text x="560" y="62" fill="#fbbf24" font-size="20" font-weight="800" text-anchor="middle">A</text>
    <text x="560" y="86" fill="#fde68a" font-size="13" text-anchor="middle" font-family="Consolas">${(r.I * 1000).toFixed(2)} mA</text>
    <!-- LED -->
    <circle cx="660" cy="185" r="60" fill="url(#g)"/>
    <polygon points="635,150 685,150 660,190" fill="${st.burnt ? '#1c1917' : L.color}" fill-opacity="${st.burnt ? 1 : 0.35 + 0.65 * glow}" stroke="#e2e8f0" stroke-width="2"/>
    <line x1="635" y1="192" x2="685" y2="192" stroke="#e2e8f0" stroke-width="3"/>
    <line x1="660" y1="140" x2="660" y2="150" stroke="${wire}" stroke-width="4"/><line x1="660" y1="192" x2="660" y2="230" stroke="${wire}" stroke-width="4"/>
    <text x="625" y="160" fill="#e2e8f0" font-size="13" font-weight="700" text-anchor="end">LED</text>
    <text x="625" y="178" fill="#94a3b8" font-size="11" text-anchor="end">${L.name}</text>
    ${st.burnt ? '<text x="625" y="200" fill="#f87171" font-size="13" font-weight="800" text-anchor="end">KUYDI!</text>' : ''}
    <!-- voltmetr -->
    <path d="M660 145 H720 V100 M660 225 H740 V100" stroke="#10b981" stroke-width="2" stroke-dasharray="5 4" fill="none"/>
    <circle cx="730" cy="70" r="26" fill="#0f172a" stroke="#10b981" stroke-width="2"/>
    <text x="730" y="66" fill="#34d399" font-size="16" font-weight="800" text-anchor="middle">V</text>
    <text x="730" y="82" fill="#6ee7b7" font-size="10" text-anchor="middle" font-family="Consolas">${r.Ul.toFixed(3)}</text>`
}

// ---------- grafik ----------
const chart = document.getElementById('chart')
function drawChart() {
  const w = (chart.width = chart.clientWidth * (window.devicePixelRatio || 1))
  const h = (chart.height = 320 * (window.devicePixelRatio || 1))
  const k = window.devicePixelRatio || 1
  const ctx = chart.getContext('2d')
  ctx.scale(k, k)
  const W = w / k
  const H = h / k
  const pad = { l: 52, r: 16, t: 14, b: 40 }
  const L = LEDS[st.led]
  const uMax = Math.ceil((L.vf + 0.6) * 2) / 2
  const iMax = 40
  const X = (u) => pad.l + (u / uMax) * (W - pad.l - pad.r)
  const Y = (i) => H - pad.b - (i / iMax) * (H - pad.t - pad.b)
  ctx.fillStyle = '#020617'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#1e293b'
  ctx.fillStyle = '#94a3b8'
  ctx.font = '11px Consolas'
  ctx.lineWidth = 1
  for (let u = 0; u <= uMax + 1e-9; u += 0.5) {
    ctx.beginPath(); ctx.moveTo(X(u), pad.t); ctx.lineTo(X(u), H - pad.b); ctx.stroke()
    ctx.textAlign = 'center'; ctx.fillText(u.toFixed(1), X(u), H - pad.b + 16)
  }
  for (let i = 0; i <= iMax; i += 5) {
    ctx.beginPath(); ctx.moveTo(pad.l, Y(i)); ctx.lineTo(W - pad.r, Y(i)); ctx.stroke()
    ctx.textAlign = 'right'; ctx.fillText(String(i), pad.l - 8, Y(i) + 4)
  }
  ctx.fillStyle = '#cbd5e1'
  ctx.textAlign = 'center'
  ctx.fillText('U_LED, V', (pad.l + W - pad.r) / 2, H - 6)
  ctx.save(); ctx.translate(14, (pad.t + H - pad.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('I, mA', 0, 0); ctx.restore()
  // ruxsat etilgan chegaralar
  ctx.strokeStyle = 'rgba(248,113,113,0.6)'
  ctx.setLineDash([6, 5])
  ctx.beginPath(); ctx.moveTo(pad.l, Y(30)); ctx.lineTo(W - pad.r, Y(30)); ctx.stroke()
  ctx.strokeStyle = 'rgba(250,204,21,0.5)'
  ctx.beginPath(); ctx.moveTo(pad.l, Y(20)); ctx.lineTo(W - pad.r, Y(20)); ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#fca5a5'; ctx.textAlign = 'left'; ctx.fillText('30 mA — maksimal', pad.l + 6, Y(30) - 5)
  ctx.fillStyle = '#fde68a'; ctx.fillText('20 mA — nominal', pad.l + 6, Y(20) - 5)
  // nazariy egri chiziq
  if (document.getElementById('theory').checked) {
    ctx.strokeStyle = 'rgba(148,163,184,0.7)'
    ctx.setLineDash([3, 4])
    ctx.beginPath()
    for (let u = 0; u <= uMax; u += 0.01) {
      const i = L.Is * (Math.exp(u / L.nvt) - 1) * 1000
      if (i > iMax) break
      u === 0 ? ctx.moveTo(X(u), Y(i)) : ctx.lineTo(X(u), Y(i))
    }
    ctx.stroke()
    ctx.setLineDash([])
  }
  // o'lchangan nuqtalar
  const pts = st.points.filter((p) => p.led === st.led).sort((a, b) => a.Ul - b.Ul)
  if (pts.length) {
    ctx.strokeStyle = L.color
    ctx.lineWidth = 2
    ctx.beginPath()
    pts.forEach((p, i) => (i ? ctx.lineTo(X(p.Ul), Y(p.I * 1000)) : ctx.moveTo(X(p.Ul), Y(p.I * 1000))))
    ctx.stroke()
    pts.forEach((p) => {
      ctx.fillStyle = L.color
      ctx.beginPath(); ctx.arc(X(p.Ul), Y(Math.min(iMax, p.I * 1000)), 4, 0, Math.PI * 2); ctx.fill()
    })
  }
  // joriy ish nuqtasi
  const r = st.res
  ctx.strokeStyle = '#fbbf24'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(X(r.Ul), Y(Math.min(iMax, r.I * 1000)), 7, 0, Math.PI * 2); ctx.stroke()
}

// ---------- tahlil ----------
function interpU(pts, iTarget) {
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1]
    const b = pts[k]
    if ((a.I - iTarget) * (b.I - iTarget) <= 0 && a.I !== b.I) return a.Ul + ((iTarget - a.I) * (b.Ul - a.Ul)) / (b.I - a.I)
  }
  return null
}
function analysis() {
  const pts = st.points.filter((p) => p.led === st.led).sort((a, b) => a.I - b.I)
  const out = {}
  out.n = pts.length
  out.uth = interpU(pts, 0.001)
  out.u20 = interpU(pts, 0.02)
  // dinamik qarshilik 20 mA atrofida: r_d = ΔU / ΔI
  const near = pts.filter((p) => p.I > 0.008 && p.I < 0.03)
  if (near.length >= 2) {
    const a = near[0]
    const b = near[near.length - 1]
    out.rd = (b.Ul - a.Ul) / (b.I - a.I)
  }
  return out
}
function renderAnalysis() {
  const a = analysis()
  const L = LEDS[st.led]
  const row = (k, v, c = 'text-white') => `<div class="flex justify-between"><span class="text-slate-400">${k}</span><span class="font-mono-tech font-bold ${c}">${v}</span></div>`
  document.getElementById('analysis').innerHTML = [
    row('LED', L.name),
    row('O\'lchangan nuqtalar', a.n),
    row('Ochilish kuchlanishi (I = 1 mA)', a.uth != null ? a.uth.toFixed(3) + ' V' : 'nuqtalar yetarli emas', 'text-cyan-300'),
    row('U_LED (I = 20 mA)', a.u20 != null ? a.u20.toFixed(3) + ' V' : '20 mA gacha o\'lchang', 'text-emerald-300'),
    row('Dinamik qarshilik r_d', a.rd != null ? a.rd.toFixed(1) + ' Ω' : '8–30 mA oralig\'ida 2+ nuqta', 'text-amber-300'),
  ].join('')
  return a
}

// ---------- interfeys ----------
const $ = (id) => document.getElementById(id)
$('r').innerHTML = E12.map((r) => `<option value="${r}"${r === st.R ? ' selected' : ''}>${r} Ω</option>`).join('')
$('color').innerHTML = Object.entries(LEDS).map(([k, l]) => `<option value="${k}">${l.name}</option>`).join('')

function update() {
  st.res = solve(st.U, st.R, st.led, st.burnt)
  if (!st.burnt && st.res.I > BURN_A) {
    st.burnt = true
    st.res = solve(st.U, st.R, st.led, true)
    $('btn-replace').classList.remove('hidden')
  }
  const r = st.res
  $('iters').textContent = r.iters
  $('us-val').textContent = st.U.toFixed(2) + ' V'
  $('m-us').textContent = r.Us.toFixed(2)
  $('m-i').textContent = (r.I * 1000).toFixed(2)
  $('m-ul').textContent = r.Ul.toFixed(3)
  $('m-ur').textContent = r.Ur.toFixed(3)
  $('m-p').textContent = (r.P * 1000).toFixed(1)
  $('m-i').className = 'v ' + (r.I > 0.03 ? 'text-rose-400' : 'text-amber-300')
  drawCircuit()
  drawChart()
}
function renderTable() {
  $('tbl').innerHTML = st.points.map((p, i) => `<tr class="border-t border-slate-800${p.led !== st.led ? ' opacity-40' : ''}">
    <td>${i + 1}</td><td>${p.Us.toFixed(2)}</td><td>${p.Ul.toFixed(3)}</td><td>${(p.I * 1000).toFixed(2)}</td><td>${(p.P * 1000).toFixed(1)}</td>
    <td><button data-del="${i}" class="text-slate-500 hover:text-rose-400">✕</button></td></tr>`).join('')
  $('n-points').textContent = `${st.points.length} nuqta`
  document.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
    st.points.splice(+b.dataset.del, 1)
    renderTable(); renderAnalysis(); drawChart()
  }))
}
function record() {
  if (st.burnt) { flash('LED kuygan — avval almashtiring'); return }
  st.points.push({ ...st.res, led: st.led, R: st.R })
  renderTable(); renderAnalysis(); drawChart()
}
let flashT = 0
function flash(msg) {
  const el = $('ans-res')
  el.innerHTML = `<span class="text-amber-300">${msg}</span>`
  clearTimeout(flashT)
  flashT = setTimeout(() => (el.innerHTML = ''), 2500)
}

$('us').addEventListener('input', (e) => { st.U = +e.target.value; update() })
document.querySelectorAll('[data-du]').forEach((b) => b.addEventListener('click', () => {
  st.U = Math.max(0, Math.min(6, +(st.U + +b.dataset.du).toFixed(2)))
  $('us').value = st.U
  update()
}))
$('r').addEventListener('change', (e) => { st.R = +e.target.value; update() })
$('color').addEventListener('change', (e) => { st.led = e.target.value; st.burnt = false; $('btn-replace').classList.add('hidden'); update(); renderTable(); renderAnalysis() })
$('theory').addEventListener('change', drawChart)
$('btn-rec').addEventListener('click', record)
$('btn-clear').addEventListener('click', () => { st.points = []; renderTable(); renderAnalysis(); drawChart() })
$('btn-replace').addEventListener('click', () => { st.burnt = false; $('btn-replace').classList.add('hidden'); update() })
$('btn-auto').addEventListener('click', async () => {
  if (st.burnt) { flash('LED kuygan — avval almashtiring'); return }
  st.points = st.points.filter((p) => p.led !== st.led)
  for (let u = 0; u <= 6.0001; u += u < LEDS[st.led].vf - 0.4 ? 0.25 : 0.1) {
    st.U = +u.toFixed(2)
    $('us').value = st.U
    update()
    if (st.res.I > 0.03) break
    if (st.res.I > 0.0001 || u === 0) record()
    await new Promise((r) => setTimeout(r, 60))
  }
})
$('btn-check').addEventListener('click', () => {
  const a = analysis()
  const v = +$('ans').value
  if (!v) { flash('R qiymatini kiriting'); return }
  if (a.u20 == null) { flash('Avval 20 mA dan o\'tadigan nuqtalarni o\'lchang — U_LED(20 mA) kerak'); return }
  const right = (4.2 - a.u20) / 0.02
  const err = Math.abs(v - right) / right
  const near = E12.reduce((b, r) => (Math.abs(r - right) < Math.abs(b - right) ? r : b), E12[0])
  $('ans-res').innerHTML = err <= 0.08
    ? `<div class="text-emerald-300 font-bold">✓ To'g'ri! R = (4.2 − ${a.u20.toFixed(2)}) / 0.020 = ${right.toFixed(0)} Ω</div><div class="text-slate-400">Standart (E12) qatordan eng yaqini: <b>${near} Ω</b>. Uni tanlab, U = 4.2 V da tekshirib ko'ring.</div>`
    : `<div class="text-rose-300 font-bold">✕ Noto'g'ri (farq ${(err * 100).toFixed(0)} %).</div><div class="text-slate-400">Formula: R = (U<sub>batareya</sub> − U<sub>LED</sub>(20 mA)) / 0.020 A. U<sub>LED</sub>(20 mA) ni tahlil bo'limidan oling.</div>`
})

function download(name, text) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/plain;charset=utf-8' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
$('btn-csv').addEventListener('click', () => {
  download('LED_VAX_olchovlar.csv', ['No;LED;R, Ohm;U_manba, V;U_LED, V;I, mA;P, mW', ...st.points.map((p, i) =>
    [i + 1, LEDS[p.led].name, p.R, p.Us.toFixed(3), p.Ul.toFixed(4), (p.I * 1000).toFixed(3), (p.P * 1000).toFixed(2)].join(';'))].join('\n'))
})
$('btn-report').addEventListener('click', () => {
  const a = analysis()
  const L = LEDS[st.led]
  const pts = st.points.filter((p) => p.led === st.led)
  download('LED_VAX_hisobot.txt', [
    'LABORATORIYA ISHI №1: LED NING VOLT-AMPER XARAKTERISTIKASI',
    '==========================================================',
    'Fan: Elektronika sxemalar. Stend: FIDGO virtual laboratoriyasi.',
    '',
    'Ishning maqsadi: LED ning VAX ini o\'lchash, ochilish kuchlanishini aniqlash,',
    'tok cheklovchi rezistorni hisoblash.',
    '',
    `LED: ${L.name}.  Ketma-ket rezistor: ${pts.length ? [...new Set(pts.map((p) => p.R))].join(', ') : st.R} Ohm.`,
    '',
    'O\'lchash natijalari:',
    '  No  U_manba,V  U_LED,V   I,mA     P,mW',
    ...pts.map((p, i) => `  ${String(i + 1).padEnd(3)} ${p.Us.toFixed(2).padStart(8)} ${p.Ul.toFixed(3).padStart(8)} ${(p.I * 1000).toFixed(2).padStart(7)} ${(p.P * 1000).toFixed(1).padStart(8)}`),
    '',
    'Natijalar tahlili:',
    `  Ochilish kuchlanishi (I = 1 mA): ${a.uth != null ? a.uth.toFixed(3) + ' V' : '—'}`,
    `  U_LED nominal tokda (20 mA):      ${a.u20 != null ? a.u20.toFixed(3) + ' V' : '—'}`,
    `  Dinamik qarshilik r_d:            ${a.rd != null ? a.rd.toFixed(1) + ' Ohm' : '—'}`,
    a.u20 != null ? `  U = 4.2 V uchun R = (4.2 - ${a.u20.toFixed(2)}) / 0.020 = ${((4.2 - a.u20) / 0.02).toFixed(0)} Ohm` : '',
    '',
    'Xulosa: LED toki kuchlanishga eksponensial bog\'liq (Shokli tenglamasi). Ochilish',
    'kuchlanishidan keyin kichik kuchlanish o\'zgarishi tokni keskin oshiradi, shuning',
    'uchun LED doimo tok cheklovchi rezistor orqali ulanadi.',
    '',
    'Hisoblash usuli: zanjir tugun potensiallari usulida (MNA) tuzilib, LED nochiziqli',
    'elementi Nyuton-Rafson iteratsiyasi bilan yechildi.',
  ].join('\n'))
})
window.addEventListener('resize', drawChart)

update()
renderTable()
renderAnalysis()
