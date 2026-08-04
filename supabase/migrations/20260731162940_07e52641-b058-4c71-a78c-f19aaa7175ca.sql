DROP POLICY IF EXISTS "notifications_insert_authenticated" ON public.notifications;
CREATE POLICY "notifications_insert_scoped" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (
    (order_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = notifications.order_id))
    OR (order_id IS NULL AND public.is_admin(auth.uid()))
  );