/**
 * نظام الصوتيات التفاعلية لمنظومة الشمساوية ERP
 * مولد نغمات برمجي متطور بالكامل باستخدام Web Audio API (بدون أي ملفات صوتية خارجية)
 * أصوات عالية ومميزة ومحسنة مع نغمات كليك تكتيكية حية وتنبيهات رنانة وتفاعلية وجذابة.
 */

// Global AudioContext singleton
let audioCtx: AudioContext | null = null;
let hasUserInteracted = false;
let lastPlayedSoundAt = 0;

// Audio & Vibration Preference Keys in localStorage
const SOUND_ENABLED_KEY = 'alshams_sound_enabled';
const SOUND_VOLUME_LEVEL_KEY = 'alshams_sound_volume_level'; // 'max' | 'normal' | 'soft'
const VIBRATION_ENABLED_KEY = 'alshams_vibration_enabled';

export type NotificationVolumeLevel = 'max' | 'normal' | 'soft';

export function getNotificationVolumeLevel(): NotificationVolumeLevel {
  try {
    const val = localStorage.getItem(SOUND_VOLUME_LEVEL_KEY);
    if (val === 'normal' || val === 'soft' || val === 'max') return val;
  } catch {}
  return 'max'; // الافتراضي: صوت عالٍ وواضح جداً لأصحاب المتاجر والورش
}

export function setNotificationVolumeLevel(level: NotificationVolumeLevel): void {
  try {
    localStorage.setItem(SOUND_VOLUME_LEVEL_KEY, level);
  } catch {}
}

function getAlertVolumeMultiplier(): number {
  const lvl = getNotificationVolumeLevel();
  if (lvl === 'soft') return 0.55;
  if (lvl === 'normal') return 0.8;
  return 1.0; // max — loud & crisp
}

export function isVibrationEnabled(): boolean {
  try {
    const val = localStorage.getItem(VIBRATION_ENABLED_KEY);
    return val !== 'false';
  } catch {
    return true;
  }
}

export function setVibrationEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(VIBRATION_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {}
}

/**
 * اهتزاز قوي ومميز للهواتف (أوردرات / تنبيهات عاجلة / رسائل / نجاح)
 */
export function triggerStrongVibration(
  kind: 'order' | 'urgent' | 'message' | 'success' | 'tap' = 'urgent'
): void {
  if (!isVibrationEnabled()) return;
  try {
    if (typeof window !== 'undefined' && 'navigator' in window && typeof navigator.vibrate === 'function') {
      const patterns: Record<typeof kind, number | number[]> = {
        order: [420, 120, 420, 120, 620],
        urgent: [320, 110, 320, 110, 420],
        message: [220, 90, 220],
        success: [70, 50, 120],
        tap: 18,
      };
      navigator.vibrate(patterns[kind]);
    }
  } catch {}
}

function markSoundPlayed() {
  if (typeof performance !== 'undefined') {
    lastPlayedSoundAt = performance.now();
  } else {
    lastPlayedSoundAt = Date.now();
  }
}

function getNowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * فحص هل الصوت مفعل في إعدادات المستخدم
 */
export function isSoundEnabled(): boolean {
  try {
    const val = localStorage.getItem(SOUND_ENABLED_KEY);
    return val !== 'false';
  } catch {
    return true;
  }
}

/**
 * تفعيل أو كتم الصوت وحفظ الاختيار في localStorage
 */
export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch (err) {
    console.warn('Could not save sound preference to localStorage:', err);
  }
}

/**
 * تبديل حالة الصوت بين التشغيل والكتم
 */
export function toggleSound(): boolean {
  const current = isSoundEnabled();
  const next = !current;
  setSoundEnabled(next);
  if (next) {
    playSuccessSound();
  }
  return next;
}

let masterInputGain: GainNode | null = null;
let masterLimiter: DynamicsCompressorNode | null = null;

/**
 * فتح وتنشيط محرك الصوت وقنوات HTMLAudio فوراً عند أول تفاعل (ضروري جداً لصوت الإشعارات العالي على الموبايل)
 */
export function unlockAudioEngine(): void {
  hasUserInteracted = true;
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass && !audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  } catch {}
  primeMobileAudioElements();
}

/**
 * تسجيل أول تفاعل للمستخدم لفتح سياق الصوت (AudioContext) وقنوات <audio> وفق سياسات الأمان بالمتصفحات
 */
function initUserInteractionListener() {
  if (typeof window === 'undefined') return;

  const handleFirstInteraction = () => {
    unlockAudioEngine();
    window.removeEventListener('pointerdown', handleFirstInteraction);
    window.removeEventListener('keydown', handleFirstInteraction);
    window.removeEventListener('touchstart', handleFirstInteraction);
  };

  window.addEventListener('pointerdown', handleFirstInteraction, { once: true, passive: true });
  window.addEventListener('keydown', handleFirstInteraction, { once: true, passive: true });
  window.addEventListener('touchstart', handleFirstInteraction, { once: true, passive: true });
}

/**
 * الحصول على سياق الصوت وضمان استئنافه بأمان مع مضخم صوت + محدد ذروة (Loud & Crisp, Zero Clipping)
 */
function getAudioContext(allowBeforeInteraction = false): AudioContext | null {
  if (typeof window === 'undefined') return null;

  if (!hasUserInteracted && !allowBeforeInteraction) return null;

  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }

    if (audioCtx && !masterInputGain && typeof audioCtx.createGain === 'function') {
      masterInputGain = audioCtx.createGain();
      masterInputGain.gain.setValueAtTime(1.75, audioCtx.currentTime);
      if (typeof audioCtx.createDynamicsCompressor === 'function') {
        masterLimiter = audioCtx.createDynamicsCompressor();
        masterLimiter.threshold.setValueAtTime(-1.5, audioCtx.currentTime);
        masterLimiter.knee.setValueAtTime(4, audioCtx.currentTime);
        masterLimiter.ratio.setValueAtTime(12, audioCtx.currentTime);
        masterLimiter.attack.setValueAtTime(0.002, audioCtx.currentTime);
        masterLimiter.release.setValueAtTime(0.1, audioCtx.currentTime);
        masterInputGain.connect(masterLimiter);
        masterLimiter.connect(audioCtx.destination);
      } else {
        masterInputGain.connect(audioCtx.destination);
      }
    }

    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    return audioCtx;
  } catch (err) {
    console.warn('AudioContext not supported or blocked:', err);
    return null;
  }
}

/**
 * تشغيل دالة صوتية بعد ضمان أن AudioContext في حالة running (لتجنب صمت الإشعارات في الخلفية)
 */
function runWithActiveAudioContext(fn: (ctx: AudioContext) => void, allowBeforeInteraction = true): void {
  const ctx = getAudioContext(allowBeforeInteraction);
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        try {
          fn(ctx);
        } catch {}
      })
      .catch(() => {});
  } else {
    try {
      fn(ctx);
    } catch {}
  }
}

/**
 * دالة مساعدة لتشغيل نغمة بمغلف صوتي دقيق ومعالج صوت قوي بدون تشويش
 */
function playTone(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
  peakGain: number = 0.12,
  type: OscillatorType = 'sine'
) {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(Math.min(0.95, Math.max(0.001, peakGain)), startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(masterInputGain || ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration);
  } catch {
    // كتم الأخطاء لضمان استقرار التطبيق
  }
}

/**
 * مولّد ملفات WAV عالية الصوت ومضبوطة لسماعات الموبايل مع تهيئة مسبقة (Pre-unlocked <audio>)
 * يعمل بقوة صوت 100% حتى مع التنبيهات اللحظية الواردة من الخلفية!
 */
type LoudAlertPreset = 'order' | 'urgent' | 'chime';
const cachedWavUrls: Partial<Record<LoudAlertPreset, string>> = {};
const pooledAudioEls: Partial<Record<LoudAlertPreset, HTMLAudioElement>> = {};
let audioPoolPrimed = false;

function buildLoudBellWavUrl(preset: LoudAlertPreset): string | null {
  if (typeof window === 'undefined' || typeof URL === 'undefined') return null;
  if (cachedWavUrls[preset]) return cachedWavUrls[preset]!;
  try {
    const sampleRate = 22050;
    const durationSec = preset === 'order' ? 1.35 : preset === 'urgent' ? 1.05 : 0.78;
    const numSamples = Math.floor(sampleRate * durationSec);
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (offset: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    const notes =
      preset === 'order'
        ? [
            // جرس كاشير وطلب جديد رنّان مزدوج (واضح جداً على سماعة الموبايل)
            { f: 1046.5, start: 0.0, dur: 0.24 },
            { f: 1318.5, start: 0.12, dur: 0.24 },
            { f: 1567.98, start: 0.24, dur: 0.28 },
            { f: 2093.0, start: 0.36, dur: 0.38 },
            { f: 1567.98, start: 0.76, dur: 0.22 },
            { f: 2093.0, start: 0.88, dur: 0.44 },
          ]
        : preset === 'urgent'
        ? [
            // رنين بريد وتنبيه عاجل مزدوج وعالي
            { f: 1174.66, start: 0.0, dur: 0.22 },
            { f: 1567.98, start: 0.13, dur: 0.28 },
            { f: 1174.66, start: 0.48, dur: 0.22 },
            { f: 1760.0, start: 0.61, dur: 0.40 },
          ]
        : [
            // جرس إشعار كريستالي واضح وقوي
            { f: 1046.5, start: 0.0, dur: 0.22 },
            { f: 1318.5, start: 0.12, dur: 0.24 },
            { f: 1760.0, start: 0.25, dur: 0.46 },
          ];

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (const n of notes) {
        if (t >= n.start && t <= n.start + n.dur) {
          const lt = t - n.start;
          const env = Math.min(1, lt / 0.005) * Math.exp(-lt * 3.4);
          // Rich multi-harmonic bell spectrum (cuts right through ambient noise on mobile speakers)
          const h1 = Math.sin(2 * Math.PI * n.f * lt);
          const h2 = Math.sin(2 * Math.PI * n.f * 2 * lt);
          const h3 = Math.sin(2 * Math.PI * n.f * 3 * lt);
          sample += (h1 * 0.58 + h2 * 0.28 + h3 * 0.14) * env;
        }
      }
      // Soft-clip saturation at 0.98 for maximum perceived loudness without harsh distortion
      const boosted = Math.tanh(sample * 1.45) * 0.98;
      view.setInt16(44 + i * 2, Math.round(boosted * 32767), true);
    }

    const blob = new Blob([buffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    cachedWavUrls[preset] = url;
    return url;
  } catch {
    return null;
  }
}

function getPooledAudioElement(preset: LoudAlertPreset): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!pooledAudioEls[preset]) {
    const url = buildLoudBellWavUrl(preset);
    if (!url) return null;
    try {
      const el = new Audio(url);
      el.preload = 'auto';
      pooledAudioEls[preset] = el;
    } catch {
      return null;
    }
  }
  return pooledAudioEls[preset] || null;
}

function primeMobileAudioElements(): void {
  if (audioPoolPrimed || typeof window === 'undefined' || typeof Audio === 'undefined') return;
  audioPoolPrimed = true;
  const presets: LoudAlertPreset[] = ['order', 'urgent', 'chime'];
  for (const preset of presets) {
    const el = getPooledAudioElement(preset);
    if (!el) continue;
    try {
      el.muted = true;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          try {
            el.pause();
            el.currentTime = 0;
            el.muted = false;
          } catch {}
        }).catch(() => {
          el.muted = false;
        });
      } else {
        el.pause();
        el.currentTime = 0;
        el.muted = false;
      }
    } catch {
      el.muted = false;
    }
  }
}

function playPooledLoudBell(preset: LoudAlertPreset, vol: number): boolean {
  const el = getPooledAudioElement(preset);
  if (!el) return false;
  try {
    el.muted = false;
    el.pause();
    el.currentTime = 0;
    el.volume = Math.min(1, Math.max(0.55, vol));
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * اهتزاز لمسي خفيف للهواتف الذكية (Tactile Haptic Feedback)
 */
export function triggerHaptic(durationMs: number = 15): void {
  try {
    if (typeof window !== 'undefined' && 'navigator' in window && 'vibrate' in navigator) {
      navigator.vibrate(durationMs);
    }
  } catch {}
}

/**
 * صوت نقر خفيف جداً وغير مزعج لجميع الأزرار (Soft UI Tactile Micro-Click):
 * يعطي إحساساً دافئاً باستجابة الزر المجسم بدون أي حدة أو إزعاج للأذن
 */
export function playSoftMicroClickSound(): void {
  if (!isSoundEnabled()) return;
  hasUserInteracted = true;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.024);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.042, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.028);
    markSoundPlayed();
  } catch {}
}

/**
 * محرك التفاعل الحركي والصوتي الموحد لكافة أزرار منظومة الشمساوية:
 * يضيف ومضة لونية برتقالية دافئة (.alshams-btn-pressed) ويُشغل نقرة ناعمة غير مزعجة
 */
let globalFeedbackInitialized = false;
const pressedTimers = new WeakMap<Element, number>();

function findTactileElement(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest(
    'button, [role="button"], input[type="submit"], input[type="button"], a[class*="rounded-"][class*="bg-"], a[class*="rounded-"][class*="border"]'
  );
  if (!(el instanceof HTMLElement)) return null;
  if (
    (el as HTMLButtonElement).disabled ||
    el.getAttribute('aria-disabled') === 'true' ||
    el.dataset.flat === 'true' ||
    el.classList.contains('no-3d')
  ) {
    return null;
  }
  return el;
}

function flashButtonPressed(el: HTMLElement) {
  const prevTimer = pressedTimers.get(el);
  if (prevTimer) {
    window.clearTimeout(prevTimer);
  }
  el.classList.add('alshams-btn-pressed');
  const timer = window.setTimeout(() => {
    el.classList.remove('alshams-btn-pressed');
    pressedTimers.delete(el);
  }, 240);
  pressedTimers.set(el, timer);
}

export function initGlobalButtonFeedback(): void {
  if (typeof window === 'undefined' || globalFeedbackInitialized) return;
  globalFeedbackInitialized = true;

  window.addEventListener(
    'pointerdown',
    (e) => {
      hasUserInteracted = true;
      const el = findTactileElement(e.target);
      if (el) {
        flashButtonPressed(el);
      }
    },
    { passive: true, capture: true }
  );

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      hasUserInteracted = true;
      const el = findTactileElement(e.target);
      if (el) {
        flashButtonPressed(el);
      }
    },
    { passive: true, capture: true }
  );

  window.addEventListener(
    'click',
    (e) => {
      const el = findTactileElement(e.target);
      if (!el || el.dataset.silent === 'true') return;
      const clickAt = getNowMs();
      flashButtonPressed(el);
      triggerHaptic(6);
      queueMicrotask(() => {
        if (lastPlayedSoundAt < clickAt - 10 && getNowMs() - lastPlayedSoundAt > 90) {
          playSoftMicroClickSound();
        }
      });
    },
    { passive: true }
  );
}

if (typeof window !== 'undefined') {
  initUserInteractionListener();
  initGlobalButtonFeedback();
}

/**
 * صوت نقر ميكانيكي ناعم (Soft Mechanical Click / Tap):
 * نقرة فيزيائية مريحة وممتعة عند لمس الأزرار والتفاعل مع الواجهة
 */
export function playTapSound(): void {
  markSoundPlayed();
  triggerHaptic(12);
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.025);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.03);
  } catch {}
}

/**
 * نغمة لطيفة لإضافة المنتج للسلة (Add To Cart Chime):
 * نغمة إنجاز خفيفة ثنائية النبرة مع كليك لمسي
 */
export function playAddToCartSound(): void {
  markSoundPlayed();
  triggerHaptic(20);
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    playTone(ctx, 880.0, now, 0.12, 0.12, 'sine');
    playTone(ctx, 1318.5, now + 0.07, 0.22, 0.14, 'triangle');
  } catch {}
}

/**
 * 1. صوت الضغط على الأزرار (Tactile Click Tone):
 * نغمة كليك حيوية، نقية وسريعة تُعطي إحساساً فيزيائياً فخماً وملموساً عند الضغط
 */
export function playButtonClickSound(): void {
  markSoundPlayed();
  triggerHaptic(15);
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.04);
  } catch {}
}

/**
 * 2. صوت التنقل بين التابات (Tab Switch / Filter Tone):
 * نقرة أنعم وأعلى نبرة للانتقال بين أقسام الإشعارات
 */
export function playTabSwitchSound(): void {
  markSoundPlayed();
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.03);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.045);
  } catch {}
}

/**
 * 3. رنين الإشعارات العالي والمميز (Loud Vibrant Notification Chime + Vibration):
 * لحن جرس كريستالي عالٍ وواضح جداً على سماعة الموبايل مع اهتزاز فوري
 */
export function playNotificationChimeSound(): void {
  markSoundPlayed();
  triggerStrongVibration('message');
  if (!isSoundEnabled()) return;
  const vol = getAlertVolumeMultiplier();

  playPooledLoudBell('chime', vol);

  runWithActiveAudioContext((ctx) => {
    const now = ctx.currentTime;
    playTone(ctx, 1046.5, now + 0.00, 0.24, 0.78 * vol, 'triangle');
    playTone(ctx, 1318.5, now + 0.10, 0.28, 0.85 * vol, 'triangle');
    playTone(ctx, 1760.0, now + 0.20, 0.46, 0.92 * vol, 'sine');
  });
}

/**
 * 3b. جرس الأوردر الجديد العالي جداً (New Store Order Alarm + Triple Strong Vibration):
 * صوت كاشير وجرس متجر رنان ومبهج لا يمكن تفويته + اهتزاز ثلاثي قوي
 */
export function playNewOrderAlarmSound(): void {
  markSoundPlayed();
  triggerStrongVibration('order');
  if (!isSoundEnabled()) return;
  const vol = getAlertVolumeMultiplier();

  // 1. تشغيل WAV عالي الصوت ومُهيّأ مسبقاً عبر HTMLAudio (يعمل بقوة 100% على الموبايل)
  playPooledLoudBell('order', vol);

  // 2. طبقة WebAudio متزامنة عالية الوضوح مع نغمة متكررة مرتين لتنبيه صاحب المتجر فوراً
  runWithActiveAudioContext((ctx) => {
    const now = ctx.currentTime;
    playTone(ctx, 1046.5, now + 0.00, 0.20, 0.82 * vol, 'triangle');
    playTone(ctx, 1318.5, now + 0.10, 0.22, 0.88 * vol, 'triangle');
    playTone(ctx, 1567.98, now + 0.20, 0.28, 0.92 * vol, 'sawtooth');
    playTone(ctx, 2093.0, now + 0.30, 0.44, 0.95 * vol, 'triangle');
    // رنة ثانية مؤكدة
    playTone(ctx, 1567.98, now + 0.76, 0.20, 0.86 * vol, 'triangle');
    playTone(ctx, 2093.0, now + 0.88, 0.48, 0.95 * vol, 'sine');
  });
}

/**
 * 4. رنين الإشعارات العاجلة (Loud Urgent Alert Chime + Strong Vibration):
 * تنبيه مزدوج عاجل ونشط وعالي الصوت لمواعيد التسليم ونفاد الخامات
 */
export function playUrgentNotificationSound(): void {
  markSoundPlayed();
  triggerStrongVibration('urgent');
  if (!isSoundEnabled()) return;
  const vol = getAlertVolumeMultiplier();

  playPooledLoudBell('urgent', vol);

  runWithActiveAudioContext((ctx) => {
    const now = ctx.currentTime;
    playTone(ctx, 1174.66, now + 0.00, 0.18, 0.82 * vol, 'triangle');
    playTone(ctx, 1567.98, now + 0.11, 0.26, 0.90 * vol, 'triangle');
    playTone(ctx, 1174.66, now + 0.48, 0.18, 0.84 * vol, 'triangle');
    playTone(ctx, 1760.0, now + 0.60, 0.40, 0.94 * vol, 'sine');
  });
}

/**
 * 5. صوت التنبيه العام (Loud Alert Sound + Vibration):
 * رنين مزدوج قوي ومميز
 */
export function playAlertSound(): void {
  markSoundPlayed();
  triggerStrongVibration('message');
  if (!isSoundEnabled()) return;
  const vol = getAlertVolumeMultiplier();

  playPooledLoudBell('chime', vol);

  runWithActiveAudioContext((ctx) => {
    const now = ctx.currentTime;
    playTone(ctx, 1046.5, now + 0.00, 0.18, 0.76 * vol, 'triangle');
    playTone(ctx, 1318.5, now + 0.10, 0.30, 0.86 * vol, 'triangle');
    playTone(ctx, 1760.0, now + 0.22, 0.36, 0.88 * vol, 'sine');
  });
}

/**
 * 6. صوت الترحيب (Welcome Sound):
 * نغمة تصاعدية ثلاثية دافئة ومبهجة
 */
export function playWelcomeSound(): void {
  markSoundPlayed();
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playTone(ctx, 523.25, now + 0.00, 0.28, 0.12, 'sine');
  playTone(ctx, 659.25, now + 0.12, 0.32, 0.14, 'sine');
  playTone(ctx, 783.99, now + 0.25, 0.45, 0.16, 'triangle');
}

/**
 * 7. صوت النجاح (Success Sound):
 * نغمة إيجابية واضحة ومريحة تُعزف عند إتمام حفظ المنتج أو الفاتورة أو التصدير
 */
export function playSuccessSound(): void {
  markSoundPlayed();
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playTone(ctx, 587.33, now + 0.00, 0.18, 0.14, 'triangle');
  playTone(ctx, 880.00, now + 0.09, 0.35, 0.16, 'sine');
}

/**
 * نغمة إنجاز مهمة هادئة (Peaceful Task Completion Chime):
 * نغمة إنجاز هادئة ومبهجة تشجع الفنان عند إتمام مهمة يومية بتأثير شطب سلس
 */
export function playTaskDoneSound(): void {
  markSoundPlayed();
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // لحن رقيق مهدئ (F5 -> A5 -> C6)
  playTone(ctx, 698.46, now + 0.00, 0.16, 0.12, 'sine');
  playTone(ctx, 880.00, now + 0.08, 0.20, 0.14, 'sine');
  playTone(ctx, 1046.50, now + 0.16, 0.38, 0.16, 'triangle');
}

/**
 * 8. صوت الخطأ (Error Sound):
 * نغمة مزدوجة منخفضة ولطيفة
 */
export function playErrorSound(): void {
  markSoundPlayed();
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playTone(ctx, 280, now + 0.00, 0.12, 0.14, 'sine');
  playTone(ctx, 220, now + 0.10, 0.20, 0.13, 'sine');
}

/**
 * 9. صوت تقليب الصفحة / التنقل (Page Flip / Navigation Sound):
 */
export function playPageFlipSound(): void {
  markSoundPlayed();
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(450, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.06);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.07);
  } catch {}
}

/**
 * 10. نغمة إشعار وصول رسائل البريد والمراسلات (رنين مزدوج عالي الصوت + اهتزاز قوي):
 */
export function playPostaNotificationSound(): void {
  markSoundPlayed();
  triggerStrongVibration('urgent');
  if (!isSoundEnabled()) return;
  const vol = getAlertVolumeMultiplier();

  playPooledLoudBell('urgent', vol);

  runWithActiveAudioContext((ctx) => {
    const now = ctx.currentTime;
    playTone(ctx, 1174.66, now + 0.00, 0.20, 0.82 * vol, 'triangle');
    playTone(ctx, 1567.98, now + 0.12, 0.26, 0.90 * vol, 'triangle');
    playTone(ctx, 1174.66, now + 0.46, 0.20, 0.84 * vol, 'triangle');
    playTone(ctx, 1760.0, now + 0.58, 0.38, 0.94 * vol, 'sine');
  });
}

// Aliases for clear semantic usage
export const playClassicPhoneRingSound = playPostaNotificationSound;
export const playMessageNotificationSound = playPostaNotificationSound;


