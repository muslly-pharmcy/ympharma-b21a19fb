-- Disposable synthetic catalogue only.
CREATE ROLE qa_anon NOLOGIN;
CREATE ROLE qa_authenticator NOINHERIT LOGIN PASSWORD 'synthetic-fixture-only';
GRANT qa_anon TO qa_authenticator;
CREATE TABLE public.catalog_products (
 id integer primary key, name_ar text, name_en text, generic_name text, brand text,
 barcode text, strength text, is_public boolean not null, status text not null
);
INSERT INTO public.catalog_products VALUES
 (1,'صنف اصطناعي 50','FixtureStrength','SyntheticIngredient',NULL,'1111111111111','50mg',true,'approved'),
 (2,'صنف اصطناعي 500','FixtureStrength','SyntheticIngredient',NULL,'2222222222222','500 mg',true,'approved'),
 (3,'صنف اصطناعي 3.5','FixtureStrength','SyntheticIngredient',NULL,'3333333333333','٣٫٥ ملغ',true,'approved'),
 (4,'صنف اصطناعي 35','FixtureStrength','SyntheticIngredient',NULL,'4444444444444','35mg',true,'approved'),
 (5,'صنف اصطناعي غير منشور','FixtureStrength','SyntheticIngredient',NULL,'5555555555555','50mg',false,'approved'),
 (6,'صنف اصطناعي مسودة','FixtureStrength','SyntheticIngredient',NULL,'6666666666666','50mg',true,'draft'),
 (7,'صنف اصطناعي مختلف','DifferentFixture','SyntheticIngredient',NULL,'7777777777777','50mg',true,'approved');
GRANT USAGE ON SCHEMA public TO qa_anon;
GRANT SELECT ON public.catalog_products TO qa_anon;
