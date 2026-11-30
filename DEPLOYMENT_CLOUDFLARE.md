# دليل تشغيل منظومة الشمساوية على استضافة خارجية + Cloudflare
**(مع استمرار التطوير والتعديل الكامل هنا في مطبخ AI Studio)**

- **رابط النشر الفعلي على Cloudflare Workers:** `https://alshamsawya.hmb-top-tube.workers.dev`
- **مستودع GitHub المرتبط:** `Toptube/alshamsawya`
- **أمر البناء (Build command):** `npm run build && rm -f dist/_redirects dist/_headers`
- **أمر النشر (Deploy command):** `npx wrangler deploy`

---

## 1. هيكل الروابط الفرعية المستقلة تحت الدومين الخاص بك

بعد ربط الدومين الخاص بك (أو على الرابط الحالي `https://alshamsawya.hmb-top-tube.workers.dev`)، تعمل جميع الروابط بشكل نظيف وتفاعلي بالكامل (بدون `#/`، مع دعم تلقائي للروابط القديمة):

| الجهة / الصفحة | الرابط الفرعي النظيف | رابط تسجيل الدخول المباشر |
|---|---|---|
| **الصفحة الرئيسية** | `/` | `/login` ، `/signup` |
| **السوق المركزي** | `/market` | — |
| **سوق الموردين (B2B)** | `/suppliers-market` | — |
| **متجر الفنان / الورشة** | `/store/:slug` أو `/w/:slug` | `/w/:slug/login` أو `/login/artisan` |
| **متجر المورد** | `/supplier/:slug` أو `/sup/:slug` | `/supplier/:slug/login` أو `/login/supplier` |
| **بوابة العميل وتتبع الطلبات** | `/c/:slug` أو `/client/:slug` | `/c/:slug/login` أو `/login/client` |
| **صفحة منتج مباشر (مشاركة واتساب/فيسبوك)** | `/product/:id` أو `/p/:id` | — |
| **صفحات النظام الداخلية** | `/calculator`, `/materials`, `/catalog`, `/my-store`, `/customers`, `/sales`, `/invoices`, `/treasuries`, `/family`, `/falcon`, `/admin` ... | — |

---

## 2. أفضل معمارية للاستضافة الخارجية مع Cloudflare (الموصى بها — ديناميكية 100%)

لأن المنظومة تحتوي على:
- خادم Express متكامل (`server.ts`) به أكثر من 215 مسار API و WebSocket مباشر (`/ws/family`)
- حقن تلقائي لعناوين وصور المشاركة (Dynamic OpenGraph) لكل متجر ومنتج عند المشاركة على واتساب وفيسبوك

### الخيار الأول (الأفضل والأسرع — حاوية Docker واحدة خلف Cloudflare Proxy):
1. **مطبخ التطوير والتعديل هنا في AI Studio:** اعمل كل تعديلاتك هنا، ثم صدّر الكود إلى GitHub (أو انشر التحديث تلقائياً).
2. **الاستضافة الخارجية (Cloud Run أو Railway أو Fly.io أو VPS):**
   - الملف `Dockerfile` جاهز بالكامل! يبني الواجهة (`npm run build`) ويشغّل الخادم (`NODE_ENV=production npm run start`).
   - أضف متغيرات البيئة في لوحة الاستضافة (من ملف `.env.example`):
     - `NODE_ENV=production`
     - `CLOUDFLARE_DOMAIN=yourdomain.com`
     - `PUBLIC_APP_URL=https://yourdomain.com`
     - `ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com`
     - مفاتيح Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
     - مفاتيح الذكاء الاصطناعي (`GROQ_API_KEY`, `FANAR_API_KEY`, `TAYGOS_API_KEY`, `OLLAMA_API_KEY`, إلخ)
3. **إعدادات Cloudflare DNS & SSL:**
   - وجّه سجل `A` أو `CNAME` لدومينك نحو خادم الاستضافة مع تفعيل السحابة البرتقالية (**Proxied**).
   - **SSL/TLS Mode:** اختر `Full (strict)`.
   - **Network:** تأكد من تفعيل **WebSockets = ON** (لدعم طبلية عيلة الشمساوية المباشرة `/ws/family`).
   - **Caching Rules:**
     - `Cache Everything` على `/assets/*` (ملفات ثابتة محصّنة بـ `immutable`).
     - `Bypass Cache` على `/api/*` و `/ws/*`.

### الخيار الثاني (فصل الواجهة على Cloudflare Pages + الخادم على Cloud Run / VPS):
1. ارفع الواجهة على **Cloudflare Pages** (Build command: `npm run build`، Output directory: `dist`).
2. الملفان `public/_redirects` و `public/_headers` جاهزان تلقائياً.
3. أضف متغيرات البناء في Cloudflare Pages:
   - `VITE_API_BASE_URL=https://api.yourdomain.com`
   - `VITE_PUBLIC_APP_URL=https://yourdomain.com`
4. أضف في الخادم الخلفي (`api.yourdomain.com`):
   - `ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com`
   - `CLOUDFLARE_DOMAIN=yourdomain.com`
5. سيقوم الملف `src/lib/runtimeConfig.ts` تلقائياً بتوجيه كل الـ 172 طلب `/api/*` والـ WebSocket `/ws/family` نحو `api.yourdomain.com` بدون أي تعديل في الكود!

---

## 3. خطوة مهمة في Supabase Authentication بعد ربط الدومين
من لوحة **Supabase > Authentication > URL Configuration**:
- اجعل **Site URL:** `https://yourdomain.com`
- أضف في **Redirect URLs:**
  - `https://yourdomain.com/**`
  - `https://www.yourdomain.com/**`
  - ورابط المعاينة هنا في AI Studio ليظل التطوير والتجربة شغالين بالتوازي!
