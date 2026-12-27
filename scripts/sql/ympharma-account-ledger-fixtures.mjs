// Emits SQL for synthetic account-ledger fixtures. No database connection.
import { readFileSync } from 'node:fs'
import { ledgerBody } from './ympharma-account-ledger-candidate.mjs'

function ledgerFixtures(source, makeBody) {
  const body=makeBody(source).replaceAll("ym.journal_lines","fixture_lines").replaceAll("ym.journals","fixture_journals").replaceAll("ym.accounts","fixture_accounts");
  const cases=[
    {name:"running_order",expected:"PROVISIONAL",expectedRows:"opening:40.0000,movement:50.1000,movement:47.9000",account:"a"},
    {name:"credit_account",expected:"PROVISIONAL",expectedRows:"opening:-40.0000,movement:-50.1000,movement:-47.9000",account:"b"},
    {name:"opening_only",expected:"PROVISIONAL",expectedRows:"opening:40.0000",end:"2026-01-01"},
    {name:"empty_account",expected:"NO_DATA"},
    {name:"unknown_account",expected:"ACCOUNT_NOT_VISIBLE",account:"missing"},
    {name:"other_org_account",expected:"ACCOUNT_NOT_VISIBLE",account:"foreign"},
    {name:"invalid_account",expected:"INVALID_PARAMETERS",accountNull:true},
    {name:"invalid_date",expected:"INVALID_PARAMETERS",from:"2027-01-01"},
    {name:"unbalanced",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",credit:"10.0000"},
    {name:"unsupported_fx",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",fx:"2"},
    {name:"different_currency",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",lineCurrency:"USD"},
    {name:"orphan_line",expected:"ORPHAN_LINES",lineJournal:"missing"},
    {name:"no_journals",expected:"NO_DATA",empty:true},
    {name:"draft_excluded",expected:"PROVISIONAL",expectedRows:"opening:40.0000,movement:37.8000",draft:true},
    {name:"future_excluded",expected:"PROVISIONAL",expectedRows:"opening:40.0000,movement:50.1000",future:true}
  ];
  return "WITH results AS (\n"+cases.map(c=>{
    const account=c.name==="empty_account"?"unused":c.account??"a";
    // Dates and amounts are constants from the synthetic fixture definitions, never user input.
    return `SELECT '${c.name}' AS scenario,'${c.expected}' AS expected,actual.* FROM (WITH params AS (SELECT 'org'::text AS org_id,'YER'::text AS currency,DATE '${c.from??"2026-01-01"}' AS from_date,DATE '${c.end??"2026-12-31"}' AS to_date,${c.accountNull?"NULL":"'"+account+"'"}::text AS account_id),
fixture_journals AS (SELECT * FROM (VALUES ('org','j0',DATE '2025-12-31','YER','posted'),('org','j1',DATE '2026-01-02','YER','${c.draft?"draft":"posted"}'),('org','j2',DATE '${c.future?"2027-01-01":"2026-01-02"}','YER','posted'),('other','j1',DATE '2026-01-02','YER','posted')) AS v(org_id,id,document_date,currency,status) ${c.empty?"WHERE false":""}),
fixture_accounts AS (SELECT * FROM (VALUES ('org','a','100','Cash',true),('org','b','200','Revenue',true),('org','unused','300','Unused',true),('other','foreign','400','Other',true),('other','a','100','Other Cash',true)) AS v(org_id,id,code,name,postable)),
fixture_lines AS (SELECT * FROM (VALUES ('org','j0','a',40::numeric,0::numeric,'YER',1::numeric,0::numeric),('org','j0','b',0,40,'YER',1,0),('org','${c.lineJournal??"j1"}','a',10.1,0,'YER',1,0),('org','j1','b',0,${c.credit??"10.1"},'${c.lineCurrency??"YER"}',${c.fx??"1"},0),('org','j2','a',0,2.2,'YER',1,0),('org','j2','b',2.2,0,'YER',1,0),('other','j1','a',999,0,'YER',1,0)) AS v(org_id,journal_id,account_id,debit,credit,currency_id,exchange_rate,rounding_adjustment) ${c.empty?"WHERE false":""}),
${body}SELECT status,count(*) AS rows,CASE WHEN '${c.expected}'='PROVISIONAL' THEN coalesce(string_agg(row_kind||':'||to_char(running_net,'FM999999999999990.0000'),',' ORDER BY document_date,sort_order,journal_id)='${c.expectedRows??""}',false) ELSE count(*)=1 AND bool_and(row_kind='status' AND running_net IS NULL AND debit IS NULL AND credit IS NULL) END AS values_valid FROM ledger GROUP BY status) actual`;
  }).join("\nUNION ALL\n")+"\n) SELECT *,status=expected AND values_valid AS passed FROM results ORDER BY scenario;";
}

process.stdout.write(ledgerFixtures(readFileSync(new URL('./ympharma-trial-balance-candidate-readonly.sql',import.meta.url),'utf8'),ledgerBody)+'\n')
