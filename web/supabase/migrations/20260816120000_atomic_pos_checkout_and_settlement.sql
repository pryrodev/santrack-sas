-- POS sale creation and payment settlement are complete database transactions.
-- They lock products/orders before touching stock or accumulated payments.
create or replace function public.checkout_sale(
  p_organization_id uuid,
  p_items jsonb,
  p_account_id uuid default null,
  p_customer_id uuid default null
)
returns table(order_number text, total numeric, due boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role public.user_role;
  v_item record;
  v_level record;
  v_tax_rate numeric(5,2);
  v_subtotal numeric(12,2) := 0;
  v_tax numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_order_id uuid;
  v_order_number text;
  v_payment_method public.payment_method := 'credit'::public.payment_method;
  v_account_kind public.account_kind;
  v_paid_account_id uuid;
  v_remaining integer;
  v_take integer;
  v_due boolean := true;
begin
  v_role := public.org_role(p_organization_id);
  if not public.is_org_active_member(p_organization_id)
    or v_role not in ('owner'::public.user_role, 'admin'::public.user_role, 'manager'::public.user_role, 'staff'::public.user_role, 'cashier'::public.user_role)
    or not public.has_org_modules(p_organization_id, array['sales_management']) then
    raise exception 'Sales Management access is required.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 500 then
    raise exception 'The cart must contain between 1 and 500 items.' using errcode = '22023';
  end if;

  if v_role <> 'staff'::public.user_role and p_account_id is not null then
    select kind into v_account_kind
    from public.payment_accounts
    where id = p_account_id and organization_id = p_organization_id and is_active;
    if not found then raise exception 'That payment account is unavailable.' using errcode = 'P0002'; end if;
    v_paid_account_id := p_account_id;
    v_due := false;
    v_payment_method := case v_account_kind
      when 'mobile'::public.account_kind then 'mobile'::public.payment_method
      when 'cash'::public.account_kind then 'cash'::public.payment_method
      else 'bank'::public.payment_method
    end;
  end if;

  if p_customer_id is not null and not exists (
    select 1 from public.customers
    where id = p_customer_id and organization_id = p_organization_id
  ) then
    raise exception 'Customer not found in this workspace.' using errcode = 'P0002';
  end if;

  select tax_rate into v_tax_rate from public.organizations where id = p_organization_id and is_active;
  if not found then raise exception 'Workspace is unavailable.' using errcode = '42501'; end if;

  -- Lock all affected product rows in a stable order before stock allocation.
  for v_item in
    select (line ->> 'product_id')::uuid as product_id,
           sum((line ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) line
    group by (line ->> 'product_id')::uuid
    order by (line ->> 'product_id')::uuid
  loop
    if v_item.quantity <= 0 then raise exception 'Item quantity must be greater than zero.' using errcode = '22023'; end if;
    perform 1 from public.products p
    where p.id = v_item.product_id and p.organization_id = p_organization_id and p.status = 'active'
    for update;
    if not found then raise exception 'A cart product is unavailable.' using errcode = 'P0002'; end if;
  end loop;

  for v_item in
    select (line ->> 'product_id')::uuid as product_id,
           sum((line ->> 'quantity')::integer)::integer as quantity,
           p.retail_price
    from jsonb_array_elements(p_items) line
    join public.products p on p.id = (line ->> 'product_id')::uuid and p.organization_id = p_organization_id
    group by (line ->> 'product_id')::uuid, p.retail_price
  loop
    v_subtotal := v_subtotal + v_item.retail_price * v_item.quantity;
  end loop;
  v_subtotal := round(v_subtotal, 2);
  v_tax := round(v_subtotal * coalesce(v_tax_rate, 0) / 100, 2);
  v_total := round(v_subtotal + v_tax, 2);
  v_order_number := 'ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  insert into public.sales_orders (
    organization_id, order_number, customer_id, status, subtotal, tax, total,
    payment_method, user_id, account_id
  ) values (
    p_organization_id, v_order_number, p_customer_id,
    case when v_due then 'processing'::public.sales_status else 'completed'::public.sales_status end,
    v_subtotal, v_tax, v_total, v_payment_method, auth.uid(), v_paid_account_id
  ) returning id into v_order_id;

  for v_item in
    select (line ->> 'product_id')::uuid as product_id,
           sum((line ->> 'quantity')::integer)::integer as quantity,
           p.retail_price
    from jsonb_array_elements(p_items) line
    join public.products p on p.id = (line ->> 'product_id')::uuid and p.organization_id = p_organization_id
    group by (line ->> 'product_id')::uuid, p.retail_price
    order by (line ->> 'product_id')::uuid
  loop
    insert into public.sales_order_items (
      organization_id, sales_order_id, product_id, quantity, unit_price, line_total
    ) values (
      p_organization_id, v_order_id, v_item.product_id, v_item.quantity,
      v_item.retail_price, round(v_item.retail_price * v_item.quantity, 2)
    );

    v_remaining := v_item.quantity;
    for v_level in
      select id, warehouse_id, quantity
      from public.inventory_levels
      where organization_id = p_organization_id
        and product_id = v_item.product_id
        and quantity > 0
      order by quantity desc, warehouse_id
      for update
    loop
      exit when v_remaining = 0;
      v_take := least(v_remaining, v_level.quantity);
      update public.inventory_levels
      set quantity = quantity - v_take, updated_at = now()
      where id = v_level.id;
      insert into public.stock_movements (
        organization_id, product_id, warehouse_id, type, quantity, reference, user_id
      ) values (
        p_organization_id, v_item.product_id, v_level.warehouse_id,
        'sale'::public.movement_type, -v_take, v_order_number, auth.uid()
      );
      v_remaining := v_remaining - v_take;
    end loop;
    if v_remaining > 0 then
      raise exception 'Not enough stock for one or more cart items.' using errcode = '23514';
    end if;
  end loop;

  if not v_due then
    insert into public.transactions (
      organization_id, type, category, description, amount, reference, user_id, account_id
    ) values (
      p_organization_id, 'income'::public.txn_type, 'Sales Revenue',
      'POS sale ' || v_order_number, v_total, v_order_number, auth.uid(), v_paid_account_id
    );
  end if;

  return query select v_order_number, v_total, v_due;
end;
$$;

create or replace function public.settle_sales_order(
  p_organization_id uuid,
  p_order_id uuid,
  p_account_id uuid,
  p_amount numeric default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.sales_orders%rowtype;
  v_account_kind public.account_kind;
  v_payment_method public.payment_method;
  v_already_paid numeric(12,2);
  v_remaining numeric(12,2);
  v_pay numeric(12,2);
begin
  if not public.has_org_role(p_organization_id, array['owner','admin','manager','accountant','cashier']::public.user_role[])
    or not public.has_org_modules(p_organization_id, array['sales_management']) then
    raise exception 'You do not have permission to settle this order.' using errcode = '42501';
  end if;

  select * into v_order
  from public.sales_orders
  where id = p_order_id and organization_id = p_organization_id
  for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0002'; end if;
  if v_order.status in ('cancelled'::public.sales_status, 'refunded'::public.sales_status) then
    raise exception 'Cannot settle a cancelled or refunded order.' using errcode = '22023';
  end if;

  select kind into v_account_kind
  from public.payment_accounts
  where id = p_account_id and organization_id = p_organization_id and is_active;
  if not found then raise exception 'That payment account is unavailable.' using errcode = 'P0002'; end if;

  select coalesce(sum(amount), 0) into v_already_paid
  from public.transactions
  where organization_id = p_organization_id
    and type = 'income'::public.txn_type
    and reference = v_order.order_number;
  v_remaining := round(v_order.total - v_already_paid, 2);
  if v_remaining <= 0.005 then raise exception 'This order is already fully paid.' using errcode = '22023'; end if;
  v_pay := case when p_amount is null or p_amount <= 0 then v_remaining else least(round(p_amount, 2), v_remaining) end;
  if v_pay <= 0 then raise exception 'Payment amount must be greater than zero.' using errcode = '22023'; end if;

  v_payment_method := case v_account_kind
    when 'mobile'::public.account_kind then 'mobile'::public.payment_method
    when 'cash'::public.account_kind then 'cash'::public.payment_method
    else 'bank'::public.payment_method
  end;

  insert into public.transactions (
    organization_id, type, category, description, amount, reference, user_id, account_id
  ) values (
    p_organization_id, 'income'::public.txn_type, 'Sales Revenue',
    case when v_remaining - v_pay <= 0.005 then 'Payment received — ' else 'Part payment — ' end || v_order.order_number,
    v_pay, v_order.order_number, auth.uid(), p_account_id
  );

  update public.sales_orders
  set status = case when v_remaining - v_pay <= 0.005 then 'completed'::public.sales_status else 'processing'::public.sales_status end,
      account_id = p_account_id,
      payment_method = v_payment_method,
      updated_at = now()
  where id = v_order.id;
end;
$$;

-- These records are now written only by the two checked functions above.
drop policy if exists "module insert" on public.sales_orders;
drop policy if exists "module update" on public.sales_orders;
drop policy if exists "module delete" on public.sales_orders;
drop policy if exists "module insert" on public.sales_order_items;
drop policy if exists "module update" on public.sales_order_items;
drop policy if exists "module delete" on public.sales_order_items;

-- Cashiers can settle only through settle_sales_order, not by inserting an
-- arbitrary finance transaction through PostgREST.
drop policy if exists "module insert" on public.transactions;
create policy "module insert" on public.transactions for insert
  with check (
    public.has_org_role(organization_id, array['owner','admin','manager','accountant']::public.user_role[])
    and public.has_org_modules(organization_id, array['finance','sales_management','purchasing'])
  );

revoke execute on function public.checkout_sale(uuid, jsonb, uuid, uuid) from public, anon;
grant execute on function public.checkout_sale(uuid, jsonb, uuid, uuid) to authenticated;
revoke execute on function public.settle_sales_order(uuid, uuid, uuid, numeric) from public, anon;
grant execute on function public.settle_sales_order(uuid, uuid, uuid, numeric) to authenticated;
