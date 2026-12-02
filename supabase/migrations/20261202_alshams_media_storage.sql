-- ============================================================================
-- منظومة الشمساوية — إعداد تخزين الصور السحابي (Supabase Storage: alshams-media)
-- آمن 100% ولا يمس أي جداول أو صفوف أو مصفوفات موجودة مسبقاً
-- يمكن تشغيله أكثر من مرة بأمان كامل (Idempotent)
-- الباقة المجانية في Supabase توفر 1 جيجا مساحة تخزين مجانية تكفي ~10,000+ صورة خفيفة
-- ============================================================================

-- 1) إنشاء أو تحديث حاوية الصور العامة (alshams-media)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'alshams-media',
  'alshams-media',
  true,
  2097152, -- حد أقصى 2 ميجابايت للملف الواحد (صورنا الفعلية ~60-150 كيلوبايت)
  ARRAY['image/webp', 'image/jpeg', 'image/png', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2) سياسة القراءة العامة (تسمح بعرض صور المنتجات والشعارات والملفات الشخصية فوراً في المتاجر وواتساب وفيسبوك)
DROP POLICY IF EXISTS "alshams_media_public_read" ON storage.objects;
CREATE POLICY "alshams_media_public_read"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'alshams-media');

-- 3) سياسة الرفع للأعضاء المسجلين داخل مجلدهم الخاص فقط (أو السوبر أدمن)
DROP POLICY IF EXISTS "alshams_media_auth_insert" ON storage.objects;
CREATE POLICY "alshams_media_auth_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'alshams-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'hmb.top.tube@gmail.com'
    )
  );

-- 4) سياسة التحديث لصاحب المجلد فقط (أو السوبر أدمن)
DROP POLICY IF EXISTS "alshams_media_auth_update" ON storage.objects;
CREATE POLICY "alshams_media_auth_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'alshams-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'hmb.top.tube@gmail.com'
    )
  )
  WITH CHECK (
    bucket_id = 'alshams-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'hmb.top.tube@gmail.com'
    )
  );

-- 5) سياسة الحذف لصاحب المجلد فقط (أو السوبر أدمن)
DROP POLICY IF EXISTS "alshams_media_auth_delete" ON storage.objects;
CREATE POLICY "alshams_media_auth_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'alshams-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'hmb.top.tube@gmail.com'
    )
  );
