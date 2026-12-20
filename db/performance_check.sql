-- Aggregate monitoring only. No statement text, tokens or customer data.
select relname,n_live_tup,seq_scan,idx_scan,last_autoanalyze
from pg_stat_user_tables where schemaname='colae' order by seq_scan desc;
select relname,indexrelname,idx_scan,pg_size_pretty(pg_relation_size(indexrelid))
from pg_stat_user_indexes where schemaname='colae' order by idx_scan desc;
select queryid,calls,round(mean_exec_time::numeric,2) as mean_ms,round(total_exec_time::numeric,2) as total_ms
from extensions.pg_stat_statements where userid='colae_app'::regrole order by total_exec_time desc limit 15;
