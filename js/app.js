// app.js — 단계 진행: 소개 → 화면 크기 맞추기(카드) → 거리 → 줄무늬 테스트 → 결과·TV/폰 판정·공유 카드
import { CARD_MM, CARD_SHORT_MM, STUDY_PPD, Staircase, ppdOfScreen, maxCpd, minDistanceMm, judgeTv, phonePpiLimit, decimalAcuity, blendDistM } from './psy.js';

const $ = (s) => document.querySelector(s);
const dpr = () => window.devicePixelRatio || 1;
const S = { cssPerMm: null, distMm: 600, sc: null, answer: null, res: null };

function show(id) {
  document.querySelectorAll('.step').forEach(el => el.hidden = el.id !== id);
  window.scrollTo(0, 0);
}

// ---------- 1. 화면 크기 맞추기 ----------
const slider = $('#cardSlider'), card = $('#card');
// 카드를 세워 둔 모양: 가로 = 짧은 변(53.98mm), 세로 = 긴 변(85.6mm)
function setCard(px) { card.style.width = px + 'px'; card.style.height = (px * CARD_MM / CARD_SHORT_MM) + 'px'; slider.value = px; }
function initCalib() {
  let saved = null;
  try { saved = parseFloat(localStorage.getItem('cardPx')); } catch {}
  const guess = Math.min(window.innerWidth * 0.9, CARD_SHORT_MM * (window.innerWidth < 600 ? 6.2 : 3.78));
  slider.max = Math.round(window.innerWidth * 0.98);
  setCard(saved && saved > 50 ? saved : Math.round(guess));
}
slider.addEventListener('input', () => setCard(+slider.value));
$('#minus').onclick = () => setCard(Math.max(80, +slider.value - 1));
$('#plus').onclick = () => setCard(+slider.value + 1);
$('#start').onclick = () => { initCalib(); show('calib'); };
$('#calibDone').onclick = () => {
  S.cssPerMm = +slider.value / CARD_SHORT_MM;
  try { localStorage.setItem('cardPx', slider.value); } catch {}
  const dpxPerMm = S.cssPerMm * dpr();
  const dmin = minDistanceMm(60, dpxPerMm);
  const rec = Math.max(50, Math.ceil(dmin / 100) * 10); // cm, 10cm 단위
  $('#distRec').textContent = rec >= 100 ? `${(rec / 100).toFixed(1)}m` : `${rec}cm`;
  $('#dist').value = rec;
  $('#isPhone').hidden = rec > 90;
  $('#isPc').hidden = rec <= 90;
  show('distance');
};

// ---------- 2. 거리 ----------
$('#distDone').onclick = () => {
  const cm = parseFloat($('#dist').value);
  if (!(cm >= 20 && cm <= 800)) { alertBox('거리를 20~800cm 사이로 입력해 주세요.'); return; }
  S.distMm = cm * 10;
  const dpxPerMm = S.cssPerMm * dpr();
  const top = maxCpd(S.distMm, dpxPerMm);
  S.sc = new Staircase({ start: Math.min(6, top / 2), min: 1, max: top });
  S.top = top;
  show('test');
  // 화면 크기: 시야각 3°, 화면의 80%를 넘지 않게
  const mmPer3deg = 2 * S.distMm * Math.tan(1.5 * Math.PI / 180);
  let sizeCss = Math.min(mmPer3deg * S.cssPerMm, window.innerWidth * 0.8, window.innerHeight * 0.45);
  sizeCss = Math.floor(sizeCss * dpr()) / dpr(); // 장치 픽셀 1:1로 그리기(재표본화 방지)
  const c = $('#grating');
  c.style.width = c.style.height = sizeCss + 'px';
  c.width = c.height = Math.round(sizeCss * dpr());
  nextTrial();
};
function alertBox(msg) { const a = $('#distMsg'); a.textContent = msg; a.hidden = false; }

// ---------- 3. 줄무늬 테스트 (대각선 ╲/╱ 2지선다, 3-down-1-up) ----------
// 가로/세로 대신 대각선을 쓰는 이유: 세로 줄무늬는 LCD의 RGB 서브픽셀과 겹쳐 색 번짐이 생겨, 안 보여도 색으로 방향을 맞힐 수 있음.
// 두 대각선은 좌우 대칭이라 이런 단서가 없고, 축 방향 주파수도 f/√2로 낮아져 앨리어싱 여유가 생김.
function drawGrating(cpd, horizontal) {
  const c = $('#grating'), ctx = c.getContext('2d');
  const N = c.width;
  const ppdDev = ppdOfScreen(S.distMm, S.cssPerMm * dpr());
  const fpx = cpd / ppdDev;                       // cycles per device pixel (≤ 1/3)
  const img = ctx.createImageData(N, N);
  const phase = Math.random() * 2 * Math.PI;
  const R = N / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x - R + 0.5, dy = y - R + 0.5, r = Math.hypot(dx, dy) / R;
    let win = r < 0.75 ? 1 : r < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * (r - 0.75) / 0.25) : 0;
    const t = horizontal ? (x - y) * Math.SQRT1_2 : (x + y) * Math.SQRT1_2; // h: ╲ 줄, v: ╱ 줄
    const v = 128 + 127 * win * Math.sin(2 * Math.PI * fpx * t + phase);
    const i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
// 정답 방향 고르기: 무작위지만 "╲·╱·╲·╱" 같은 4연속 번갈이와 같은 방향 4연속은 피함
const hist = [];
function pickAnswer() {
  let c = Math.random() < 0.5 ? 'h' : 'v';
  const n = hist.length, flip = (x) => (x === 'h' ? 'v' : 'h');
  if (n >= 3 && hist[n - 1] !== hist[n - 2] && hist[n - 2] !== hist[n - 3] && c !== hist[n - 1]) c = hist[n - 1];
  if (n >= 3 && hist[n - 1] === hist[n - 2] && hist[n - 2] === hist[n - 3] && c === hist[n - 1]) c = flip(c);
  hist.push(c);
  return c;
}
function nextTrial() {
  const sc = S.sc;
  if (sc.done) return finish();
  S.answer = pickAnswer();
  drawGrating(sc.f, S.answer === 'h');
  const p = sc.progress();
  $('#bar').style.width = Math.max(4, p * 100) + '%';
  $('#trialNo').textContent = sc.trials.length + 1;
}
function answer(a) {
  if (!S.sc || $('#test').hidden) return;
  S.sc.respond(a === S.answer);
  nextTrial();
}
$('#ansH').onclick = () => answer('h');
$('#ansV').onclick = () => answer('v');
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') answer('h');
  if (e.key === 'ArrowRight') answer('v');
});

// ---------- 4. 결과 ----------
function finish() {
  const sc = S.sc;
  const ceiling = sc.hitCeiling();
  const cpd = ceiling ? S.top : sc.threshold(); // 화면 한계까지 다 맞히면 한계값을 '최소'로 보고
  const eyePpd = 2 * cpd;
  S.res = { cpd, eyePpd, ceiling };
  $('#ppd').innerHTML = (ceiling ? '<i>≥</i>' : '') + Math.round(eyePpd);
  $('#cpd').textContent = `${cpd.toFixed(1)} cpd`;
  $('#acuity').textContent = (ceiling ? '≥ ' : '') + decimalAcuity(cpd).toFixed(1);
  const pct = Math.round(eyePpd / STUDY_PPD * 100);
  $('#vsStudy').textContent = `연구 평균(94)의 ${pct}%`;
  $('#ppdTxt').textContent = (ceiling ? '≥ ' : '') + Math.round(eyePpd);
  $('#meBar').style.width = Math.min(100, eyePpd / 150 * 100) + '%';
  $('#avgMark').style.left = (STUDY_PPD / 150 * 100) + '%';
  const note = $('#ceilingNote');
  if (ceiling) { note.textContent = `이 화면·거리에서 그릴 수 있는 한계(${S.top.toFixed(0)} cpd)까지 다 맞혔어요. 실제 눈은 더 좋을 수 있어요. 더 멀리서 다시 해 보세요.`; note.hidden = false; }
  else if (cpd < 10) { note.textContent = '결과가 아주 낮게 나왔어요. 거리 입력, 화면 크기 맞추기, 안경 착용을 확인하고 다시 해 보세요.'; note.hidden = false; }
  else note.hidden = true;
  S.res.ppi = Math.round(phonePpiLimit(eyePpd, 30));
  $('#kPpi').textContent = (ceiling ? '≥ ' : '') + S.res.ppi;
  renderTv();
  show('result');
}
function renderTv() {
  const size = parseFloat($('#tvSize').value) || 65, dist = parseFloat($('#tvDist').value) || 2.5;
  const j = judgeTv(size, dist, S.res.eyePpd);
  const tb = $('#tvBody'); tb.innerHTML = '';
  j.rows.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="nw">${r.name === 'FHD' ? '풀HD' : r.label}</td><td class="nw">${r.ppd.toFixed(0)} PPD</td><td class="${r.enough ? 'ok' : 'no'}">${r.enough ? '픽셀 안 보임' : '픽셀 보일 수 있음'}</td>`;
    tb.appendChild(tr);
  });
  let verdict;
  if (!j.needed) verdict = `${size}인치를 ${dist}m에서 보면 8K도 내 눈 한계에 못 미쳐요. 화면이 큰 편이거나 가까이 앉으셨네요.`;
  else if (j.needed.name === 'FHD') verdict = `${size}인치를 ${dist}m에서 보면 풀HD로도 내 눈은 충분해요. 4K·8K 차이는 거의 못 느낄 거예요.`;
  else if (j.needed.name === '4K') verdict = `${size}인치를 ${dist}m에서 보면 4K면 충분해요. 8K는 내 눈엔 차이가 거의 없어요.`;
  else verdict = `${size}인치를 ${dist}m에서 보면 내 눈은 4K의 픽셀까지 알아볼 수 있어요. 8K가 의미 있는 드문 눈이에요!`;
  if (S.res.ceiling) verdict = '(최소 기준) ' + verdict;
  const ge = S.res.ceiling ? '≥ ' : '';
  $('#kNeed').textContent = !j.needed ? '8K로도 부족' : j.needed.name === 'FHD' ? '풀HD면 충분' : j.needed.name === '4K' ? '4K면 충분' : '8K가 필요';
  $('#kNeedSub').textContent = `${size}인치 · ${dist}m 거리 기준`;
  const bd = blendDistM(size, S.res.eyePpd, '4K');
  $('#kDist').textContent = ge + bd.toFixed(1);
  $('#kDistSub').textContent = `${size}인치 TV, 이보다 멀면 4K와 8K 구분 못 함`;
  $('#verdict').textContent = verdict;
  S.res.verdict = verdict;
  Object.assign(S.res, { need: $('#kNeed').textContent, size, dist, bd });
}
$('#tvSize').addEventListener('input', () => S.res && renderTv());
$('#tvDist').addEventListener('input', () => S.res && renderTv());
$('#retry').onclick = () => show('calib');

// ---------- 공유 카드 1080×1350 ----------
$('#saveCard').onclick = () => {
  const r = S.res; if (!r) return;
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d');
  const F = '"Pretendard", -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  const INK = '#0d1b2a', NAVY = '#1f3a93', MUTED = '#5c677d', LINE = '#e3e7ef';
  const ge = r.ceiling ? '≥' : '';
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1080, 1350);
  // 오른쪽 위: 사선 줄무늬 원 (테스트 그림)
  const R = 120, cx = 900, cy = 190;
  for (let yy = -R; yy < R; yy++) for (let xx = -R; xx < R; xx++) {
    const rr = Math.hypot(xx, yy) / R; if (rr > 1) continue;
    const w = rr < 0.7 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (rr - 0.7) / 0.3);
    const v = 0.5 + 0.5 * w * Math.sin(2 * Math.PI * (xx - yy) * Math.SQRT1_2 / 16);
    const g = Math.round(255 - (255 - 13) * (1 - v) * w);
    x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(cx + xx, cy + yy, 1, 1);
  }
  x.fillStyle = NAVY; x.font = `700 44px ${F}`; x.fillText('내 눈은 몇 K?', 80, 140);
  x.fillStyle = MUTED; x.font = `500 32px ${F}`; x.fillText('내 눈 해상도', 80, 230);
  x.fillStyle = INK; x.font = `800 240px ${F}`; const num = ge + Math.round(r.eyePpd);
  x.fillText(num, 64, 450);
  const nw = x.measureText(num).width;
  x.fillStyle = NAVY; x.font = `800 64px ${F}`; x.fillText('PPD', 64 + nw + 20, 450);
  x.fillStyle = INK; x.font = `500 36px ${F}`;
  x.fillText(`1도 안에 픽셀 ${ge}${Math.round(r.eyePpd)}개까지 구분 · 연구 평균 94의 ${Math.round(r.eyePpd / 94 * 100)}%`, 80, 525);
  // 막대
  const bw = 920;
  x.fillStyle = LINE; roundRect(x, 80, 565, bw, 28, 14); x.fill();
  x.fillStyle = NAVY; roundRect(x, 80, 565, Math.max(28, Math.min(bw, bw * r.eyePpd / 150)), 28, 14); x.fill();
  x.fillStyle = INK; x.fillRect(80 + bw * 94 / 150 - 2, 552, 4, 54);
  x.font = `500 26px ${F}`; x.fillStyle = MUTED; x.textAlign = 'center'; x.fillText('평균 94', 80 + bw * 94 / 150, 640); x.textAlign = 'left';
  // 핵심 칸 3개
  x.fillStyle = INK; roundRect(x, 80, 690, 920, 200, 28); x.fill();
  x.fillStyle = '#c9d3e6'; x.font = `600 30px ${F}`; x.fillText(`우리 집 TV (${r.size}인치 · ${r.dist}m)`, 120, 750);
  x.fillStyle = '#fff'; x.font = `800 84px ${F}`; x.fillText(r.need, 120, 850);
  const box = (bx, label, val, unit, sub) => {
    x.strokeStyle = LINE; x.lineWidth = 3; roundRect(x, bx, 920, 450, 230, 28); x.stroke();
    x.fillStyle = MUTED; x.font = `600 28px ${F}`; x.fillText(label, bx + 36, 975);
    x.fillStyle = NAVY; x.font = `800 72px ${F}`; x.fillText(val, bx + 36, 1065);
    const vw = x.measureText(val).width; x.font = `700 32px ${F}`; x.fillText(unit, bx + 36 + vw + 10, 1065);
    x.fillStyle = MUTED; x.font = `500 26px ${F}`; x.fillText(sub, bx + 36, 1115);
  };
  box(80, '4K·8K 차이가 사라지는 거리', ge + r.bd.toFixed(1), 'm', '이보다 멀면 구분 못 함');
  box(550, '폰 화면 한계 (30cm)', ge + r.ppi, 'ppi', '이보다 선명해도 똑같아 보임');
  x.fillStyle = MUTED; x.font = `500 26px ${F}`;
  x.fillText('재미용 측정 · 의료용 시력검사 아님', 80, 1240);
  x.fillText('기준: Ashraf·Chapiro·Mantiuk, Nature Communications 2025', 80, 1282);
  c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'my-eye-ppd.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
};
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrap(ctx, text, x, y, maxW, lh) {
  let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW) { ctx.fillText(line, x, y); line = ch; y += lh; }
    else line += ch;
  }
  if (line) ctx.fillText(line, x, y);
}
$('#share').onclick = async () => {
  const url = location.href.split('#')[0];
  const text = `내 눈 해상도는 ${Math.round(S.res.eyePpd)} PPD! 너는 몇 K까지 보여? 1분 테스트 →`;
  try {
    if (navigator.share) await navigator.share({ title: '내 눈은 몇 K?', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $('#share').textContent = '링크 복사됨!'; }
  } catch {}
};

document.querySelectorAll('.back').forEach(b => b.onclick = () => { if (b.dataset.to === 'calib') initCalib(); S.sc = null; show(b.dataset.to); });

show('intro');
