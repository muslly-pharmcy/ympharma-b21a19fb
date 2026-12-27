// Emits read-only SQL with synthetic fixtures only. No database connection or credentials.
// node scripts/sql/ympharma-trial-balance-candidate-fixtures.mjs > /tmp/fixtures.sql
import { readFileSync } from 'node:fs'

function makeFixtureQuery(sql) {
  const start=sql.indexOf("scope AS (");
  const end=sql.indexOf("SELECT * FROM report ORDER BY");
  if(start<0||end<=start) throw new Error("Report SQL structure changed; review fixture adapter.");
  const body=sql.slice(start,end).replaceAll("ym.journal_lines","fixture_lines").replaceAll("ym.journals","fixture_journals").replaceAll("ym.accounts","fixture_accounts");
  const scenarios=[
    {name:"balanced",expected:"PROVISIONAL"},
    {name:"unbalanced",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",credit:"99.9999"},
    {name:"empty",expected:"NO_DATA",journalFilter:"WHERE false",lineFilter:"WHERE false"},
    {name:"fx",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",fx:"2"},
    {name:"wrong_currency",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",currency:"USD"},
    {name:"wrong_account",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",account:"missing"},
    {name:"orphan",expected:"ORPHAN_LINES",journalId:"missing"},
    {name:"invalid_date",expected:"INVALID_PARAMETERS",from:"2027-01-01"},
    {name:"cross_org_journal",expected:"ORPHAN_LINES",journalOrg:"other"},
    {name:"invalid_both_sides",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",debit2:"1"},
    {name:"missing_header_currency",expected:"INVALID_HEADER",headerCurrency:"NULL"},
    {name:"prior_period",expected:"PROVISIONAL",journalDate:"2025-12-31",prior:true},
    {name:"draft_only",expected:"NO_DATA",status:"draft"},
    {name:"future_only",expected:"NO_DATA",journalDate:"2027-01-01"},
    {name:"rounding_not_supported",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",round:"0.0001"},
    {name:"zero_line",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",credit:"0"},
    {name:"negative_line",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",credit:"-100"},
    {name:"nonpostable_account",expected:"INVALID_OR_UNSUPPORTED_JOURNALS",postable:"false"},
    {name:"decimal_precision",expected:"PROVISIONAL",amount:"0.0001",credit:"0.0001"},
  ];
  const queries=scenarios.map(c=>{
    const amount=c.amount??"100.0000";
    const opening=c.prior?amount:"0";
    const movement=c.prior?"0":amount;
    return `SELECT '${c.name}' AS scenario,'${c.expected}' AS expected,actual.* FROM (WITH params AS (SELECT 'org'::text AS org_id,'YER'::text AS currency,DATE '${c.from??"2026-01-01"}' AS from_date,DATE '2026-12-31' AS to_date),
fixture_journals AS (SELECT * FROM (VALUES ('${c.journalOrg??"org"}','j',DATE '${c.journalDate??"2026-12-01"}',${c.headerCurrency??"'YER'"}::text,'${c.status??"posted"}')) AS v(org_id,id,document_date,currency,status) ${c.journalFilter??""}),
fixture_accounts AS (SELECT * FROM (VALUES ('org','a','100','Cash',true),('org','b','200','Revenue',${c.postable??"true"}),('other','missing','300','Foreign account',true)) AS v(org_id,id,code,name,postable)),
fixture_lines AS (SELECT * FROM (VALUES ('org','${c.journalId??"j"}','a',${amount}::numeric,0::numeric,'YER',1::numeric,0::numeric),('org','j','${c.account??"b"}',${c.debit2??"0"}::numeric,${c.credit??amount}::numeric,'${c.currency??"YER"}',${c.fx??"1"}::numeric,${c.round??"0"}::numeric)) AS v(org_id,journal_id,account_id,debit,credit,currency_id,exchange_rate,rounding_adjustment) ${c.lineFilter??""}),
${body}SELECT status,count(account_id) AS account_rows,CASE WHEN '${c.expected}'='PROVISIONAL' THEN coalesce(count(account_id)=2 AND sum(period_debit)=sum(period_credit) AND sum(opening_net)=0 AND sum(closing_net)=0 AND max(opening_net)=${opening}::numeric AND max(period_debit)=${movement}::numeric AND max(closing_net)=${amount}::numeric,false) ELSE count(account_id)=0 END AS values_valid FROM report GROUP BY status) actual`;
  });
  return "WITH results AS (\n"+queries.join("\nUNION ALL\n")+"\n) SELECT *, status=expected AND values_valid AS passed FROM results ORDER BY scenario;";
}

const sql = readFileSync(new URL('./ympharma-trial-balance-candidate-readonly.sql', import.meta.url), 'utf8')
process.stdout.write(makeFixtureQuery(sql) + '\n')
