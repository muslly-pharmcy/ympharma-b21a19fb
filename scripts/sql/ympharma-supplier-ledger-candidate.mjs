// Supplier statement candidate. Uses canonical payables mapping and shared ledger validation.
// Generates read-only SQL only; no connection or posting. Use authorized scoped read role.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { ledgerBody } from './ympharma-account-ledger-candidate.mjs'

export function supplierBody(source,makeLedgerBody) {
  function replaceOnce(s,from,to) {
    if(s.split(from).length!==2)throw new Error('Review changed report structure: '+from)
    return s.replace(from,to)
  }
  let body=makeLedgerBody(source)
  body=replaceOnce(body,'SELECT j.org_id,j.id,j.document_date,j.currency','SELECT j.org_id,j.id,j.document_date,j.currency,j.supplier_id,j.cost_center_id')
  body=replaceOnce(body,'l.currency_id,l.exchange_rate,l.rounding_adjustment,','l.currency_id,l.exchange_rate,l.rounding_adjustment,l.supplier_id,j.supplier_id AS header_supplier_id,j.cost_center_id,')
  const cut=body.indexOf('account_scope AS (')
  if(cut<0)throw new Error('Review account scope')
  const before=body.slice(0,cut)
  let after=body.slice(cut)
  after=after.replaceAll('FROM lines l','FROM supplier_lines l')
  after=replaceOnce(after,"WHEN p.account_id IS NULL THEN 'INVALID_PARAMETERS'","WHEN p.supplier_id IS NULL THEN 'INVALID_PARAMETERS'")
  after=replaceOnce(after,"WHEN g.status NOT IN ('PROVISIONAL','NO_DATA') THEN g.status",`WHEN g.status NOT IN ('PROVISIONAL','NO_DATA') THEN g.status
    WHEN p.account_id IS NULL OR NOT EXISTS (SELECT 1 FROM account_scope) THEN 'PAYABLES_MAPPING_UNAVAILABLE'
    WHEN NOT EXISTS (SELECT 1 FROM ym.parties s WHERE s.org_id=p.org_id AND s.id=p.supplier_id AND s.kind='supplier') THEN 'SUPPLIER_NOT_VISIBLE'
    WHEN EXISTS (
      SELECT 1 FROM lines l
      WHERE (l.account_id=p.account_id AND (l.supplier_id IS NULL OR l.supplier_id IS DISTINCT FROM l.header_supplier_id OR NOT EXISTS (
        SELECT 1 FROM ym.parties s JOIN ym.cost_centers c ON c.org_id=s.org_id AND c.branch_id=s.branch_id
        WHERE s.org_id=p.org_id AND s.id=l.supplier_id AND s.kind='supplier' AND c.id=l.cost_center_id
      ))) OR (l.account_id<>p.account_id AND l.supplier_id IS NOT NULL)
    ) THEN 'INVALID_SUPPLIER_ATTRIBUTION'`)
  return before+`supplier_lines AS (
  SELECT l.* FROM lines l CROSS JOIN params p
  WHERE l.account_id=p.account_id AND l.supplier_id=p.supplier_id
),
`+after
}

export function supplierLedgerSql(source) {
  return "BEGIN TRANSACTION READ ONLY;\nWITH input AS (SELECT :'org_id'::uuid AS org_id, :'currency'::text AS currency, :'from_date'::date AS from_date, :'to_date'::date AS to_date, :'supplier_id'::uuid AS supplier_id),\nparams AS (SELECT i.*,(SELECT m.account_id FROM ym.account_mappings m WHERE m.org_id=i.org_id AND m.purpose='payables') AS account_id FROM input i),\n" + supplierBody(source,ledgerBody) + "SELECT status,row_kind,journal_id,document_date,debit,credit,-running_net AS payable_balance FROM ledger ORDER BY document_date NULLS LAST,sort_order,journal_id;\nROLLBACK;\n"
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source=readFileSync(new URL('./ympharma-trial-balance-candidate-readonly.sql',import.meta.url),'utf8')
  process.stdout.write(supplierLedgerSql(source))
}
