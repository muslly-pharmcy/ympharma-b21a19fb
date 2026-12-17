-- Read-only aggregate proof. Connect to the approved ISS source using local authentication.
-- No patient rows, names, credentials, contract content, or raw rates are selected.
SET NOCOUNT ON;
DECLARE @today date = CAST(GETDATE() AS date);
WITH contract_map AS (
  SELECT h.cont_an, h.cont_code, h.comp_an, h.stop_status, h.from_date, h.to_date,
    (SELECT COUNT(*) FROM dbo.customer_table c WHERE c.mcus_an=h.comp_an) AS matching_customers
  FROM dbo.HSP_contract_table h
)
SELECT COUNT(*) AS native_contracts,
       COUNT(DISTINCT NULLIF(LTRIM(RTRIM(CONVERT(nvarchar(100),cont_code))),N'')) AS distinct_nonempty_contract_codes,
       SUM(CASE WHEN from_date IS NOT NULL AND from_date<=@today AND (to_date IS NULL OR to_date>=@today) THEN 1 ELSE 0 END) AS current_by_date_only,
       SUM(CASE WHEN matching_customers=1 THEN 1 ELSE 0 END) AS contracts_with_unique_candidate_entity,
       SUM(CASE WHEN matching_customers<>1 THEN 1 ELSE 0 END) AS contracts_with_ambiguous_or_missing_entity
FROM contract_map;
SELECT COUNT(*) AS native_degrees,
       COUNT(DISTINCT l.cont_level_an) AS distinct_native_degree_ids,
       SUM(CASE WHEN c.cont_an IS NULL THEN 1 ELSE 0 END) AS missing_contract,
       SUM(CASE WHEN l.person_item_ded_ratio IS NOT NULL AND l.people_item_ded_ratio IS NOT NULL AND l.person_item_ded_ratio<>l.people_item_ded_ratio THEN 1 ELSE 0 END) AS differing_primary_dependent_medication_ratios,
       SUM(CASE WHEN l.person_item_ded_ratio BETWEEN 0 AND 1 THEN 1 ELSE 0 END) AS primary_raw_ratio_up_to_one,
       SUM(CASE WHEN l.people_item_ded_ratio BETWEEN 0 AND 1 THEN 1 ELSE 0 END) AS dependent_raw_ratio_up_to_one
FROM dbo.HSP_contract_level_table l LEFT JOIN dbo.HSP_contract_table c ON c.cont_an=l.cont_an;
SELECT COALESCE(CONVERT(nvarchar(24),stop_status),N'unknown') AS stored_contract_stop_flag, COUNT(*) AS total
FROM dbo.HSP_contract_table GROUP BY stop_status ORDER BY stop_status;