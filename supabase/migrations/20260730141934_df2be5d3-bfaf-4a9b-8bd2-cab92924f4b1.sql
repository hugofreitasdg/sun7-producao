CREATE POLICY "order_files_read" ON storage.objects
FOR SELECT TO authenticated USING (bucket_id = 'order-files');

CREATE POLICY "order_files_write" ON storage.objects
FOR INSERT TO authenticated WITH CHECK (bucket_id = 'order-files');

CREATE POLICY "order_files_update" ON storage.objects
FOR UPDATE TO authenticated USING (bucket_id = 'order-files') WITH CHECK (bucket_id = 'order-files');

CREATE POLICY "order_files_remove" ON storage.objects
FOR DELETE TO authenticated USING (bucket_id = 'order-files');