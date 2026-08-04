CREATE TYPE public.app_role AS ENUM ('proprietario','gerente','vendedor','impressor','costureira','acabamento');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('proprietario','gerente'));
$$;

CREATE POLICY "profiles_select_self_or_admin" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "profiles_update_self" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "user_roles_select_self_or_admin" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE TABLE public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  document_type text NOT NULL DEFAULT 'PF',
  document_number text,
  phone text NOT NULL DEFAULT '',
  cep text,
  address_number text,
  birth_date text,
  state text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients TO authenticated;
GRANT ALL ON public.clients TO service_role;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "clients_select_authenticated" ON public.clients FOR SELECT TO authenticated USING (true);
CREATE POLICY "clients_insert_sales" ON public.clients FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'vendedor'));
CREATE POLICY "clients_update_sales" ON public.clients FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'vendedor'))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'vendedor'));

CREATE SEQUENCE public.order_code_seq START 1001;

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE DEFAULT ('PED-' || nextval('public.order_code_seq')::text),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'orcamento',
  kanban text NOT NULL DEFAULT 'criado',
  quantity integer NOT NULL DEFAULT 0,
  unit_price numeric(12,2) NOT NULL DEFAULT 0,
  total_price numeric(12,2) NOT NULL DEFAULT 0,
  fabric_type text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '',
  design text NOT NULL DEFAULT '',
  sizes text NOT NULL DEFAULT '',
  customization_type text NOT NULL DEFAULT 'DTF',
  has_rhinestones boolean NOT NULL DEFAULT false,
  deadline text,
  shipping_method text NOT NULL DEFAULT '',
  payment_method text NOT NULL DEFAULT '',
  shipping_notes text,
  client_folder_url text,
  salesperson_id uuid,
  salesperson_name text NOT NULL DEFAULT '',
  seamstress_id uuid,
  seamstress_name text,
  partial_production integer,
  approved_art text,
  rhinestones_applied boolean NOT NULL DEFAULT false,
  quote_sent_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "orders_select_scoped" ON public.orders FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR created_by = auth.uid()
    OR seamstress_id = auth.uid()
    OR (
      status = 'em_producao'
      AND (public.has_role(auth.uid(),'impressor') OR public.has_role(auth.uid(),'acabamento') OR public.has_role(auth.uid(),'costureira'))
    )
  );

CREATE POLICY "orders_insert_sales" ON public.orders FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'vendedor')));

CREATE POLICY "orders_update_scoped" ON public.orders FOR UPDATE TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR created_by = auth.uid()
    OR seamstress_id = auth.uid()
    OR (
      status = 'em_producao'
      AND (public.has_role(auth.uid(),'impressor') OR public.has_role(auth.uid(),'acabamento') OR public.has_role(auth.uid(),'costureira'))
    )
  )
  WITH CHECK (true);

CREATE POLICY "orders_delete_admin" ON public.orders FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()) OR created_by = auth.uid());

CREATE TABLE public.order_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status_from text,
  status_to text,
  changed_by uuid DEFAULT auth.uid(),
  changed_by_name text,
  notes text,
  changed_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.order_history TO authenticated;
GRANT ALL ON public.order_history TO service_role;
ALTER TABLE public.order_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "order_history_select_visible_orders" ON public.order_history FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id));
CREATE POLICY "order_history_insert_visible_orders" ON public.order_history FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id));

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER orders_touch_updated_at BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX orders_created_by_idx ON public.orders(created_by);
CREATE INDEX orders_seamstress_idx ON public.orders(seamstress_id);
CREATE INDEX order_history_order_idx ON public.order_history(order_id);