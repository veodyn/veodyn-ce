INSERT INTO capture_expectation
  (org_slug, feed_id, expected_interval_seconds, set_by_user_id, alert_id, alert_query_id)
VALUES
  ('default', '__TABLENAME_bikeshare_availability__', 900, __ADMIN_USER_ID__, NULL, NULL),
  ('default', '__TABLENAME_bikeshare_stations__', 86400, __ADMIN_USER_ID__, NULL, NULL),
  ('default', '__TABLENAME_transit_vehicles__', 300, __ADMIN_USER_ID__, NULL, NULL),
  ('default', '__TABLENAME_weather_history__', 3600, __ADMIN_USER_ID__, NULL, NULL)
ON CONFLICT (org_slug, feed_id) DO NOTHING;

INSERT INTO published_feed
  (org_slug, slug, revision, query_id, standard, version, entity, static_gtfs_ref,
   source_column, column_map, on_error, last_good_max_age_seconds, visibility,
   created_by_user_id)
VALUES
  ('default', 'transit-vehicle-positions', 1, __QID_transit_vehicles__,
   'gtfs-rt', '2.0', 'vehicle_position', 'https://example.org/static/gtfs.zip',
   NULL,
   '{"vehicle_id": "vehicle_id", "route_id": "route_id", "latitude": "latitude", "longitude": "longitude", "bearing": "bearing"}'::jsonb,
   'block', NULL, 'private', __ADMIN_USER_ID__)
ON CONFLICT (org_slug, slug) DO NOTHING;

INSERT INTO tag_assignment (org_slug, object_type, object_id, tag) VALUES
  ('default', 'dataset', '__TABLENAME_bikeshare_stations__', 'domain:micromobility'),
  ('default', 'dataset', '__TABLENAME_bikeshare_availability__', 'domain:micromobility'),
  ('default', 'dataset', '__TABLENAME_transit_vehicles__', 'domain:transit'),
  ('default', 'dataset', '__TABLENAME_weather_history__', 'domain:weather'),
  ('default', 'dataset', '__TABLENAME_bikeshare_availability__', 'reference'),
  ('default', 'dataset', '__TABLENAME_transit_vehicles__', 'reference')
ON CONFLICT (org_slug, object_type, object_id, tag) DO NOTHING;
