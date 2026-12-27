// Read-only synthetic supplier statement tests. No database connection.
import { readFileSync } from 'node:fs'
import { ledgerBody } from './ympharma-account-ledger-candidate.mjs'
import { supplierBody } from './ympharma-supplier-ledger-candidate.mjs'

function supplierFixtures(source,makeLedger,makeSupplier){
 const body=makeSupplier(source,makeLedger).replaceAll("ym.journal_lines","fixture_lines").replaceAll("ym.journals","fixture_journals").replaceAll("ym.accounts","fixture_accounts").replaceAll("ym.parties","fixture_parties").replaceAll("ym.cost_centers","fixture_centers");
 const cases=[
 {name:"purchase_payment",expected:"PROVISIONAL",expectedRows:"opening:100.0000,movement:150.0000,movement:120.0000"},
 {name:"second_supplier",expected:"PROVISIONAL",supplier:"s2",expectedRows:"opening:0.0000,movement:999.0000"},
 {name:"unknown_supplier",expected:"SUPPLIER_NOT_VISIBLE",supplier:"missing"},
 {name:"other_org_supplier",expected:"SUPPLIER_NOT_VISIBLE",supplier:"other"},
 {name:"not_supplier",expected:"SUPPLIER_NOT_VISIBLE",supplier:"customer"},
 {name:"no_mapping",expected:"PAYABLES_MAPPING_UNAVAILABLE",noMap:true},
 {name:"missing_tag",expected:"INVALID_SUPPLIER_ATTRIBUTION",tag:"NULL"},
 {name:"mismatched_tag",expected:"INVALID_SUPPLIER_ATTRIBUTION",tag:"'s2'"},
 {name:"non_control_tag",expected:"INVALID_SUPPLIER_ATTRIBUTION",extraTag:"'s1'"},
 {name:"branch_mismatch",expected:"INVALID_SUPPLIER_ATTRIBUTION",branch:"b2"},
 {name:"unbalanced",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",credit:"49"},
 {name:"no_activity",expected:"NO_DATA",supplier:"s3"},
 {name:"opening_only",expected:"PROVISIONAL",end:"2026-01-01",expectedRows:"opening:100.0000"},
 {name:"future_payment",expected:"PROVISIONAL",future:true,expectedRows:"opening:100.0000,movement:150.0000"}
 ];
 return "WITH results AS (\n"+cases.map(c=>`SELECT '${c.name}' AS scenario,'${c.expected}' AS expected,actual.* FROM (WITH params AS (SELECT 'org'::text AS org_id,'YER'::text AS currency,DATE '2026-01-01' AS from_date,DATE '${c.end??"2026-12-31"}' AS to_date,'${c.supplier??"s1"}'::text AS supplier_id,${c.noMap?"NULL":"'ap'"}::text AS account_id),
fixture_journals AS (SELECT * FROM (VALUES ('org','j0',DATE '2025-12-31','YER','posted','s1','c1'),('org','j1',DATE '2026-01-02','YER','posted','s1','c1'),('org','j2',DATE '${c.future?"2027-01-01":"2026-01-03"}','YER','posted','s1','c1'),('org','j3',DATE '2026-01-04','YER','posted','s2','c1')) AS v(org_id,id,document_date,currency,status,supplier_id,cost_center_id)),
fixture_accounts AS (SELECT * FROM (VALUES ('org','ap','200','AP',true),('org','cash','100','Cash',true)) AS v(org_id,id,code,name,postable)),
fixture_parties AS (SELECT * FROM (VALUES ('org','s1','supplier','${c.branch??"b1"}'),('org','s2','supplier','b1'),('org','s3','supplier','b1'),('org','customer','customer','b1'),('other','other','supplier','b1')) AS v(org_id,id,kind,branch_id)),
fixture_centers AS (SELECT * FROM (VALUES ('org','c1','b1')) AS v(org_id,id,branch_id)),
fixture_lines AS (SELECT * FROM (VALUES ('org','j0','cash',100::numeric,0::numeric,'YER',1::numeric,0::numeric,NULL::text),('org','j0','ap',0,100,'YER',1,0,'s1'),('org','j1','cash',50,0,'YER',1,0,${c.extraTag??"NULL"}),('org','j1','ap',0,${c.credit??"50"},'YER',1,0,${c.tag??"'s1'"}),('org','j2','ap',30,0,'YER',1,0,'s1'),('org','j2','cash',0,30,'YER',1,0,NULL),('org','j3','cash',999,0,'YER',1,0,NULL),('org','j3','ap',0,999,'YER',1,0,'s2')) AS v(org_id,journal_id,account_id,debit,credit,currency_id,exchange_rate,rounding_adjustment,supplier_id)),
${body}SELECT status,count(*) AS rows,CASE WHEN '${c.expected}'='PROVISIONAL' THEN coalesce(string_agg(row_kind||':'||to_char(-running_net,'FM999999999999990.0000'),',' ORDER BY document_date,sort_order,journal_id)='${c.expectedRows??""}',false) ELSE count(*)=1 AND bool_and(row_kind='status' AND running_net IS NULL AND debit IS NULL AND credit IS NULL) END AS values_valid FROM ledger GROUP BY status) actual`).join("\nUNION ALL\n")+"\n) SELECT *,status=expected AND values_valid AS passed FROM results ORDER BY scenario;";
}

process.stdout.write(supplierFixtures(readFileSync(new URL('./ympharma-trial-balance-candidate-readonly.sql',import.meta.url),'utf8'),ledgerBody,supplierBody)+'\n')
