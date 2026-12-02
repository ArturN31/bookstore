CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx
    ON public.audit_logs (created_at);

SELECT cron.schedule(
    'audit-logs-retention',
    '0 12 * * *',
    $$DELETE FROM public.audit_logs
      WHERE created_at < now() - interval '90 days'$$
);
