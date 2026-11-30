-- Hub IDs remain stable for existing bookings, vehicles, and charging points.
create function app.apply_demo_hub_locations()
returns void language sql set search_path = '' as $$
  update app.hubs as hub
  set name = location.name,
      latitude = location.latitude,
      longitude = location.longitude,
      address = location.address
  from (values
    -- KTX ĐHQG Khu A, at the dormitory's published Plus Code 7P28VRH4+7G.
    -- https://www.google.com/maps?q=KTX+khu+A%2C+%C4%90%C3%B4ng+H%C3%B2a%2C+D%C4%A9+An%2C+B%C3%ACnh+D%C6%B0%C6%A1ng
    -- https://www.ktxhcm.edu.vn/contact
    ('ktx-a', 'KTX ĐHQG', 10.8781875, 106.8063125, 'Tạ Quang Bửu, Linh Xuân, TP. Hồ Chí Minh'),
    -- Bách khoa dormitory at 497 Hòa Hảo, pinned at the building.
    -- https://sv.ktxbk.vn/
    -- https://www.foody.vn/ho-chi-minh/canteen-ky-tuc-xa-bach-khoa
    ('ktx-b', 'KTX Hoà Hảo', 10.76020, 106.66177, '497 Hòa Hảo, Diên Hồng, TP. Hồ Chí Minh'),
    -- https://www.openstreetmap.org/?mlat=10.8662864&mlon=106.8012088
    ('metro', 'Ga Metro ĐHQG', 10.8662864, 106.8012088, 'Võ Nguyên Giáp, đối diện Suối Tiên, TP. Hồ Chí Minh'),
    -- https://www.openstreetmap.org/node/4531657492
    ('hcmut', 'Trường ĐH Bách khoa — Dĩ An', 10.8797358, 106.8061911, 'Khu phố Tân Lập, Đông Hòa, TP. Hồ Chí Minh'),
    -- https://hcmut.edu.vn/contact?lang=en
    -- https://gis.hcmuaf.edu.vn/data/file/KhoaLuanTotNghiep_DH12GI/ThuyKieu.pdf
    ('hcmut-ltk', 'Trường ĐH Bách khoa — Lý Thường Kiệt', 10.772662, 106.658695, '268 Lý Thường Kiệt, Diên Hồng, TP. Hồ Chí Minh')
  ) as location(id, name, latitude, longitude, address)
  where hub.id = location.id;
$$;

alter function app.restore_demo() rename to restore_demo_before_hub_locations;
create function app.restore_demo()
returns void language plpgsql set search_path = '' as $$
begin
  perform app.restore_demo_before_hub_locations();
  perform app.apply_demo_hub_locations();
end $$;

revoke all on function app.apply_demo_hub_locations(), app.restore_demo() from public, anon, authenticated;

select app.apply_demo_hub_locations();
update app.demo_state set revision = revision + 1 where singleton;
