CREATE TABLE public.order_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'cliente',
  file_type text NOT NULL DEFAULT 'Referência',
  file_name text NOT NULL,
  file_url text NOT NULL,
  uploaded_by uuid DEFAULT auth.uid(),
  uploaded_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_files TO authenticated;
GRANT ALL ON public.order_files TO service_role;

ALTER TABLE public.order_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY order_files_select_visible_orders ON public.order_files
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_files.order_id));

CREATE POLICY order_files_insert_visible_orders ON public.order_files
FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_files.order_id));

CREATE POLICY order_files_delete_own_or_admin ON public.order_files
FOR DELETE TO authenticated
USING (uploaded_by = auth.uid() OR public.is_admin(auth.uid()));

CREATE INDEX order_files_order_id_idx ON public.order_files(order_id);