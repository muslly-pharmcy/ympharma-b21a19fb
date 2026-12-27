-- Disposable synthetic fixture ONLY. Same important constraints/role policy
-- as the incident-inspected database; no user records or identifiers.
CREATE ROLE fixture_guest NOLOGIN;
CREATE TABLE public.medical_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
 phone text NOT NULL CHECK (char_length(phone) BETWEEN 5 AND 40),
 request_type text NOT NULL CHECK (request_type IN ('medication','consultation','delivery','other')),
 note text CHECK (note IS NULL OR char_length(note) <= 2000),
 status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','done','archived')),
 created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.medical_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.medical_requests TO fixture_guest;
CREATE POLICY guest_insert ON public.medical_requests FOR INSERT TO fixture_guest WITH CHECK (status='new');
