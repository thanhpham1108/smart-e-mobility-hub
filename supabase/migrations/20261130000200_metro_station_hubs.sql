create function app.seed_metro_station_hubs()
returns void language plpgsql set search_path = '' as $$
begin
  insert into app.hubs (id, name, area, freshness, latitude, longitude, address)
  values
    -- https://mrt.com.vn/tphcm/ga-ben-thanh/
    ('metro-ben-thanh', 'Ga Metro Bến Thành', 'Metro Line 1', 'Live', 10.7707525, 106.6976235,
      'Công viên 23/9, Bến Thành, TP. Hồ Chí Minh'),
    -- https://mrt.com.vn/tphcm/ga-thao-dien/
    ('metro-thao-dien', 'Ga Metro Thảo Điền', 'Metro Line 1', 'Live', 10.8004707, 106.7336535,
      'Võ Nguyên Giáp, An Khánh, TP. Hồ Chí Minh')
  on conflict (id) do nothing;

  -- These spaces and charging points are for the SmartHub demo.
  insert into app.parking_spaces (space_id, hub_id)
  select 'park-' || hub.id || '-0' || space.number, hub.id
  from app.hubs hub cross join generate_series(1, 2) as space(number)
  where hub.id in ('metro-ben-thanh', 'metro-thao-dien')
  on conflict (space_id) do nothing;

  insert into app.charging_points (point_id, hub_id, charging_vehicle_type, status, status_observed_at, rated_power_kw)
  select 'charge-' || hub.id || '-' || lpad(point.number::text, 2, '0'), hub.id,
    case when point.number <= 8 then 'MOTORCYCLE' else 'CAR' end, 'Operational', demo.demo_time, 7
  from app.hubs hub cross join generate_series(1, 12) as point(number)
  cross join app.demo_state demo
  where demo.singleton and hub.id in ('metro-ben-thanh', 'metro-thao-dien')
  on conflict (point_id) do nothing;
end $$;

alter function app.restore_demo() rename to restore_demo_before_metro_station_hubs;
create function app.restore_demo()
returns void language plpgsql set search_path = '' as $$
begin
  perform app.restore_demo_before_metro_station_hubs();
  perform app.seed_metro_station_hubs();
end $$;

revoke all on function app.seed_metro_station_hubs(), app.restore_demo() from public, anon, authenticated;

select app.seed_metro_station_hubs();
update app.demo_state set revision = revision + 1 where singleton;
