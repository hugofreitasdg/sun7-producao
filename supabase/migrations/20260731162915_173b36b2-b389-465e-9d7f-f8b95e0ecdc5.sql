-- ============ ORDERS: novas colunas ============
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_condition text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS amount_received numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_date text,
  ADD COLUMN IF NOT EXISTS payment_notes text,
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS size_grid jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS customizations text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS application_order text,
  ADD COLUMN IF NOT EXISTS rework_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS rework_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rework_reason text,
  ADD COLUMN IF NOT EXISTS rework_description text,
  ADD COLUMN IF NOT EXISTS rework_quantity integer,
  ADD COLUMN IF NOT EXISTS rework_target text,
  ADD COLUMN IF NOT EXISTS rhinestone_supplier text,
  ADD COLUMN IF NOT EXISTS rhinestone_sent_at text,
  ADD COLUMN IF NOT EXISTS rhinestone_returned_at text,
  ADD COLUMN IF NOT EXISTS carrier text,
  ADD COLUMN IF NOT EXISTS tracking_code text,
  ADD COLUMN IF NOT EXISTS shipped_at text,
  ADD COLUMN IF NOT EXISTS packaging text,
  ADD COLUMN IF NOT EXISTS shipping_obs text,
  ADD COLUMN IF NOT EXISTS delivered_at text,
  ADD COLUMN IF NOT EXISTS concluded_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS follow_up_sent_at timestamptz;

-- ============ ORDER PAYMENTS ============
CREATE TABLE IF NOT EXISTS public.order_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0,
  paid_at text,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_payments TO authenticated;
GRANT ALL ON public.order_payments TO service_role;
ALTER TABLE public.order_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "order_payments_select_visible" ON public.order_payments FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_payments.order_id));
CREATE POLICY "order_payments_insert_visible" ON public.order_payments FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_payments.order_id));
CREATE POLICY "order_payments_update_admin" ON public.order_payments FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()) OR created_by = auth.uid())
  WITH CHECK (public.is_admin(auth.uid()) OR created_by = auth.uid());
CREATE POLICY "order_payments_delete_admin" ON public.order_payments FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()) OR created_by = auth.uid());

-- ============ ORDER NOTES ============
CREATE TABLE IF NOT EXISTS public.order_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  note_type text NOT NULL DEFAULT 'geral',
  content text NOT NULL,
  author_id uuid DEFAULT auth.uid(),
  author_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_notes TO authenticated;
GRANT ALL ON public.order_notes TO service_role;
ALTER TABLE public.order_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "order_notes_select_visible" ON public.order_notes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_notes.order_id));
CREATE POLICY "order_notes_insert_visible" ON public.order_notes FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_notes.order_id));
CREATE POLICY "order_notes_update_own_or_admin" ON public.order_notes FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin(auth.uid()))
  WITH CHECK (author_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "order_notes_delete_own_or_admin" ON public.order_notes FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin(auth.uid()));

-- ============ ORDER ASSIGNMENTS (costureiras) ============
CREATE TABLE IF NOT EXISTS public.order_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  seamstress_id uuid NOT NULL,
  seamstress_name text NOT NULL DEFAULT '',
  quantity integer NOT NULL DEFAULT 0,
  size_grid jsonb NOT NULL DEFAULT '[]'::jsonb,
  produced integer NOT NULL DEFAULT 0,
  produced_grid jsonb NOT NULL DEFAULT '[]'::jsonb,
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, seamstress_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_assignments TO authenticated;
GRANT ALL ON public.order_assignments TO service_role;
ALTER TABLE public.order_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "order_assignments_select_scoped" ON public.order_assignments FOR SELECT TO authenticated
  USING (seamstress_id = auth.uid() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_assignments.order_id));
CREATE POLICY "order_assignments_insert_admin" ON public.order_assignments FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "order_assignments_update_scoped" ON public.order_assignments FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()) OR seamstress_id = auth.uid())
  WITH CHECK (public.is_admin(auth.uid()) OR seamstress_id = auth.uid());
CREATE POLICY "order_assignments_delete_admin" ON public.order_assignments FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE TRIGGER order_assignments_touch BEFORE UPDATE ON public.order_assignments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============ NOTIFICATIONS ============
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_role public.app_role,
  target_user_id uuid,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'info',
  title text NOT NULL DEFAULT '',
  body text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notifications_select_scoped" ON public.notifications FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR target_user_id = auth.uid()
    OR (target_role IS NOT NULL AND public.has_role(auth.uid(), target_role))
  );
CREATE POLICY "notifications_insert_authenticated" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (true);
CREATE POLICY "notifications_update_scoped" ON public.notifications FOR UPDATE TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR target_user_id = auth.uid()
    OR (target_role IS NOT NULL AND public.has_role(auth.uid(), target_role))
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR target_user_id = auth.uid()
    OR (target_role IS NOT NULL AND public.has_role(auth.uid(), target_role))
  );
CREATE POLICY "notifications_delete_admin" ON public.notifications FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_order_notes_order ON public.order_notes(order_id);
CREATE INDEX IF NOT EXISTS idx_order_payments_order ON public.order_payments(order_id);
CREATE INDEX IF NOT EXISTS idx_order_assignments_order ON public.order_assignments(order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON public.notifications(created_at DESC);