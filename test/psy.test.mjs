// 실행: node test/psy.test.mjs
import { Staircase, ppdOfScreen, maxCpd, minDistanceMm, judgeTv, phonePpiLimit, widthMmFromDiag } from '../js/psy.js';

let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const near = (a, b, tol) => Math.abs(a - b) / b <= tol;

// 1) 기하: 60cm에서 1° = 10.47mm
ok('1° @600mm', near(2 * 600 * Math.tan(Math.PI / 360), 10.472, 0.001));
ok('ppd 계산', near(ppdOfScreen(600, 18), 188.5, 0.01), ppdOfScreen(600, 18).toFixed(1));
ok('최소 거리 역산', near(maxCpd(minDistanceMm(60, 18), 18), 60, 1e-9));
// 55인치 16:9 가로 ≈ 1217.9mm
ok('55" 가로', near(widthMmFromDiag(55), 1217.9, 0.002), widthMmFromDiag(55).toFixed(1));
// 55" 4K @2.5m: pitch 0.3172mm → ppd = 43.63/0.3172 ≈ 137.6
const tv = judgeTv(55, 2.5, 94);
ok('55" 4K @2.5m PPD', near(tv.rows[1].ppd, 137.6, 0.01), tv.rows[1].ppd.toFixed(1));
ok('55" @2.5m, 94PPD → FHD(68.8)는 부족, 4K 충분', !tv.rows[0].enough && tv.needed.name === '4K', tv.rows[0].ppd.toFixed(1));
ok('폰 ppi 한계 94PPD@30cm ≈ 456', near(phonePpiLimit(94, 30), 455.9, 0.01), phonePpiLimit(94, 30).toFixed(1));

// 2) 계단법: 가상 관찰자(2AFC Weibull, 기울기 β=3.5, 실수율 2%)로 임계값 복원
function observer(T, seed) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // 79.4% 지점이 T가 되도록 α 맞춤: p = 0.5 + 0.48*(exp(-(f/α)^β))  (주파수 ↑ → 어려움)
  const beta = 3.5;
  const pAt = (f, a) => 0.5 + 0.48 * Math.exp(-Math.pow(f / a, beta));
  // T에서 p=0.794 → exp(-(T/α)^β) = 0.6125 → α = T / (−ln 0.6125)^(1/β)
  const alpha = T / Math.pow(-Math.log((0.794 - 0.5) / 0.48), 1 / beta);
  return (f) => rnd() < pAt(f, alpha);
}
for (const T of [15, 30, 45]) {
  const ests = [];
  let trials = 0;
  for (let rep = 0; rep < 200; rep++) {
    const sc = new Staircase({ start: 8, max: 80 });
    const obs = observer(T, 1000 + rep * 7 + T);
    while (!sc.done) sc.respond(obs(sc.f));
    ests.push(sc.threshold());
    trials += sc.trials.length;
  }
  ests.sort((a, b) => a - b);
  const med = ests[100], p10 = ests[20], p90 = ests[180];
  ok(`계단법 T=${T}cpd 중앙값 ±10%, 문제 수 20~30`, near(med, T, 0.10) && trials / 200 >= 20 && trials / 200 <= 30, `중앙 ${med.toFixed(1)}, 10~90% [${p10.toFixed(1)}, ${p90.toFixed(1)}] (±${(((p90 - p10) / 2) / T * 100).toFixed(0)}%), 평균 ${(trials / 200).toFixed(1)}문제`);
}
// 천장: 관찰자가 화면 한계보다 좋으면 ceiling 표시
{
  const sc = new Staircase({ start: 8, max: 40 });
  const obs = observer(70, 3);
  while (!sc.done) sc.respond(obs(sc.f));
  ok('화면 한계 감지', sc.hitCeiling(), `시행 ${sc.trials.length}회`);
}
console.log(fail ? `\n${fail}개 실패` : '\n전부 통과');
process.exit(fail ? 1 : 0);
