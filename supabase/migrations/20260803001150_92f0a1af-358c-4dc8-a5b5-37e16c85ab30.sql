ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS discount_type text NOT NULL DEFAULT 'valor',
  ADD COLUMN IF NOT EXISTS discount_value numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS final_price numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_approval text NOT NULL DEFAULT 'nao_requer';