-- Add vehicle condition ('new', 'demo', 'used') for New + Demo + Used dealership inventory
alter table public.vehicles
  add column if not exists condition text not null default 'used'
  check (condition in ('new', 'demo', 'used'));

create index if not exists vehicles_dealership_condition_idx
  on public.vehicles (dealership_id, condition)
  where publication_status = 'published';

-- Update public_vehicles RPC to support p_condition filter and return condition
drop function if exists public.public_vehicles(
  text, text, text, bigint, bigint, text, text, uuid, text, int, int
);

create or replace function public.public_vehicles(
  p_host text,
  p_make text default null,
  p_model text default null,
  p_min_price bigint default null,
  p_max_price bigint default null,
  p_body text default null,
  p_transmission text default null,
  p_branch uuid default null,
  p_sort text default 'newest',
  p_limit int default 24,
  p_offset int default 0,
  p_condition text default null
)
returns table (
  id uuid, slug text, make text, model text, year smallint, variant text,
  total_price_cents bigint, egc_price_cents bigint, odometer_km integer,
  body_type text, transmission text, condition text, cover_image_key text, published_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select 
    v.id, v.slug, v.make, v.model, v.year, v.variant,
    v.total_price_cents, v.egc_price_cents, v.odometer_km,
    v.body_type, v.transmission, v.condition,
    (select m.storage_key from public.vehicle_media m 
     where m.vehicle_id = v.id and m.is_public = true order by m.sort_order limit 1) as cover_image_key,
    v.published_at
  from public.vehicles v
  where v.dealership_id = private.resolve_host(p_host)
    and v.publication_status = 'published'
    and (p_make is null or v.make = p_make)
    and (p_model is null or v.model = p_model)
    and (p_min_price is null or v.total_price_cents >= p_min_price)
    and (p_max_price is null or v.total_price_cents <= p_max_price)
    and (p_body is null or v.body_type = p_body)
    and (p_transmission is null or v.transmission = p_transmission)
    and (p_branch is null or v.branch_id = p_branch)
    and (p_condition is null or v.condition = p_condition)
  order by
    case when p_sort = 'price_asc'  then v.total_price_cents end asc nulls last,
    case when p_sort = 'price_desc' then v.total_price_cents end desc nulls last,
    case when p_sort = 'km_asc'     then v.odometer_km end asc nulls last,
    v.published_at desc, v.id
  limit least(greatest(p_limit, 1), 50)
  offset least(greatest(p_offset, 0), 500);
$$;

grant execute on function public.public_vehicles(
  text, text, text, bigint, bigint, text, text, uuid, text, int, int, text
) to anon, authenticated;

-- Update public_vehicle_by_slug RPC to include condition
create or replace function public.public_vehicle_by_slug(p_host text, p_slug text) 
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', v.id,
    'slug', v.slug,
    'stock_number', v.stock_number,
    'vin', v.vin,
    'make', v.make,
    'model', v.model,
    'year', v.year,
    'variant', v.variant,
    'condition', v.condition,
    'body_type', v.body_type,
    'transmission', v.transmission,
    'fuel_type', v.fuel_type,
    'odometer_km', v.odometer_km,
    'price', jsonb_build_object(
      'total_drive_away_cents', v.total_price_cents,
      'egc_cents', v.egc_price_cents
    ),
    'description', v.public_description,
    'features', v.features,
    'imperfections', v.imperfections,
    'availability', v.availability,
    'ppsr_summary', jsonb_build_object(
      'status', v.ppsr_status,
      'checked_at', v.ppsr_checked_at
    ),
    'statutory_warranty_class', v.statutory_warranty_class,
    'branch', (
      select jsonb_build_object('name', b.name, 'address', b.address, 'state', b.state, 'phone', b.phone)
      from public.branches b where b.id = v.branch_id
    ),
    'media', coalesce(
      (select jsonb_agg(jsonb_build_object('storage_key', m.storage_key, 'alt_text', m.alt_text) order by m.sort_order)
       from public.vehicle_media m where m.vehicle_id = v.id and m.is_public = true),
      '[]'::jsonb
    )
  )
  from public.vehicles v
  where v.dealership_id = private.resolve_host(p_host)
    and v.slug = p_slug
    and v.publication_status = 'published';
$$;
