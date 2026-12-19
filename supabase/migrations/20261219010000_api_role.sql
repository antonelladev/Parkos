begin;
create role parkos_api login noinherit;
grant authenticated to parkos_api with inherit false, set true, admin false;
commit;
