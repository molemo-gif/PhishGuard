create extension if not exists pg_cron;
select cron.schedule('phishguard-retention', '15 0 * * *', $$select private.purge_expired_data()$$);
