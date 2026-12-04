import React, { useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Send,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

interface WhatsAppFreeAlertConfigCardProps {
  botToken: string;
  chatId: string;
  onChangeTelegram: (nextToken: string, nextChatId: string) => void;
  brandName?: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export const WhatsAppFreeAlertConfigCard: React.FC<WhatsAppFreeAlertConfigCardProps> = ({
  botToken,
  chatId,
  onChangeTelegram,
  brandName,
  title = 'بوت إشعارات الطلبات الفوري (تيليجرام الرسمي — مجاني 100% للأبد)',
  subtitle = 'استقبل إشعاراً فورياً بكل طلب جديد خلال ثانية واحدة وبشكل مجاني تماماً بدون حظر، ومعه زر مباشر لفتح محادثة العميل على واتساب بضغطة واحدة.',
  compact = false,
}) => {
  const [testing, setTesting] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    msg: string;
    botLink?: string;
  } | null>(null);

  const cleanToken = String(botToken || '').trim();
  const cleanChatId = String(chatId || '').trim();

  const handleDetectAndTest = async () => {
    setTestFeedback(null);
    if (!cleanToken || !cleanToken.includes(':')) {
      setTestFeedback({
        ok: false,
        msg: 'يرجى لصق رمز البوت (Bot Token) الصحيح من BotFather أولاً (مثل: 123456789:AAF...).',
      });
      return;
    }

    setTesting(true);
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
        if (resolvedChatId && resolvedChatId !== cleanChatId) {
          onChangeTelegram(cleanToken, resolvedChatId);
        }
        setTestFeedback({
          ok: true,
          msg: `تم الربط بنجاح وإرسال رسالة تجريبية على تيليجرام الآن! (رقم المحادثة: ${resolvedChatId}) — لا تنسَ الضغط على «حفظ» لحفظ الإعدادات.`,
        });
      } else {
        setTestFeedback({
          ok: false,
          msg:
            data?.error ||
            'تعذر الربط حالياً. تأكد من صحة Bot Token ومن أنك ضغطت Start داخل بوتك على تيليجرام.',
          botLink: data?.botUsername ? `https://t.me/${data.botUsername}` : undefined,
        });
      }
    } catch {
      setTestFeedback({
        ok: false,
        msg: 'تعذر الاتصال بالخادم حالياً، يرجى المحاولة مرة أخرى.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border border-sky-500/35 bg-sky-50/75 dark:bg-sky-950/25 ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-black text-sky-950 dark:text-sky-100 flex flex-wrap items-center gap-1.5">
              <span>{title}</span>
              {cleanToken && cleanChatId ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black">
                  <CheckCircle2 className="w-3 h-3" />
                  مُفعّل ويعمل
                </span>
              ) : null}
            </h4>
            <p className="text-[11px] font-medium text-sky-900/80 dark:text-sky-200/80 leading-relaxed mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Step 1: Official @BotFather 20-second setup */}
      <div className="rounded-xl bg-white/90 dark:bg-[#0D162E]/90 border border-sky-500/25 p-3 space-y-2 text-[11px]">
        <p className="font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-sky-600" />
          <span>طريقة التفعيل الرسمية المجانية (30 ثانية — مرة واحدة فقط):</span>
        </p>
        <ol className="list-decimal list-inside space-y-1 text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
          <li>
            افتح بوت تيليجرام الرسمي{' '}
            <a
              href="https://t.me/BotFather"
              target="_blank"
              rel="noopener noreferrer"
              className="font-black text-sky-700 dark:text-sky-300 underline inline-flex items-center gap-0.5"
            >
              <span>@BotFather</span>
              <ExternalLink className="w-3 h-3" />
            </a>{' '}
            واكتب <code className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/50 font-mono font-bold">/newbot</code> واختر اسماً لبوت متجرك، ثم انسخ رمز <strong>Bot Token</strong>.
          </li>
          <li>
            افتح رابط بوتك الجديد الذي أرسله لك BotFather واضغط زر <strong>Start / بدء</strong> (ليتمكن البوت من إرسال الرسائل إليك).
          </li>
          <li>
            الصق <strong>Bot Token</strong> بالأسفل واضغط <strong>«ربط تلقائي واختبار الإرسال الآن»</strong> — سيكتشف النظام حسابك تلقائياً ويرسل لك رسالة اختبار فورية!
          </li>
        </ol>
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
          disabled={testing}
          onClick={handleDetectAndTest}
          className="w-full sm:w-auto h-10 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm transition-colors"
        >
          {testing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>جاري الربط وإرسال رسالة تجريبية...</span>
            </>
          ) : (
            <>
              <Send className="w-3.5 h-3.5" />
              <span>ربط تلقائي واختبار الإرسال الآن</span>
            </>
          )}
        </button>

        {testFeedback && (
          <div
            className={`p-2.5 rounded-xl text-[11px] font-bold flex flex-col gap-2 border ${
              testFeedback.ok
                ? 'bg-emerald-100/90 dark:bg-emerald-900/40 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="flex items-start gap-2">
              {testFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              )}
              <span>{testFeedback.msg}</span>
            </div>
            {testFeedback.botLink && (
              <a
                href={testFeedback.botLink}
                target="_blank"
                rel="noopener noreferrer"
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-black"
              >
                <span>افتح البوت واضغط Start الآن</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
