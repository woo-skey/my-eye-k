// psy.js — 화면 기하, 계단법(staircase), TV·폰 판정. 순수 함수만 (브라우저·Node 공용)

export const CARD_MM = 85.6;      // ISO/IEC 7810 ID-1 카드 긴 변 (신용카드·체크카드·신분증)
export const CARD_SHORT_MM = 53.98; // 짧은 변 — 폰 화면 폭에 들어가도록 카드를 세워서 맞춤
export const STUDY_PPD = 94;      // Ashraf, Chapiro, Mantiuk, Nature Communications 2025: 정면·흑백 평균 94 PPD
export const MAX_CY_PER_PX = 1 / 3; // 화면 표시 한계: 장치 픽셀당 1/3 주기까지만 그림 (계단·앨리어싱 방지)

const DEG = Math.PI / 180;

/** 시청 거리 d(mm)에서 화면 1°에 들어가는 장치 픽셀 수 */
export function ppdOfScreen(distMm, dpxPerMm) {
  return 2 * distMm * Math.tan(0.5 * DEG) * dpxPerMm;
}

/** 이 화면·거리에서 그릴 수 있는 최고 공간주파수 (cycles/degree) */
export function maxCpd(distMm, dpxPerMm) {
  return MAX_CY_PER_PX * ppdOfScreen(distMm, dpxPerMm);
}

/** 목표 cpd를 그리려면 필요한 최소 거리(mm) */
export function minDistanceMm(targetCpd, dpxPerMm) {
  return targetCpd / (MAX_CY_PER_PX * 2 * Math.tan(0.5 * DEG) * dpxPerMm);
}

/**
 * 빠른 계단법 + 최대우도 추정 (20~30문제)
 * - 문제 배치: 처음엔 맞힐 때마다 크게 올라가다(×1.5), 첫 오답부터 2-down-1-up(×1.25)
 *   (2-down-1-up은 약 70.7% 지점 근처에 문제를 모음 — Levitt 1971, JASA)
 * - 결과: 모든 응답으로 심리측정함수 p(f) = 0.5 + (0.5−λ)·exp(−(f/α)^β) 를 최대우도로 맞춘 뒤
 *   정답률 79.4%가 되는 주파수를 임계값으로 보고 (β=3.5, λ=0.02 고정, α만 격자 탐색)
 * - 종료: 반전 6번 이상 & 24문제 이상이면 끝, 최대 30문제. 화면 한계에서 계속 맞히면 일찍 끝
 */
export const PSY_BETA = 3.5, PSY_LAPSE = 0.02, PSY_TARGET = 0.794;
export function pCorrect(f, alpha, beta = PSY_BETA, lapse = PSY_LAPSE) {
  return 0.5 + (0.5 - lapse) * Math.exp(-Math.pow(f / alpha, beta));
}
export function fitThreshold(trials, { beta = PSY_BETA, lapse = PSY_LAPSE, target = PSY_TARGET, lo = 0.5, hi = 200 } = {}) {
  let best = null, bestLL = -Infinity;
  for (let la = Math.log(lo); la <= Math.log(hi); la += 0.005) {
    const a = Math.exp(la);
    let ll = 0;
    for (const t of trials) {
      const p = Math.min(1 - 1e-9, Math.max(1e-9, pCorrect(t.f, a, beta, lapse)));
      ll += t.correct ? Math.log(p) : Math.log(1 - p);
    }
    if (ll > bestLL) { bestLL = ll; best = a; }
  }
  // p = target 이 되는 f: exp(−(f/α)^β) = (target−0.5)/(0.5−λ)
  return best * Math.pow(-Math.log((target - 0.5) / (0.5 - lapse)), 1 / beta);
}
export class Staircase {
  constructor({ start = 8, min = 1, max = 60, bigStep = 1.5, step = 1.25, minTrials = 24, maxTrials = 30, reversalsToStop = 6 } = {}) {
    Object.assign(this, { f: start, min, max, bigStep, step, minTrials, maxTrials, reversalsToStop });
    this.phase = 'fast';
    this.streak = 0;
    this.lastDir = 0;
    this.reversals = [];
    this.trials = [];
    this.ceilingHits = 0;
  }
  get done() {
    const n = this.trials.length;
    return n >= this.maxTrials || (n >= this.minTrials && this.reversals.length >= this.reversalsToStop) || this.ceilingHits >= 4;
  }
  _move(dir) {
    if (this.lastDir !== 0 && dir !== this.lastDir) this.reversals.push(this.f);
    this.lastDir = dir;
    const s = this.phase === 'fast' ? this.bigStep : this.step;
    if (dir > 0 && this.f >= this.max) this.ceilingHits++;
    this.f = Math.min(this.max, Math.max(this.min, dir > 0 ? this.f * s : this.f / s));
  }
  respond(correct) {
    this.trials.push({ f: this.f, correct });
    if (this.phase === 'fast') {
      if (correct) this._move(+1);
      else { this.phase = 'fine'; this.streak = 0; this._move(-1); }
      return;
    }
    if (correct) {
      this.streak++;
      if (this.streak >= 2) { this.streak = 0; this._move(+1); }
    } else {
      this.streak = 0;
      this._move(-1);
    }
  }
  /** 모든 응답 최대우도 → 79.4% 지점 (화면 한계를 넘지 않게 자름) */
  threshold() {
    return Math.min(this.max, fitThreshold(this.trials));
  }
  /** 진행률(0~1): 문제 수 기준 */
  progress() {
    return Math.min(1, this.trials.length / (this.reversals.length >= this.reversalsToStop ? this.minTrials : this.maxTrials));
  }
  hitCeiling() { return this.ceilingHits >= 2; }
}

/** 16:9 화면 대각선(인치) → 가로 길이(mm) */
export function widthMmFromDiag(diagInch, ar = 16 / 9) {
  return diagInch * 25.4 * ar / Math.sqrt(ar * ar + 1);
}

export const RES = [
  { name: 'FHD', label: '풀HD(1080p)', h: 1920 },
  { name: '4K', label: '4K', h: 3840 },
  { name: '8K', label: '8K', h: 7680 },
];

/**
 * TV 판정: 각 해상도의 PPD와, 내 눈 한계(PPD)를 넘는 첫 해상도
 * @returns { rows:[{name,label,ppd,enough}], needed: 첫 '충분' 해상도 또는 null }
 */
export function judgeTv(diagInch, distM, eyePpd) {
  const w = widthMmFromDiag(diagInch);
  const rows = RES.map(r => {
    const pitch = w / r.h; // mm/px
    const ppd = 2 * distM * 1000 * Math.tan(0.5 * DEG) / pitch;
    return { ...r, ppd, enough: ppd >= eyePpd };
  });
  return { rows, needed: rows.find(r => r.enough) || null };
}

/** 폰: 거리 distCm에서 이 눈이 구분할 수 있는 최대 ppi (그 이상은 의미 없음) */
export function phonePpiLimit(eyePpd, distCm = 30) {
  const mmPerDeg = 2 * distCm * 10 * Math.tan(0.5 * DEG);
  return eyePpd / mmPerDeg * 25.4;
}

/** 대략적 소수 시력 환산: 30 cpd ≈ 1.0 (1분각 디테일). 의료 검사 아님 */
export function decimalAcuity(cpd) {
  return cpd / 30;
}

/** 이 TV에서 해상도 resName의 PPD가 내 눈 PPD와 같아지는 거리(m). 이보다 멀면 그 해상도의 픽셀은 안 보임 */
export function blendDistM(diagInch, eyePpd, resName = '4K') {
  const r = RES.find(x => x.name === resName);
  const pitch = widthMmFromDiag(diagInch) / r.h;
  return eyePpd * pitch / (2 * Math.tan(0.5 * DEG)) / 1000;
}
