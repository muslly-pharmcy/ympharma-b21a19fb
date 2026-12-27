// Read-only account statement candidate. Reuse the trial-balance validation CTE.
// This module generates SQL only; it does not connect to a database.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function ledgerBody(source) {
  const start=source.indexOf('scope AS (');
  const end=source.indexOf('balances AS (');
  if(start<0||end<=start||!source.slice(start,end).trim().endsWith(',')) throw new Error('Review changed trial balance CTE');
  return source.slice(start,end)+`account_scope AS (
  SELECT a.id,a.code,a.name FROM ym.accounts a CROSS JOIN params p
  WHERE a.org_id=p.org_id AND a.id=p.account_id
),
ledger_gate AS (
  SELECT CASE
    WHEN p.account_id IS NULL THEN 'INVALID_PARAMETERS'
    WHEN g.status NOT IN ('PROVISIONAL','NO_DATA') THEN g.status
    WHEN NOT EXISTS (SELECT 1 FROM account_scope) THEN 'ACCOUNT_NOT_VISIBLE'
    WHEN NOT EXISTS (SELECT 1 FROM lines l WHERE l.account_id=p.account_id) THEN 'NO_DATA'
    ELSE 'PROVISIONAL'
  END AS status FROM gate g CROSS JOIN params p
),
opening AS (
  SELECT coalesce(sum(l.debit-l.credit),0) AS opening_net
  FROM lines l CROSS JOIN params p
  WHERE l.account_id=p.account_id AND l.document_date<p.from_date
),
movements AS (
  SELECT l.journal_id,l.document_date,sum(l.debit) AS debit,sum(l.credit) AS credit
  FROM lines l CROSS JOIN params p CROSS JOIN ledger_gate g
  WHERE g.status='PROVISIONAL' AND l.account_id=p.account_id AND l.document_date>=p.from_date
  GROUP BY l.journal_id,l.document_date
),
running AS (
  SELECT m.*,o.opening_net+sum(m.debit-m.credit) OVER (
    ORDER BY m.document_date,m.journal_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS running_net FROM movements m CROSS JOIN opening o
),
ledger AS (
  SELECT g.status,'opening'::text AS row_kind,NULL AS journal_id,p.from_date AS document_date,
     0::numeric AS debit,0::numeric AS credit,o.opening_net AS running_net,0 AS sort_order
  FROM ledger_gate g CROSS JOIN opening o CROSS JOIN params p WHERE g.status='PROVISIONAL'
  UNION ALL
  SELECT 'PROVISIONAL','movement',r.journal_id,r.document_date,r.debit,r.credit,r.running_net,1
  FROM running r
  UNION ALL
  SELECT g.status,'status',NULL,NULL,NULL,NULL,NULL,0 FROM ledger_gate g WHERE g.status<>'PROVISIONAL'
)
`;
}

export function accountLedgerSql(source) {
  return "BEGIN TRANSACTION READ ONLY;\nWITH params AS (SELECT :'org_id'::uuid AS org_id, :'currency'::text AS currency, :'from_date'::date AS from_date, :'to_date'::date AS to_date, :'account_id'::uuid AS account_id),\n" + ledgerBody(source) + "SELECT status,row_kind,journal_id,document_date,debit,credit,running_net FROM ledger ORDER BY document_date NULLS LAST,sort_order,journal_id;\nROLLBACK;\n"
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = readFileSync(new URL('./ympharma-trial-balance-candidate-readonly.sql', import.meta.url), 'utf8')
  process.stdout.write(accountLedgerSql(source))
}
