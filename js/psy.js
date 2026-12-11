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
 * 3-down-1-up 계단법 (Levitt 1971, JASA: 약 79.4% 정답 수준으로 수렴)
 * 주파수를 로그 단위로 조절. 처음엔 1-down으로 빠르게 올라가다 첫 오답부터 3-down-1-up.
 * 정답 → 더 어렵게(주파수 ↑), 오답 → 쉽게(주파수 ↓)
 */
export class Staircase {
  constructor({ start = 8, min = 2, max = 60, bigStep = 1.5, step = 1.2, reversalsToStop = 8, useLast = 6, maxTrials = 60 } = {}) {
    Object.assign(this, { f: start, min, max, bigStep, step, reversalsToStop, useLast, maxTrials });
    this.phase = 'fast';
    this.streak = 0;
    this.lastDir = 0;            // +1 올라감, -1 내려감
    this.reversals = [];
    this.trials = [];
    this.ceilingHits = 0;
  }
  get done() {
    return this.reversals.length >= this.reversalsToStop || this.trials.length >= this.maxTrials || this.ceilingHits >= 4;
  }
  _move(dir) {
    if (this.lastDir !== 0 && dir !== this.lastDir) this.reversals.push(this.f);
    this.lastDir = dir;
    const s = this.phase === 'fast' ? this.bigStep : this.step;
    const nf = dir > 0 ? this.f * s : this.f / s;
    if (dir > 0 && this.f >= this.max) this.ceilingHits++;
    this.f = Math.min(this.max, Math.max(this.min, nf));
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
      if (this.streak >= 3) { this.streak = 0; this._move(+1); }
    } else {
      this.streak = 0;
      this._move(-1);
    }
  }
  /** 마지막 useLast개 반전점의 기하평균 (반전이 부족하면 최근 시행 평균으로 대체) */
  threshold() {
    const r = this.reversals.slice(-this.useLast);
    if (r.length >= 2) return Math.exp(r.reduce((s, v) => s + Math.log(v), 0) / r.length);
    const t = this.trials.slice(-6).map(x => x.f);
    return Math.exp(t.reduce((s, v) => s + Math.log(v), 0) / t.length);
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
