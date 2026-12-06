// =============================================================
//  Mashinani noutbukdan Wi-Fi orqali boshqarish (ESP32)
//  Rulli mashina: orqa motor = yurish, old motor = rul
// -------------------------------------------------------------
//  1) ESP32 o'zining Wi-Fi tarmog'ini ochadi:
//       Nomi:  FIDGO-Mashina
//       Parol: fidgo2026
//  2) Noutbukni shu tarmoqqa ulang (internet kerak emas).
//  3) Brauzerda oching:  http://192.168.4.1
//  4) Klaviatura (bir vaqtda bosish mumkin, masalan W + A):
//       W / ↑  oldinga     S / ↓  orqaga
//       A / ←  rul chapga  D / →  rul o'ngga    Probel  to'xta
//
//  Sozlamalar (pinlar, qaysi motor rul, teskari aylanish, rul kuchi)
//  panelda o'zgartiriladi va ESP32 xotirasida saqlanadi.
//
//  Xavfsizlik: tugma qo'yib yuborilsa yoki aloqa uzilsa,
//  0.4 soniyada motorlar avtomatik to'xtaydi.
// =============================================================

#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>

const char* WIFI_NOMI  = "FIDGO-Mashina";
const char* WIFI_PAROL = "fidgo2026";

WebServer server(80);
Preferences prefs;

// Motor A = IN1/IN2, Motor B = IN3/IN4  (-1 = ishlatilmaydi)
int A1p, A2p, B1p, B2p, ENAp, ENBp;
bool teskariA, teskariB;
int  rejim;      // 0 = rulli mashina, 1 = tank (ikki tomon)
int  rulMotor;   // rulli rejimda: 0 = A rul, 1 = B rul
int  rulKuch;    // rul motoriga beriladigan kuch, %

unsigned long oxirgiBuyruq = 0;
const unsigned long AVTO_TOXTA_MS = 400;

const int PWM_CHASTOTA = 1000;   // Gts
const int PWM_BIT      = 8;      // 0..255

bool toGriPin(int p) {
  const int ruxsat[] = {2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33};
  for (int r : ruxsat) if (r == p) return true;
  return false;
}

void pwmUla(int pin) {
  if (pin < 0) return;
  ledcAttach(pin, PWM_CHASTOTA, PWM_BIT);
  ledcWrite(pin, 0);
}

// qiymat: -100 .. 0 .. +100
void motor(int p1, int p2, int qiymat, bool teskari) {
  if (p1 < 0 || p2 < 0) return;
  qiymat = constrain(qiymat, -100, 100);
  if (teskari) qiymat = -qiymat;
  int duty = map(abs(qiymat), 0, 100, 0, 255);
  if (qiymat > 0)      { ledcWrite(p1, duty); ledcWrite(p2, 0); }
  else if (qiymat < 0) { ledcWrite(p1, 0);    ledcWrite(p2, duty); }
  else                 { ledcWrite(p1, 0);    ledcWrite(p2, 0); }
}
void motorA(int q) { motor(A1p, A2p, q, teskariA); }
void motorB(int q) { motor(B1p, B2p, q, teskariB); }

void toxta() { motorA(0); motorB(0); }

// y: -1 orqaga, 0, +1 oldinga    r: -1 chap, 0, +1 o'ng    s: tezlik %
void boshqar(int y, int r, int s) {
  if (rejim == 0) {
    int yurish = y * s;
    int rul    = r * rulKuch;
    if (rulMotor == 0) { motorA(rul);    motorB(yurish); }
    else               { motorA(yurish); motorB(rul);    }
  } else {
    // tank: ikki tomon g'ildiraklari
    int chap, ong;
    if (y == 0) { chap = r * s; ong = -r * s; }               // joyida burilish
    else        { chap = y * s; ong = y * s;
                  if (r < 0) chap = chap / 3;                  // harakatda burilish
                  if (r > 0) ong  = ong / 3; }
    motorA(chap); motorB(ong);
  }
}

// ------------------------- Veb sahifa -------------------------
const char SAHIFA[] PROGMEM = R"HTML(
<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>FIDGO Mashina</title>
<style>
 body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:16px;text-align:center}
 h1{margin:4px 0 12px;font-size:22px}
 .pad{display:grid;grid-template-columns:repeat(3,90px);gap:10px;justify-content:center;margin:14px 0}
 button{font-size:26px;padding:18px 0;border:0;border-radius:14px;background:#334155;color:#fff;cursor:pointer;user-select:none;touch-action:none}
 button.on{background:#f97316}
 #stop{background:#dc2626}
 .box{background:#1e293b;border-radius:14px;padding:12px;margin:12px auto;max-width:440px}
 label{display:inline-block;margin:4px 6px}
 input[type=number]{width:56px;font-size:15px}
 select{font-size:15px}
 small{color:#94a3b8}
 #holat{font-weight:bold}
 .test button{font-size:15px;padding:10px 12px;margin:3px}
 .save{font-size:16px;padding:10px 18px;background:#16a34a;margin-top:8px}
</style></head><body>
<h1>🚗 FIDGO Mashina boshqaruvi</h1>
<div>Holat: <span id="holat">tayyor</span></div>
<div class="pad">
 <span></span><button data-k="F">▲</button><span></span>
 <button data-k="L">◀</button><button id="stop" data-k="S">■</button><button data-k="R">▶</button>
 <span></span><button data-k="B">▼</button><span></span>
</div>
<div class="box">Tezlik: <b id="tv">80</b>%<br>
 <input id="tezlik" type="range" min="20" max="100" value="80" style="width:90%"></div>
<small>Klaviatura: W A S D yoki strelkalar (birga bosish mumkin: W+A), Probel = to'xta</small>

<div class="box test"><b>🧪 Motor sinovi</b><br>
 <small>Mashinani ko'tarib qo'ying! Tugmani bosib turing.</small><br>
 <button data-t="A+">Motor A ⟳</button><button data-t="A-">Motor A ⟲</button><br>
 <button data-t="B+">Motor B ⟳</button><button data-t="B-">Motor B ⟲</button>
</div>

<div class="box"><b>⚙️ Sozlamalar</b><br>
 <label>Turi <select id="rj"><option value="0">Rulli mashina</option><option value="1">Tank (ikki tomon)</option></select></label><br>
 <label>Rul motori <select id="rm"><option value="0">Motor A</option><option value="1">Motor B</option></select></label>
 <label>Rul kuchi <input id="rk" type="number" min="30" max="100">%</label><br>
 <small>ESP32 GPIO raqamlari. Ishlatilmasa: -1</small><br>
 <label>A: IN1 <input id="a1" type="number"></label>
 <label>IN2 <input id="a2" type="number"></label><br>
 <label>B: IN3 <input id="b1" type="number"></label>
 <label>IN4 <input id="b2" type="number"></label><br>
 <label>ENA <input id="ena" type="number"></label>
 <label>ENB <input id="enb" type="number"></label><br>
 <small>ENA/ENB faqat L298N da, jumper olib tashlangan bo'lsa</small><br>
 <label><input id="ia" type="checkbox"> Motor A teskari</label>
 <label><input id="ib" type="checkbox"> Motor B teskari</label><br>
 <button class="save" onclick="saqla()">💾 Saqlash</button>
</div>

<script>
const $=id=>document.getElementById(id);
const tez=$('tezlik');
tez.oninput=()=>$('tv').textContent=tez.value;
const bosilgan=new Set();   // F B L R
let test=null, taymer=null;

function holat(){
  if(test) return {q:'t='+test, txt:'sinov: '+test};
  const y=(bosilgan.has('F')?1:0)-(bosilgan.has('B')?1:0);
  const r=(bosilgan.has('R')?1:0)-(bosilgan.has('L')?1:0);
  const nom=[y>0?'oldinga':y<0?'orqaga':'', r<0?'chapga':r>0?'o\'ngga':''].filter(Boolean).join(' + ');
  return {q:'y='+y+'&r='+r, txt:nom||'to\'xtadi', bosh:(y||r)};
}
function yubor(){
  const h=holat();
  fetch('/cmd?'+h.q+'&s='+tez.value)
   .then(r=>{$('holat').textContent=r.ok?h.txt:'xato';})
   .catch(()=>{$('holat').textContent='aloqa yo\'q!';});
}
function yangila(){
  document.querySelectorAll('button[data-k]').forEach(b=>b.classList.toggle('on',bosilgan.has(b.dataset.k)));
  document.querySelectorAll('button[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===test));
  clearInterval(taymer); yubor();
  const h=holat();
  if(test||h.bosh) taymer=setInterval(yubor,150);
}
function hammasiToxta(){ bosilgan.clear(); test=null; yangila(); }

document.querySelectorAll('button[data-k]').forEach(b=>{
  const k=b.dataset.k;
  b.addEventListener('pointerdown',e=>{e.preventDefault(); if(k==='S') return hammasiToxta(); bosilgan.add(k); yangila();});
  const qoy=()=>{ if(bosilgan.delete(k)) yangila(); };
  b.addEventListener('pointerup',qoy); b.addEventListener('pointerleave',qoy); b.addEventListener('pointercancel',qoy);
});
document.querySelectorAll('button[data-t]').forEach(b=>{
  b.addEventListener('pointerdown',e=>{e.preventDefault(); bosilgan.clear(); test=b.dataset.t; yangila();});
  const qoy=()=>{ if(test===b.dataset.t){ test=null; yangila(); } };
  b.addEventListener('pointerup',qoy); b.addEventListener('pointerleave',qoy); b.addEventListener('pointercancel',qoy);
});
const tugmalar={ArrowUp:'F',KeyW:'F',ArrowDown:'B',KeyS:'B',ArrowLeft:'L',KeyA:'L',ArrowRight:'R',KeyD:'R'};
addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT') return;
  if(e.code==='Space'){ e.preventDefault(); return hammasiToxta(); }
  const k=tugmalar[e.code]; if(!k) return; e.preventDefault();
  if(!bosilgan.has(k)){ bosilgan.add(k); yangila(); }
});
addEventListener('keyup',e=>{ const k=tugmalar[e.code]; if(k&&bosilgan.delete(k)) yangila(); });
addEventListener('blur',hammasiToxta);

fetch('/config').then(r=>r.json()).then(c=>{
  for(const k of ['a1','a2','b1','b2','ena','enb','rk','rj','rm']) $(k).value=c[k];
  $('ia').checked=c.ia; $('ib').checked=c.ib;
});
function saqla(){
  const q=['a1','a2','b1','b2','ena','enb','rk','rj','rm'].map(k=>k+'='+$(k).value).join('&')
    +'&ia='+($('ia').checked?1:0)+'&ib='+($('ib').checked?1:0);
  fetch('/save?'+q).then(r=>r.text()).then(t=>{
    alert(t);
    if(t.startsWith('Saqlandi')) setTimeout(()=>location.reload(),4000);
  });
}
</script></body></html>
)HTML";

// ------------------------- Server -------------------------
void bosh() { server.send_P(200, "text/html; charset=utf-8", SAHIFA); }

void buyruq() {
  int s = constrain(server.arg("s").toInt(), 0, 100);
  String t = server.arg("t");
  oxirgiBuyruq = millis();

  if (t.length()) {                       // bitta motor sinovi
    toxta();
    if      (t == "A+") motorA( s);
    else if (t == "A-") motorA(-s);
    else if (t == "B+") motorB( s);
    else if (t == "B-") motorB(-s);
    Serial.printf("Sinov: %s  %d%%\n", t.c_str(), s);
  } else {
    int y = constrain(server.arg("y").toInt(), -1, 1);
    int r = constrain(server.arg("r").toInt(), -1, 1);
    boshqar(y, r, s);
    Serial.printf("Yurish: %d  Rul: %d  Tezlik: %d%%\n", y, r, s);
  }
  server.send(200, "text/plain", "ok");
}

void sozlamalar() {
  String j = "{\"a1\":" + String(A1p) + ",\"a2\":" + String(A2p) +
             ",\"b1\":" + String(B1p) + ",\"b2\":" + String(B2p) +
             ",\"ena\":" + String(ENAp) + ",\"enb\":" + String(ENBp) +
             ",\"ia\":" + (teskariA ? "true" : "false") +
             ",\"ib\":" + (teskariB ? "true" : "false") +
             ",\"rj\":" + String(rejim) + ",\"rm\":" + String(rulMotor) +
             ",\"rk\":" + String(rulKuch) + "}";
  server.send(200, "application/json", j);
}

void saqlash() {
  const char* nomlar[] = {"a1", "a2", "b1", "b2", "ena", "enb"};
  int q[6];
  for (int i = 0; i < 6; i++) {
    q[i] = server.arg(nomlar[i]) == "" ? -1 : server.arg(nomlar[i]).toInt();
    if (q[i] != -1 && !toGriPin(q[i])) {
      server.send(200, "text/plain", String("Xato: GPIO ") + q[i] +
        " chiqish sifatida ishlatib bo'lmaydi. Ruxsat: 2,4,5,12-19,21-23,25-27,32,33");
      return;
    }
    for (int k = 0; k < i; k++) if (q[i] != -1 && q[i] == q[k]) {
      server.send(200, "text/plain", String("Xato: GPIO ") + q[i] + " ikki marta yozilgan");
      return;
    }
  }
  toxta();
  prefs.putInt("a1", q[0]); prefs.putInt("a2", q[1]);
  prefs.putInt("b1", q[2]); prefs.putInt("b2", q[3]);
  prefs.putInt("ena", q[4]); prefs.putInt("enb", q[5]);
  prefs.putBool("ia", server.arg("ia") == "1");
  prefs.putBool("ib", server.arg("ib") == "1");
  prefs.putInt("rj", constrain(server.arg("rj").toInt(), 0, 1));
  prefs.putInt("rm", constrain(server.arg("rm").toInt(), 0, 1));
  prefs.putInt("rk", constrain(server.arg("rk").toInt(), 30, 100));
  server.send(200, "text/plain", "Saqlandi! ESP32 qayta ishga tushmoqda, 4 soniya kuting.");
  delay(500);
  ESP.restart();
}

void setup() {
  Serial.begin(115200);
  prefs.begin("mashina", false);
  A1p  = prefs.getInt("a1", 27);
  A2p  = prefs.getInt("a2", 26);
  B1p  = prefs.getInt("b1", 25);
  B2p  = prefs.getInt("b2", 33);
  ENAp = prefs.getInt("ena", -1);
  ENBp = prefs.getInt("enb", -1);
  teskariA = prefs.getBool("ia", false);
  teskariB = prefs.getBool("ib", false);
  rejim    = prefs.getInt("rj", 0);     // standart: rulli mashina
  rulMotor = prefs.getInt("rm", 1);     // standart: Motor B = rul
  rulKuch  = prefs.getInt("rk", 100);   // standart: rul to'liq kuch bilan

  pwmUla(A1p); pwmUla(A2p); pwmUla(B1p); pwmUla(B2p);
  if (ENAp >= 0) { pinMode(ENAp, OUTPUT); digitalWrite(ENAp, HIGH); }
  if (ENBp >= 0) { pinMode(ENBp, OUTPUT); digitalWrite(ENBp, HIGH); }
  toxta();

  WiFi.mode(WIFI_AP);
  WiFi.softAP(WIFI_NOMI, WIFI_PAROL);

  server.on("/", bosh);
  server.on("/cmd", buyruq);
  server.on("/config", sozlamalar);
  server.on("/save", saqlash);
  server.begin();

  Serial.printf("Tayyor! Wi-Fi: %s  Parol: %s  Manzil: http://%s\n",
                WIFI_NOMI, WIFI_PAROL, WiFi.softAPIP().toString().c_str());
  Serial.printf("Rejim: %s  Rul motori: %c  Rul kuchi: %d%%\n",
                rejim == 0 ? "rulli" : "tank", rulMotor == 0 ? 'A' : 'B', rulKuch);
}

void loop() {
  server.handleClient();
  if (oxirgiBuyruq && millis() - oxirgiBuyruq > AVTO_TOXTA_MS) {
    toxta();
    oxirgiBuyruq = 0;
  }
}
