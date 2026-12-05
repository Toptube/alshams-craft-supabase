import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  Send,
  AlertCircle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { playSuccessSound } from '../../lib/sounds';

interface WhatsAppFreeAlertConfigCardProps {
  botToken: string;
  chatId: string;
  telegramConnected?: boolean;
  onChangeTelegram: (nextToken: string, nextChatId: string) => void;
  onAutoSaveTelegram?: (nextToken: string, nextChatId: string) => Promise<void> | void;
  brandName?: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export const WhatsAppFreeAlertConfigCard: React.FC<WhatsAppFreeAlertConfigCardProps> = ({
  botToken,
  chatId,
  telegramConnected,
  onChangeTelegram,
  onAutoSaveTelegram,
  brandName,
  title = 'بوت إشعارات الطلبات الفوري (تيليجرام الرسمي — مجاني 100% للأبد)',
  subtitle = 'استقبل إشعاراً فورياً بكل طلب جديد بكامل الفاتورة وصور المنتجات، ومعه زر مباشر لإرسال تأكيد الطلب للعميل على واتساب.',
  compact = false,
}) => {
  const cleanToken = String(botToken || '').trim();
  const cleanChatId = String(chatId || '').trim();
  const [verifiedLive, setVerifiedLive] = useState<boolean>(() => Boolean(telegramConnected));
  useEffect(() => {
    if (telegramConnected !== undefined) {
      setVerifiedLive(Boolean(telegramConnected));
    }
  }, [telegramConnected]);

  // Only show green "تم التفعيل" badge when verified by a live test (or explicitly marked connected in cloud after a test)
  const isActivated = Boolean(
    cleanChatId && (verifiedLive || (telegramConnected === undefined && cleanToken && cleanToken.includes(':')))
  );
  const needsVerificationTest = Boolean(cleanToken && cleanChatId && !isActivated);

  // Open automatically when not activated yet; collapsed automatically once activated to save space
  const [isExpanded, setIsExpanded] = useState<boolean>(() => !isActivated);
  const userToggledRef = useRef(false);
  const collapseTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  const [testing, setTesting] = useState(false);
  const [awaitingStart, setAwaitingStart] = useState(false);
  const [savingAuto, setSavingAuto] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    waiting?: boolean;
    msg: string;
    botLink?: string;
  } | null>(null);

  // If credentials hydrate asynchronously from cloud and user hasn't manually toggled, auto-collapse cleanly
  useEffect(() => {
    if (isActivated && !userToggledRef.current && !testing && !awaitingStart) {
      setIsExpanded(false);
    }
  }, [isActivated, testing, awaitingStart]);

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
    };
  }, []);

  const handleToggle = () => {
    userToggledRef.current = true;
    setIsExpanded((prev) => !prev);
  };

  const runDetectAndTest = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = Boolean(opts?.silent);
      if (inFlightRef.current) return;
      if (!cleanToken || !cleanToken.includes(':')) {
        if (!silent) {
          setTestFeedback({
            ok: false,
            msg: 'يرجى لصق رمز البوت (Bot Token) الصحيح من @BotFather أولاً (مثل: 123456789:AAF...)، أو اضغط Start في بوت المنصة لو عندك Chat ID.',
          });
        }
        return;
      }

      inFlightRef.current = true;
      if (!silent) {
        setTestFeedback(null);
        setTesting(true);
      }
      try {
        const res = await fetch('/api/alerts/telegram/detect-and-test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            botToken: cleanToken,
            chatId: cleanChatId || undefined,
            brandName: brandName || 'منظومة الشمساوية',
          }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok) {
          const resolvedChatId = String(data.chatId || cleanChatId || '').trim();
          setAwaitingStart(false);
          setVerifiedLive(true);
          onChangeTelegram(cleanToken, resolvedChatId);
          playSuccessSound();

          // Immediately persist to cloud so the store receives real orders right away without forgetting to click Save!
          let autoSaved = false;
          if (onAutoSaveTelegram && resolvedChatId) {
            setSavingAuto(true);
            try {
              await Promise.resolve(onAutoSaveTelegram(cleanToken, resolvedChatId));
              autoSaved = true;
            } catch {
              autoSaved = false;
            } finally {
              setSavingAuto(false);
            }
          }

          setTestFeedback({
            ok: true,
            msg: autoSaved
              ? `تم التفعيل والربط وحفظ الإعدادات سحابياً بنجاح وإرسال رسالة تجريبية على تيليجرام الآن! (رقم المحادثة: ${resolvedChatId}) 🎉`
              : `تم التفعيل والربط بنجاح وإرسال رسالة تجريبية على تيليجرام الآن! (رقم المحادثة: ${resolvedChatId}) — اضغط «حفظ» لحفظ باقي تعديلاتك.`,
          });

          if (collapseTimerRef.current !== null) {
            window.clearTimeout(collapseTimerRef.current);
          }
          collapseTimerRef.current = window.setTimeout(() => {
            userToggledRef.current = false;
            setIsExpanded(false);
          }, 2400);
        } else {
          setVerifiedLive(false);
          const hasBotUsername = Boolean(data?.botUsername);
          if (hasBotUsername) {
            setAwaitingStart(true);
            setTestFeedback({
              ok: false,
              waiting: true,
              msg:
                data?.error ||
                `تم التحقق من البوت (@${data.botUsername}) بنجاح! لازم تفتح البوت وتضغط Start الأول — وبمجرد عودتك هنا سيتم التفعيل تلقائياً فوراً.`,
              botLink: `https://t.me/${data.botUsername}`,
            });
          } else if (!silent) {
            setAwaitingStart(false);
            setTestFeedback({
              ok: false,
              msg:
                data?.error ||
                'تعذر الإرسال حالياً. تأكد إنك فتحت البوت وضغطت Start الأول، وإن رمز Bot Token صحيح.',
            });
          }
        }
      } catch {
        if (!silent) {
          setTestFeedback({
            ok: false,
            msg: 'تعذر الاتصال بالخادم حالياً، يرجى المحاولة مرة أخرى.',
          });
        }
      } finally {
        inFlightRef.current = false;
        if (!silent) setTesting(false);
      }
    },
    [brandName, cleanChatId, cleanToken, onAutoSaveTelegram, onChangeTelegram]
  );

  // Instant zero-refresh auto-detection as soon as user clicks Start in Telegram and returns to the browser tab!
  useEffect(() => {
    if (!awaitingStart || isActivated || !cleanToken) return;

    const triggerSilentCheck = () => {
      if (document.visibilityState === 'visible') {
        runDetectAndTest({ silent: true });
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentCheck();
      }
    };

    window.addEventListener('focus', triggerSilentCheck);
    document.addEventListener('visibilitychange', handleVisibility);

    let attempts = 0;
    const pollId = window.setInterval(() => {
      attempts += 1;
      if (attempts > 36) {
        window.clearInterval(pollId);
        return;
      }
      if (document.visibilityState === 'visible') {
        runDetectAndTest({ silent: true });
      }
    }, 3500);

    return () => {
      window.removeEventListener('focus', triggerSilentCheck);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(pollId);
    };
  }, [awaitingStart, isActivated, cleanToken, runDetectAndTest]);

  const handleDetectAndTest = () => {
    runDetectAndTest({ silent: false });
  };

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border transition-colors ${
        isActivated
          ? 'border-emerald-500/40 bg-emerald-50/55 dark:bg-emerald-950/20'
          : 'border-sky-500/35 bg-sky-50/75 dark:bg-sky-950/25'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      {/* Collapsible Header Bar */}
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isExpanded}
        className="w-full flex items-center justify-between gap-2.5 text-right cursor-pointer group"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl text-white flex items-center justify-center shrink-0 shadow-sm ${
              isActivated ? 'bg-emerald-600' : 'bg-sky-600'
            }`}
          >
            {isActivated ? <CheckCircle2 className="w-4 h-4" /> : <BellRing className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex flex-wrap items-center gap-1.5">
              <span>{title}</span>
              {isActivated ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black">
                  <CheckCircle2 className="w-3 h-3" />
                  تم التفعيل بنجاح
                </span>
              ) : awaitingStart ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-900 dark:text-amber-200 text-[10px] font-black">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  بانتظار ضغط Start في تيليجرام...
                </span>
              ) : needsVerificationTest ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-900 dark:text-amber-200 text-[10px] font-black">
                  يحتاج اختبار إرسال للتأكيد
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-600/15 text-sky-800 dark:text-sky-200 text-[10px] font-black">
                  غير مُفعّل بعد
                </span>
              )}
            </h4>
            {!isExpanded && isActivated ? (
              <p className="text-[11px] font-bold text-emerald-800/80 dark:text-emerald-300/85 mt-0.5">
                البوت يعمل ويستقبل الطلبات تلقائياً — اضغط هنا للفتح أو إجراء تجربة إرسال.
              </p>
            ) : (
              <p className="text-[11px] font-medium text-sky-900/80 dark:text-sky-200/80 leading-relaxed mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <span
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
            isActivated
              ? 'border-emerald-500/35 bg-white/80 dark:bg-[#0D162E]/80 text-emerald-700 dark:text-emerald-300'
              : 'border-sky-500/35 bg-white/80 dark:bg-[#0D162E]/80 text-sky-700 dark:text-sky-300'
          }`}
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {/* Compact inline success feedback if collapsed immediately after testing */}
      {!isExpanded && testFeedback?.ok && (
        <div className="mt-2.5 p-2.5 rounded-xl bg-emerald-100/90 dark:bg-emerald-900/40 border border-emerald-400 text-emerald-900 dark:text-emerald-200 text-[11px] font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{testFeedback.msg}</span>
        </div>
      )}

      {/* Collapsible Body */}
      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-sky-500/20 dark:border-sky-400/15 space-y-3">
          {/* Step 1: Clear 2-option setup guide */}
          <div className="rounded-xl bg-white/90 dark:bg-[#0D162E]/90 border border-sky-500/25 p-3 space-y-2 text-[11px]">
            <p className="font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-600" />
              <span>كيف تستقبل الطلبات على تيليجرام؟ (خياران مجانيان 100%):</span>
            </p>
            <div className="space-y-1.5 text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
              <p className="font-bold text-sky-900 dark:text-sky-200">
                الخيار 1 (الأفضل — بوت باسم متجرك في 30 ثانية):
              </p>
              <ol className="list-decimal list-inside space-y-1 pr-1">
                <li>
                  افتح{' '}
                  <a
                    href="https://t.me/BotFather"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-black text-sky-700 dark:text-sky-300 underline inline-flex items-center gap-0.5"
                  >
                    <span>@BotFather</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>{' '}
                  وابعت <code className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/50 font-mono font-bold">/newbot</code> واختر اسماً لبوتك، وانسخ رمز <strong>Bot Token</strong>.
                </li>
                <li>
                  افتح رابط بوتك الجديد واضغط <strong>Start / بدء</strong> (لازم تضغط Start الأول عشان يقدر يبعتلك).
                </li>
                <li>
                  الصق الرمز بالأسفل واضغط <strong>«ربط تلقائي واختبار الإرسال الآن»</strong>.
                </li>
              </ol>
              <p className="pt-1 border-t border-sky-500/15 text-[10.5px] text-slate-600 dark:text-slate-300">
                <strong>الخيار 2 (سريع بدون إنشاء بوت):</strong> افتح بوت المنصة العام واضغط <strong>Start</strong> ثم ضع رقم محادثتك (Chat ID) فقط — وستصلك الإشعارات فوراً بعد اختبار الإرسال.
              </p>
            </div>
          </div>

          {/* Step 2: Token + Auto-detected Chat ID + Test */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-black text-sky-950 dark:text-sky-200 mb-1">
                  رمز البوت (Bot Token من @BotFather)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={botToken}
                  onChange={(e) => {
                    onChangeTelegram(e.target.value.trim(), chatId);
                    setAwaitingStart(false);
                    if (testFeedback) setTestFeedback(null);
                  }}
                  placeholder="1234567890:AAFxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D162E] border border-sky-500/35 text-xs font-mono font-bold text-[#0C1427] dark:text-[#F7F3EA] text-left focus:outline-none focus:border-sky-600"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-sky-950 dark:text-sky-200 mb-1">
                  رقم المحادثة (يُكتشف تلقائياً)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={chatId}
                  onChange={(e) => {
                    onChangeTelegram(botToken, e.target.value.replace(/[^\d-]/g, ''));
                    if (testFeedback) setTestFeedback(null);
                  }}
                  placeholder="تلقائي عند الربط"
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D162E] border border-sky-500/35 text-xs font-mono font-bold text-[#0C1427] dark:text-[#F7F3EA] text-left focus:outline-none focus:border-sky-600"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={testing || savingAuto}
              onClick={handleDetectAndTest}
              className="w-full sm:w-auto h-10 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm transition-colors"
            >
              {testing || savingAuto ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{savingAuto ? 'جاري حفظ الربط سحابياً...' : 'جاري الربط وإرسال رسالة تجريبية...'}</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>{isActivated ? 'إعادة اختبار الإرسال على تيليجرام' : 'ربط تلقائي واختبار الإرسال الآن'}</span>
                </>
              )}
            </button>

            {testFeedback && (
              <div
                className={`p-3 rounded-xl text-[11px] font-bold flex flex-col gap-2.5 border ${
                  testFeedback.ok
                    ? 'bg-emerald-100/90 dark:bg-emerald-900/40 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                    : testFeedback.waiting
                    ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-400/70 text-amber-950 dark:text-amber-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
                }`}
              >
                <div className="flex items-start gap-2">
                  {testFeedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  ) : testFeedback.waiting ? (
                    <Loader2 className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400 animate-spin" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  )}
                  <span>{testFeedback.msg}</span>
                </div>
                {testFeedback.botLink && (
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={testFeedback.botLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-black shadow-sm"
                    >
                      <span>افتح البوت واضغط Start الآن</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={handleDetectAndTest}
                      disabled={testing}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                      <span>ضغطت Start — تحقق الآن</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
