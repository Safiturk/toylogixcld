-- Preserve the guarded stock transaction behind a non-exposed schema.
-- The public RPC remains a SECURITY INVOKER wrapper with the same signature.
begin;
alter function public.record_stock_movement(bigint,public.stock_movement_type,integer,text,text,uuid)
  set schema private;
create function public.record_stock_movement(
  p_product_id bigint, p_movement_type public.stock_movement_type,
  p_quantity integer, p_reason text, p_notes text default null, p_reversal_of uuid default null
) returns public.stock_movements
language sql security invoker set search_path='' as $$
  select private.record_stock_movement(p_product_id,p_movement_type,p_quantity,p_reason,p_notes,p_reversal_of);
$$;
revoke all on function public.record_stock_movement(bigint,public.stock_movement_type,integer,text,text,uuid)
  from public,anon,authenticated;
grant execute on function public.record_stock_movement(bigint,public.stock_movement_type,integer,text,text,uuid)
  to authenticated;
-- Public object URLs still serve catalog images. Only admins may list metadata.
drop policy product_images_read on storage.objects;
create policy product_images_read on storage.objects for select to authenticated
  using(bucket_id='product-images' and public.toylogix_is_admin());
-- Evaluate session-constant authorization helpers once per statement.
alter policy order_read on public.b2b_orders
  using((select public.toylogix_is_approved()) and (user_id=(select auth.uid()) or (select public.toylogix_is_admin())));
alter policy notification_reads_select on public.b2b_notification_reads
  using(user_id=(select auth.uid()) and (select public.toylogix_is_approved()));
alter policy notification_reads_insert on public.b2b_notification_reads
  with check(user_id=(select auth.uid()) and (select public.toylogix_is_approved()));
alter policy notification_reads_update on public.b2b_notification_reads
  using(user_id=(select auth.uid()) and (select public.toylogix_is_approved()))
  with check(user_id=(select auth.uid()) and (select public.toylogix_is_approved()));
notify pgrst, 'reload schema';
commit;
