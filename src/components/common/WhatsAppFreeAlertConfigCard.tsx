import React, { useState } from 'react';
import { BellRing, CheckCircle2, ExternalLink, Loader2, MessageCircle, Send, AlertCircle } from 'lucide-react';

interface WhatsAppFreeAlertConfigCardProps {
  phone: string;
  apiKey: string;
  onChangeApiKey: (nextKey: string) => void;
  brandName?: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

const CALLMEBOT_ACTIVATION_URL =
  'https://wa.me/34644718199?text=I+allow+callmebot+to+send+me+messages';

export const WhatsAppFreeAlertConfigCard: React.FC<WhatsAppFreeAlertConfigCardProps> = ({
  phone,
  apiKey,
  onChangeApiKey,
  brandName,
  title = 'إشعارات الطلبات التلقائية على واتساب (مجاناً 100%)',
  subtitle = 'استقبل رسالة واتساب فورية تلقائياً في الخلفية فور وصول أي طلب جديد بدون أي رسوم شهرية أو حساب ميتا.',
  compact = false,
}) => {
  const [testing, setTesting] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const cleanPhone = String(phone || '').trim();
  const cleanKey = String(apiKey || '').trim();

  const handleSendTest = async () => {
    setTestFeedback(null);
    if (!cleanPhone) {
      setTestFeedback({
        ok: false,
        msg: 'يرجى كتابة رقم الواتساب أولاً في الخانة أعلاه قبل الاختبار.',
      });
      return;
    }
    if (!cleanKey) {
      setTestFeedback({
        ok: false,
        msg: 'يرجى إدخال كود التفعيل (API Key) المستلم من بوت CallMeBot أولاً.',
      });
      return;
    }

    setTesting(true);
    try {
      const res = await fetch('/api/whatsapp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          apiKey: cleanKey,
          brandName: brandName || 'منظومة الشمساوية',
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setTestFeedback({
          ok: true,
          msg: 'تم إرسال رسالة الاختبار إلى واتسابك بنجاح! تأكد من حفظ الإعدادات لتفعيل التنبيه التلقائي لكل طلب جديد.',
        });
      } else {
        setTestFeedback({
          ok: false,
          msg:
            data?.error ||
            'تعذر إرسال الرسالة التجريبية. تأكد من صحة رقم الواتساب وكود التفعيل وتفعيل البوت من نفس الرقم.',
        });
      }
    } catch {
      setTestFeedback({
        ok: false,
        msg: 'تعذر الاتصال بخادم الإرسال حالياً، يرجى المحاولة مرة أخرى.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/25 ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-black text-emerald-950 dark:text-emerald-200 flex flex-wrap items-center gap-1.5">
              <span>{title}</span>
              {cleanKey ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black">
                  <CheckCircle2 className="w-3 h-3" />
                  مُفعّل
                </span>
              ) : null}
            </h4>
            <p className="text-[11px] font-medium text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Step 1: 10-second one-time free bot activation */}
      <div className="rounded-xl bg-white/85 dark:bg-[#0D162E]/85 border border-emerald-500/25 p-3 space-y-2 text-[11px]">
        <p className="font-black text-[#0C1427] dark:text-[#F7F3EA]">
          الخطوة 1 (مرة واحدة فقط — 10 ثوانٍ):
        </p>
        <p className="text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
          اضغط على الزر التالي من نفس رقم الواتساب الذي تريد استقبال الطلبات عليه، وأرسل الرسالة الجاهزة لبوت{' '}
          <span className="font-bold">CallMeBot</span> المجاني — سيرد عليك خلال ثوانٍ بكود تفعيل (API Key):
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <a
            href={CALLMEBOT_ACTIVATION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>تفعيل البوت المجاني على واتساب</span>
            <ExternalLink className="w-3 h-3 opacity-80" />
          </a>
          <a
            href="https://www.callmebot.com/blog/free-api-whatsapp-messages/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] hover:border-emerald-500 transition-colors"
          >
            <span>رقم بديل من CallMeBot لو مشغول</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Step 2: Enter API key + Test immediately */}
      <div className="space-y-2">
        <label className="block text-[11px] font-black text-emerald-950 dark:text-emerald-200">
          الخطوة 2: الصق كود التفعيل (API Key) ثم اختبر الإرسال:
        </label>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            dir="ltr"
            value={apiKey}
            onChange={(e) => {
              onChangeApiKey(e.target.value.replace(/\s+/g, ''));
              if (testFeedback) setTestFeedback(null);
            }}
            placeholder="مثال: 1234567"
            className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-[#0D162E] border border-emerald-500/35 text-xs font-mono font-bold text-[#0C1427] dark:text-[#F7F3EA] text-left focus:outline-none focus:border-emerald-600"
          />
          <button
            type="button"
            disabled={testing}
            onClick={handleSendTest}
            className="h-10 px-4 rounded-xl bg-[#0C1427] hover:bg-[#1A2B54] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0 transition-colors"
          >
            {testing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>جاري الإرسال...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>اختبار الإرسال على واتساب الآن</span>
              </>
            )}
          </button>
        </div>
        <p className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
          الرقم المُستخدم حالياً للإشعارات:{' '}
          <span className="font-mono font-bold text-[#0C1427] dark:text-[#F7F3EA]" dir="ltr">
            {cleanPhone || 'غير محدد — أدخل رقم الواتساب أعلاه'}
          </span>
        </p>

        {testFeedback && (
          <div
            className={`p-2.5 rounded-xl text-[11px] font-bold flex items-start gap-2 border ${
              testFeedback.ok
                ? 'bg-emerald-100/90 dark:bg-emerald-900/40 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
            }`}
          >
            {testFeedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            )}
            <span>{testFeedback.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
};
