-- 1. Private schema for internal security helpers (not exposed via the API)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role); $$;

CREATE OR REPLACE FUNCTION private.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('proprietario','gerente')); $$;

CREATE OR REPLACE FUNCTION private.is_production_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('impressor','costureira','acabamento')); $$;

-- Mirrors orders_select_scoped: is the caller allowed to see this order?
CREATE OR REPLACE FUNCTION private.can_access_order(_order_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = _order_id
      AND (
        private.is_admin(auth.uid())
        OR o.created_by = auth.uid()
        OR o.seamstress_id = auth.uid()
        OR (o.status = 'em_producao' AND private.is_production_staff(auth.uid()))
        OR EXISTS (
          SELECT 1 FROM public.order_assignments a
          WHERE a.order_id = o.id AND a.seamstress_id = auth.uid()
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_admin(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_production_staff(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_access_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_production_staff(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_access_order(uuid) TO authenticated, service_role;

-- 2. clients: no more blanket read
DROP POLICY IF EXISTS clients_select_authenticated ON public.clients;
DROP POLICY IF EXISTS clients_insert_sales ON public.clients;
DROP POLICY IF EXISTS clients_update_sales ON public.clients;
CREATE POLICY clients_select_scoped ON public.clients FOR SELECT TO authenticated
USING (
  private.is_admin(auth.uid())
  OR private.has_role(auth.uid(), 'vendedor')
  OR EXISTS (SELECT 1 FROM public.orders o WHERE o.client_id = clients.id AND private.can_access_order(o.id))
);
CREATE POLICY clients_insert_sales ON public.clients FOR INSERT TO authenticated
WITH CHECK (private.is_admin(auth.uid()) OR private.has_role(auth.uid(), 'vendedor'));
CREATE POLICY clients_update_sales ON public.clients FOR UPDATE TO authenticated
USING (private.is_admin(auth.uid()) OR private.has_role(auth.uid(), 'vendedor'))
WITH CHECK (private.is_admin(auth.uid()) OR private.has_role(auth.uid(), 'vendedor'));

-- 3. order child tables scoped to actual order access
DROP POLICY IF EXISTS order_history_select_visible_orders ON public.order_history;
DROP POLICY IF EXISTS order_history_insert_visible_orders ON public.order_history;
CREATE POLICY order_history_select_scoped ON public.order_history FOR SELECT TO authenticated
USING (private.can_access_order(order_id));
CREATE POLICY order_history_insert_scoped ON public.order_history FOR INSERT TO authenticated
WITH CHECK (private.can_access_order(order_id));

DROP POLICY IF EXISTS order_files_select_visible_orders ON public.order_files;
DROP POLICY IF EXISTS order_files_insert_visible_orders ON public.order_files;
CREATE POLICY order_files_select_scoped ON public.order_files FOR SELECT TO authenticated
USING (private.can_access_order(order_id));
CREATE POLICY order_files_insert_scoped ON public.order_files FOR INSERT TO authenticated
WITH CHECK (private.can_access_order(order_id));

DROP POLICY IF EXISTS order_payments_select_visible ON public.order_payments;
DROP POLICY IF EXISTS order_payments_insert_visible ON public.order_payments;
CREATE POLICY order_payments_select_scoped ON public.order_payments FOR SELECT TO authenticated
USING (private.is_admin(auth.uid()) OR created_by = auth.uid() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_payments.order_id AND o.created_by = auth.uid()));
CREATE POLICY order_payments_insert_scoped ON public.order_payments FOR INSERT TO authenticated
WITH CHECK (private.is_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_payments.order_id AND o.created_by = auth.uid()));

DROP POLICY IF EXISTS order_notes_select_visible ON public.order_notes;
DROP POLICY IF EXISTS order_notes_insert_visible ON public.order_notes;
CREATE POLICY order_notes_select_scoped ON public.order_notes FOR SELECT TO authenticated
USING (private.can_access_order(order_id));
CREATE POLICY order_notes_insert_scoped ON public.order_notes FOR INSERT TO authenticated
WITH CHECK (private.can_access_order(order_id));

DROP POLICY IF EXISTS order_assignments_select_scoped ON public.order_assignments;
CREATE POLICY order_assignments_select_scoped ON public.order_assignments FOR SELECT TO authenticated
USING (seamstress_id = auth.uid() OR private.can_access_order(order_id));

-- 4. purchase_requests
DROP POLICY IF EXISTS purchase_requests_select ON public.purchase_requests;
DROP POLICY IF EXISTS purchase_requests_insert ON public.purchase_requests;
DROP POLICY IF EXISTS purchase_requests_update ON public.purchase_requests;
CREATE POLICY purchase_requests_select_scoped ON public.purchase_requests FOR SELECT TO authenticated
USING (private.is_admin(auth.uid()) OR requested_by = auth.uid());
CREATE POLICY purchase_requests_insert_scoped ON public.purchase_requests FOR INSERT TO authenticated
WITH CHECK (private.is_admin(auth.uid()) AND (requested_by IS NULL OR requested_by = auth.uid()));
CREATE POLICY purchase_requests_update_scoped ON public.purchase_requests FOR UPDATE TO authenticated
USING (private.is_admin(auth.uid()) OR requested_by = auth.uid())
WITH CHECK (private.is_admin(auth.uid()) OR requested_by = auth.uid());

-- 5. external_cuts
DROP POLICY IF EXISTS external_cuts_select ON public.external_cuts;
DROP POLICY IF EXISTS external_cuts_insert ON public.external_cuts;
DROP POLICY IF EXISTS external_cuts_update ON public.external_cuts;
CREATE POLICY external_cuts_select_scoped ON public.external_cuts FOR SELECT TO authenticated
USING (private.is_admin(auth.uid()) OR private.can_access_order(order_id));
CREATE POLICY external_cuts_insert_scoped ON public.external_cuts FOR INSERT TO authenticated
WITH CHECK (private.is_admin(auth.uid()));
CREATE POLICY external_cuts_update_scoped ON public.external_cuts FOR UPDATE TO authenticated
USING (private.is_admin(auth.uid()))
WITH CHECK (private.is_admin(auth.uid()));

-- 6. stock: admin + production staff only
DROP POLICY IF EXISTS stock_items_select_authenticated ON public.stock_items;
CREATE POLICY stock_items_select_staff ON public.stock_items FOR SELECT TO authenticated
USING (private.is_admin(auth.uid()) OR private.is_production_staff(auth.uid()));
DROP POLICY IF EXISTS stock_movements_select_authenticated ON public.stock_movements;
CREATE POLICY stock_movements_select_staff ON public.stock_movements FOR SELECT TO authenticated
USING (private.is_admin(auth.uid()) OR private.is_production_staff(auth.uid()));

-- 7. Rewrite remaining policies onto private helpers, then remove the public ones
DROP POLICY IF EXISTS audit_log_select_admin ON public.audit_log;
CREATE POLICY audit_log_select_admin ON public.audit_log FOR SELECT TO authenticated
USING (private.is_admin(auth.uid()));

DROP POLICY IF EXISTS commission_delete_admin ON public.commission_settings;
DROP POLICY IF EXISTS commission_update_admin ON public.commission_settings;
DROP POLICY IF EXISTS commission_insert_admin ON public.commission_settings;
DROP POLICY IF EXISTS commission_select_self_or_admin ON public.commission_settings;
CREATE POLICY commission_delete_admin ON public.commission_settings FOR DELETE TO authenticated USING (private.is_admin(auth.uid()));
CREATE POLICY commission_update_admin ON public.commission_settings FOR UPDATE TO authenticated USING (private.is_admin(auth.uid())) WITH CHECK (private.is_admin(auth.uid()));
CREATE POLICY commission_insert_admin ON public.commission_settings FOR INSERT TO authenticated WITH CHECK (private.is_admin(auth.uid()));
CREATE POLICY commission_select_self_or_admin ON public.commission_settings FOR SELECT TO authenticated USING (user_id = auth.uid() OR private.is_admin(auth.uid()));

DROP POLICY IF EXISTS notifications_update_scoped ON public.notifications;
DROP POLICY IF EXISTS notifications_delete_admin ON public.notifications;
DROP POLICY IF EXISTS notifications_insert_scoped ON public.notifications;
DROP POLICY IF EXISTS notifications_select_scoped ON public.notifications;
CREATE POLICY notifications_select_scoped ON public.notifications FOR SELECT TO authenticated
USING (private.is_admin(auth.uid()) OR target_user_id = auth.uid() OR (target_role IS NOT NULL AND private.has_role(auth.uid(), target_role)));
CREATE POLICY notifications_update_scoped ON public.notifications FOR UPDATE TO authenticated
USING (private.is_admin(auth.uid()) OR target_user_id = auth.uid() OR (target_role IS NOT NULL AND private.has_role(auth.uid(), target_role)))
WITH CHECK (private.is_admin(auth.uid()) OR target_user_id = auth.uid() OR (target_role IS NOT NULL AND private.has_role(auth.uid(), target_role)));
CREATE POLICY notifications_insert_scoped ON public.notifications FOR INSERT TO authenticated
WITH CHECK ((order_id IS NOT NULL AND private.can_access_order(order_id)) OR (order_id IS NULL AND private.is_admin(auth.uid())));
CREATE POLICY notifications_delete_admin ON public.notifications FOR DELETE TO authenticated USING (private.is_admin(auth.uid()));

DROP POLICY IF EXISTS order_assignments_delete_admin ON public.order_assignments;
DROP POLICY IF EXISTS order_assignments_insert_admin ON public.order_assignments;
DROP POLICY IF EXISTS order_assignments_update_scoped ON public.order_assignments;
CREATE POLICY order_assignments_delete_admin ON public.order_assignments FOR DELETE TO authenticated USING (private.is_admin(auth.uid()));
CREATE POLICY order_assignments_insert_admin ON public.order_assignments FOR INSERT TO authenticated WITH CHECK (private.is_admin(auth.uid()));
CREATE POLICY order_assignments_update_scoped ON public.order_assignments FOR UPDATE TO authenticated
USING (private.is_admin(auth.uid()) OR seamstress_id = auth.uid()) WITH CHECK (private.is_admin(auth.uid()) OR seamstress_id = auth.uid());

DROP POLICY IF EXISTS order_files_delete_own_or_admin ON public.order_files;
CREATE POLICY order_files_delete_own_or_admin ON public.order_files FOR DELETE TO authenticated
USING (uploaded_by = auth.uid() OR private.is_admin(auth.uid()));

DROP POLICY IF EXISTS order_notes_update_own_or_admin ON public.order_notes;
DROP POLICY IF EXISTS order_notes_delete_own_or_admin ON public.order_notes;
CREATE POLICY order_notes_update_own_or_admin ON public.order_notes FOR UPDATE TO authenticated
USING (author_id = auth.uid() OR private.is_admin(auth.uid())) WITH CHECK (author_id = auth.uid() OR private.is_admin(auth.uid()));
CREATE POLICY order_notes_delete_own_or_admin ON public.order_notes FOR DELETE TO authenticated
USING (author_id = auth.uid() OR private.is_admin(auth.uid()));

DROP POLICY IF EXISTS order_payments_update_admin ON public.order_payments;
DROP POLICY IF EXISTS order_payments_delete_admin ON public.order_payments;
CREATE POLICY order_payments_update_admin ON public.order_payments FOR UPDATE TO authenticated
USING (private.is_admin(auth.uid()) OR created_by = auth.uid()) WITH CHECK (private.is_admin(auth.uid()) OR created_by = auth.uid());
CREATE POLICY order_payments_delete_admin ON public.order_payments FOR DELETE TO authenticated
USING (private.is_admin(auth.uid()) OR created_by = auth.uid());

DROP POLICY IF EXISTS orders_insert_sales ON public.orders;
DROP POLICY IF EXISTS orders_delete_admin ON public.orders;
DROP POLICY IF EXISTS orders_select_scoped ON public.orders;
DROP POLICY IF EXISTS orders_update_scoped ON public.orders;
CREATE POLICY orders_insert_sales ON public.orders FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid() AND (private.is_admin(auth.uid()) OR private.has_role(auth.uid(), 'vendedor')));
CREATE POLICY orders_delete_admin ON public.orders FOR DELETE TO authenticated
USING (private.is_admin(auth.uid()) OR created_by = auth.uid());
CREATE POLICY orders_select_scoped ON public.orders FOR SELECT TO authenticated
USING (private.is_admin(auth.uid()) OR created_by = auth.uid() OR seamstress_id = auth.uid()
  OR (status = 'em_producao' AND private.is_production_staff(auth.uid()))
  OR EXISTS (SELECT 1 FROM public.order_assignments a WHERE a.order_id = orders.id AND a.seamstress_id = auth.uid()));
CREATE POLICY orders_update_scoped ON public.orders FOR UPDATE TO authenticated
USING (private.is_admin(auth.uid()) OR created_by = auth.uid() OR seamstress_id = auth.uid()
  OR (status = 'em_producao' AND private.is_production_staff(auth.uid())))
WITH CHECK (private.is_admin(auth.uid()) OR created_by = auth.uid() OR seamstress_id = auth.uid()
  OR (status = 'em_producao' AND private.is_production_staff(auth.uid())));

DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_admin ON public.profiles FOR SELECT TO authenticated
USING (id = auth.uid() OR private.is_admin(auth.uid()));

DROP POLICY IF EXISTS stock_items_delete_admin ON public.stock_items;
DROP POLICY IF EXISTS stock_items_update_admin ON public.stock_items;
DROP POLICY IF EXISTS stock_items_insert_admin ON public.stock_items;
CREATE POLICY stock_items_delete_admin ON public.stock_items FOR DELETE TO authenticated USING (private.is_admin(auth.uid()));
CREATE POLICY stock_items_update_admin ON public.stock_items FOR UPDATE TO authenticated USING (private.is_admin(auth.uid())) WITH CHECK (private.is_admin(auth.uid()));
CREATE POLICY stock_items_insert_admin ON public.stock_items FOR INSERT TO authenticated WITH CHECK (private.is_admin(auth.uid()));

DROP POLICY IF EXISTS stock_movements_insert_admin ON public.stock_movements;
CREATE POLICY stock_movements_insert_admin ON public.stock_movements FOR INSERT TO authenticated WITH CHECK (private.is_admin(auth.uid()));

DROP POLICY IF EXISTS user_roles_select_self_or_admin ON public.user_roles;
CREATE POLICY user_roles_select_self_or_admin ON public.user_roles FOR SELECT TO authenticated
USING (user_id = auth.uid() OR private.is_admin(auth.uid()));

DROP FUNCTION IF EXISTS public.is_admin(uuid);
DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role);

-- 8. Storage: order-files access requires access to the owning order
DROP POLICY IF EXISTS order_files_read ON storage.objects;
DROP POLICY IF EXISTS order_files_write ON storage.objects;
DROP POLICY IF EXISTS order_files_update ON storage.objects;
DROP POLICY IF EXISTS order_files_remove ON storage.objects;

CREATE POLICY order_files_read ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'order-files'
  AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
  AND private.can_access_order(((storage.foldername(name))[1])::uuid)
);
CREATE POLICY order_files_write ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'order-files'
  AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
  AND private.can_access_order(((storage.foldername(name))[1])::uuid)
);
CREATE POLICY order_files_update ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'order-files' AND owner = auth.uid()
  AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
  AND private.can_access_order(((storage.foldername(name))[1])::uuid)
)
WITH CHECK (
  bucket_id = 'order-files' AND owner = auth.uid()
  AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
  AND private.can_access_order(((storage.foldername(name))[1])::uuid)
);
CREATE POLICY order_files_remove ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'order-files'
  AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
  AND (owner = auth.uid() OR private.is_admin(auth.uid()))
  AND private.can_access_order(((storage.foldername(name))[1])::uuid)
);