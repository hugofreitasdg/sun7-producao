REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

DROP POLICY "orders_update_scoped" ON public.orders;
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
  WITH CHECK (
    public.is_admin(auth.uid())
    OR created_by = auth.uid()
    OR seamstress_id = auth.uid()
    OR (
      status = 'em_producao'
      AND (public.has_role(auth.uid(),'impressor') OR public.has_role(auth.uid(),'acabamento') OR public.has_role(auth.uid(),'costureira'))
    )
  );