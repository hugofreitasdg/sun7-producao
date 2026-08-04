CREATE TABLE public.purchase_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  item text NOT NULL,
  supplier text,
  estimated_value numeric NOT NULL DEFAULT 0,
  actual_value numeric,
  status text NOT NULL DEFAULT 'solicitado',
  notes text,
  requested_by uuid,
  requested_by_name text,
  approved_by_name text,
  approved_at timestamptz,
  received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.purchase_requests TO authenticated;
GRANT ALL ON public.purchase_requests TO service_role;
ALTER TABLE public.purchase_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "purchase_requests_select" ON public.purchase_requests FOR SELECT TO authenticated USING (true);
CREATE POLICY "purchase_requests_insert" ON public.purchase_requests FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "purchase_requests_update" ON public.purchase_requests FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE TRIGGER purchase_requests_touch BEFORE UPDATE ON public.purchase_requests FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.external_cuts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  cutter_name text NOT NULL,
  fabric_description text,
  quantity_sent integer NOT NULL DEFAULT 0,
  sent_at date NOT NULL,
  due_at date NOT NULL,
  quantity_received integer,
  condition text,
  returned_at date,
  released boolean NOT NULL DEFAULT false,
  notes text,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.external_cuts TO authenticated;
GRANT ALL ON public.external_cuts TO service_role;
ALTER TABLE public.external_cuts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "external_cuts_select" ON public.external_cuts FOR SELECT TO authenticated USING (true);
CREATE POLICY "external_cuts_insert" ON public.external_cuts FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "external_cuts_update" ON public.external_cuts FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE TRIGGER external_cuts_touch BEFORE UPDATE ON public.external_cuts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();