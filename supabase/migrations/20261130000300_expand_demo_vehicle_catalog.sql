create function app.seed_expanded_demo_vehicles()
returns void language plpgsql set search_path = '' as $$
declare
  demo_now timestamptz;
  vehicle record;
  bay_id text;
begin
  select demo_time into demo_now from app.demo_state where singleton for update;
  if not found then return; end if;

  update app.vehicles
  set name = garage.name, photo_key = garage.photo_key
  from (values
    ('private-student-01', 'VinFast Klara S', 'student-e-scooter'),
    ('private-student-car-01', 'VinFast VF 3', 'vinfast-vf3')
  ) as garage(id, name, photo_key)
  where app.vehicles.vehicle_id = garage.id
    and app.vehicles.kind = 'PRIVATE'
    and app.vehicles.student_id = 'demo-student';

  for vehicle in
    select * from (values
      ('rental-ben-thanh-vf3', 'metro-ben-thanh', 'VinFast VF 3', 'CAR', 'CAR', 87, 'vinfast-vf3'),
      ('rental-ben-thanh-klara', 'metro-ben-thanh', 'VinFast Klara', 'ELECTRIC_MOTORCYCLE', 'MOTORCYCLE', 76, 'campus-e-scooter-a'),
      ('rental-thao-dien-vf7', 'metro-thao-dien', 'VinFast VF 7 Eco', 'CAR', 'CAR', 83, 'guest-adjust-ev'),
      ('rental-thao-dien-verve', 'metro-thao-dien', 'Trek Verve E-bike', 'ELECTRIC_BICYCLE', 'MOTORCYCLE', 74, 'campus-e-bike'),
      ('rental-metro-yadea', 'metro', 'Yadea G5', 'ELECTRIC_MOTORCYCLE', 'MOTORCYCLE', 79, 'campus-e-scooter-b'),
      ('rental-dian-verve', 'hcmut', 'Trek Verve E-bike', 'ELECTRIC_BICYCLE', 'MOTORCYCLE', 88, 'campus-e-bike')
    ) as fleet(id, hub_id, name, vehicle_type, charging_type, battery, photo_key)
  loop
    -- Give each rental vehicle a bay so it does not consume an existing free space.
    bay_id := 'park-' || vehicle.id;
    insert into app.parking_spaces (space_id, hub_id)
    values (bay_id, vehicle.hub_id) on conflict (space_id) do nothing;

    insert into app.vehicles (vehicle_id, kind, name, vehicle_type, charging_vehicle_type, current_hub_id,
      parking_space_id, battery_level, status, last_updated, photo_key)
    values (vehicle.id, 'SHARED', vehicle.name, vehicle.vehicle_type, vehicle.charging_type, vehicle.hub_id,
      bay_id, vehicle.battery, 'AVAILABLE', demo_now, vehicle.photo_key)
    on conflict (vehicle_id) do nothing;
  end loop;
end $$;

alter function app.restore_demo() rename to restore_demo_before_expanded_vehicles;
create function app.restore_demo()
returns void language plpgsql set search_path = '' as $$
begin
  perform app.restore_demo_before_expanded_vehicles();
  perform app.seed_expanded_demo_vehicles();
end $$;

revoke all on function app.seed_expanded_demo_vehicles(), app.restore_demo() from public, anon, authenticated;

select app.seed_expanded_demo_vehicles();
update app.demo_state set revision = revision + 1 where singleton;
