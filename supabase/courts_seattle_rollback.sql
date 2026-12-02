-- Undoes supabase/courts_seattle.sql (generated with it on 2026-12-01 by
-- scripts/import-courts/import-courts.mts).
--
-- Deletes the 117 courts that file adds, but keeps any of them that is in use:
-- a check-in, game, challenge, King of the Court session, home court, or any other
-- row with a foreign key to courts. Never touches courts 1-6 or manually edited rows.
--
-- Run it with: npx supabase@2.122.0 db query --linked -f supabase/courts_seattle_rollback.sql
-- Then see what's left: npx supabase@2.122.0 db query --linked "select court_id, name from public.courts where court_id > 6"
do $rollback$
declare
  fk record;
  in_use text := '';
begin
  for fk in
    select con.conrelid::regclass::text as tbl, att.attname as col
      from pg_catalog.pg_constraint as con
      join pg_catalog.pg_attribute as att
        on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
     where con.contype = 'f'
       and con.confrelid = 'public.courts'::regclass
  loop
    in_use := in_use || format(
      ' and not exists (select 1 from %s as r where r.%I = c.court_id)', fk.tbl, fk.col);
  end loop;

  execute $delete$
    delete from public.courts as c
     using (values
         ('osm', 'way/1093021586'),
         ('osm', 'way/876047775'),
         ('osm', 'way/333470143'),
         ('osm', 'way/337725911'),
         ('osm', 'way/1311924813'),
         ('osm', 'way/982157347'),
         ('seattle_parks', 'pma/400'),
         ('osm', 'way/50275560'),
         ('osm', 'way/1044484210'),
         ('osm', 'way/50536570'),
         ('osm', 'way/88013441'),
         ('osm', 'way/1110893531'),
         ('osm', 'way/382608570'),
         ('osm', 'way/876047798'),
         ('osm', 'way/359238620'),
         ('osm', 'way/159118039'),
         ('osm', 'way/25790356'),
         ('osm', 'way/876047794'),
         ('osm', 'way/337831265'),
         ('osm', 'way/50622251'),
         ('osm', 'way/363391788'),
         ('osm', 'way/1527969460'),
         ('osm', 'way/1474912521'),
         ('osm', 'way/363398045'),
         ('osm', 'way/876047779'),
         ('osm', 'way/382608569'),
         ('osm', 'way/335972974'),
         ('osm', 'way/1017472747'),
         ('osm', 'way/744766209'),
         ('osm', 'way/652571652'),
         ('osm', 'way/25788639'),
         ('osm', 'way/159930827'),
         ('osm', 'way/337447346'),
         ('seattle_parks', 'pma/329'),
         ('osm', 'way/160065059'),
         ('osm', 'way/254391955'),
         ('osm', 'way/185483734'),
         ('osm', 'way/337230189'),
         ('osm', 'way/363016657'),
         ('osm', 'way/876047797'),
         ('osm', 'way/444072752'),
         ('osm', 'way/336933271'),
         ('osm', 'way/334113670'),
         ('osm', 'way/352025782'),
         ('osm', 'way/1187338857'),
         ('seattle_parks', 'pma/456'),
         ('osm', 'way/542346575'),
         ('osm', 'way/876047776'),
         ('osm', 'way/931152536'),
         ('osm', 'way/351251264'),
         ('osm', 'way/1531780853'),
         ('osm', 'way/125916256'),
         ('osm', 'way/330261710'),
         ('osm', 'way/475161312'),
         ('osm', 'way/39271793'),
         ('osm', 'way/25810919'),
         ('osm', 'way/730946886'),
         ('osm', 'way/337531892'),
         ('osm', 'way/1218127884'),
         ('seattle_parks', 'pma/3972'),
         ('osm', 'way/876047789'),
         ('osm', 'way/895642571'),
         ('osm', 'way/351002751'),
         ('osm', 'way/185483730'),
         ('osm', 'way/1319872815'),
         ('osm', 'way/1448114488'),
         ('osm', 'way/1062615911'),
         ('osm', 'way/30199411'),
         ('osm', 'way/497330508'),
         ('osm', 'way/876047763'),
         ('osm', 'way/290618179'),
         ('osm', 'way/1229840015'),
         ('osm', 'way/107444827'),
         ('osm', 'way/876047793'),
         ('osm', 'way/159117854'),
         ('osm', 'way/506829960'),
         ('osm', 'way/876047784'),
         ('osm', 'way/427144937'),
         ('osm', 'way/337822778'),
         ('osm', 'way/1254734814'),
         ('osm', 'way/876047790'),
         ('osm', 'way/53802883'),
         ('osm', 'way/228732811'),
         ('seattle_parks', 'pma/357'),
         ('osm', 'way/160978337'),
         ('osm', 'way/771727166'),
         ('osm', 'way/1547961918'),
         ('osm', 'way/360099823'),
         ('osm', 'way/35086404'),
         ('osm', 'node/9555356617'),
         ('osm', 'way/1551412457'),
         ('osm', 'way/427227280'),
         ('osm', 'way/351229514'),
         ('osm', 'way/336467957'),
         ('osm', 'way/876047778'),
         ('osm', 'way/337115096'),
         ('osm', 'way/335842304'),
         ('osm', 'way/277744296'),
         ('osm', 'way/876047774'),
         ('osm', 'way/1380819816'),
         ('osm', 'way/909243229'),
         ('osm', 'way/1508785986'),
         ('osm', 'way/356867344'),
         ('osm', 'way/236744769'),
         ('osm', 'way/1102376560'),
         ('osm', 'way/295930176'),
         ('osm', 'way/929922629'),
         ('osm', 'way/455884688'),
         ('osm', 'way/69708558'),
         ('osm', 'way/415977343'),
         ('osm', 'way/444072860'),
         ('osm', 'way/876047783'),
         ('osm', 'node/13093870618'),
         ('osm', 'way/832394437'),
         ('osm', 'way/393874151'),
         ('osm', 'way/335849051'),
         ('osm', 'way/675720762')
           ) as v (source, source_ref)
     where c.source = v.source
       and c.source_ref = v.source_ref
       and c.court_id > 6
       and not c.manually_edited$delete$ || in_use;
end
$rollback$;
