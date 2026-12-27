-- Candidate read-only movement trial balance, not a certified financial statement.
-- Run via psql in authorized staging with -v org_id=... -v currency=... -v from_date=YYYY-MM-DD -v to_date=YYYY-MM-DD.
-- Use a scoped read role; never expose this as a service-role/browser RPC. No writes or migrations.
-- Unit exchange-rate journals only; cross-currency, fiscal carry-forward, closing and reversal semantics require review.
BEGIN TRANSACTION READ ONLY;
WITH params AS (SELECT :'org_id'::uuid AS org_id, :'currency'::text AS currency, :'from_date'::date AS from_date, :'to_date'::date AS to_date),
scope AS (
  SELECT j.org_id,j.id,j.document_date,j.currency
  FROM ym.journals j CROSS JOIN params p
  WHERE j.org_id=p.org_id AND j.currency=p.currency AND lower(j.status)='posted'
    AND j.document_date<=p.to_date
),
lines AS (
  SELECT j.id AS journal_id,j.document_date,l.account_id,l.debit,l.credit,
         l.currency_id,l.exchange_rate,l.rounding_adjustment,
         a.code,a.name,a.postable
  FROM scope j JOIN ym.journal_lines l ON l.org_id=j.org_id AND l.journal_id=j.id
  LEFT JOIN ym.accounts a ON a.org_id=l.org_id AND a.id=l.account_id
),
checks AS (
  SELECT count(*) AS journals, count(*) FILTER(WHERE NOT valid) AS invalid
  FROM (
    SELECT j.id,
      count(l.journal_id)>=2 AND
      coalesce(sum(l.debit),0)=coalesce(sum(l.credit),0) AND
      coalesce(bool_and(l.debit IS NOT NULL AND l.credit IS NOT NULL
        AND l.debit>=0 AND l.credit>=0 AND ((l.debit>0)<>(l.credit>0))
        AND l.currency_id IS NOT DISTINCT FROM j.currency
        AND l.exchange_rate IS NOT DISTINCT FROM 1::numeric
        AND l.rounding_adjustment IS NOT DISTINCT FROM 0::numeric
        AND l.postable IS TRUE),false) AS valid
    FROM scope j LEFT JOIN lines l ON l.journal_id=j.id
    GROUP BY j.id
  ) grouped
),
gate AS (
  SELECT CASE
    WHEN p.org_id IS NULL OR p.currency IS NULL OR p.currency='' OR p.from_date IS NULL OR p.to_date IS NULL OR p.from_date>p.to_date THEN 'INVALID_PARAMETERS'
    WHEN EXISTS (
      SELECT 1 FROM ym.journals j WHERE j.org_id=p.org_id AND lower(j.status)='posted'
      AND (j.currency IS NULL OR j.document_date IS NULL)
    ) THEN 'INVALID_HEADER'
    WHEN EXISTS (
      SELECT 1 FROM ym.journal_lines l
      LEFT JOIN ym.journals j ON j.org_id=l.org_id AND j.id=l.journal_id
      WHERE l.org_id=p.org_id AND j.id IS NULL
    ) THEN 'ORPHAN_LINES'
    WHEN c.invalid>0 THEN 'INVALID_OR_UNSUPPORTED_JOURNALS'
    WHEN c.journals=0 THEN 'NO_DATA'
    ELSE 'PROVISIONAL'
  END AS status FROM params p CROSS JOIN checks c
),
balances AS (
  SELECT l.account_id,l.code,l.name,
    coalesce(sum(l.debit-l.credit) FILTER(WHERE l.document_date<p.from_date),0) AS opening_net,
    coalesce(sum(l.debit) FILTER(WHERE l.document_date>=p.from_date),0) AS period_debit,
    coalesce(sum(l.credit) FILTER(WHERE l.document_date>=p.from_date),0) AS period_credit
  FROM lines l CROSS JOIN params p CROSS JOIN gate g
  WHERE g.status='PROVISIONAL'
  GROUP BY l.account_id,l.code,l.name
),
report AS (
  SELECT g.status,b.account_id,b.code,b.name,b.opening_net,b.period_debit,b.period_credit,
     b.opening_net+b.period_debit-b.period_credit AS closing_net
  FROM gate g LEFT JOIN balances b ON g.status='PROVISIONAL'
)
SELECT * FROM report ORDER BY code,account_id;
ROLLBACK;
