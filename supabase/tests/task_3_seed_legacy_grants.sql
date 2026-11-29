CREATE ROLE task3_guest NOLOGIN;
GRANT anon TO task3_guest;
GRANT authenticated TO task3_guest;

GRANT ALL PRIVILEGES ON TABLE
  public.contests,
  public.contest_questions,
  public.contest_registrations
TO PUBLIC, anon, authenticated;

GRANT SELECT (created_by_email) ON public.contests TO PUBLIC;
GRANT INSERT (id, created_at, created_by_email) ON public.contests TO authenticated;
GRANT UPDATE (created_by_email, title, description) ON public.contests TO anon, authenticated;
CREATE ROLE task3_leaky_reader NOLOGIN;
GRANT task3_leaky_reader TO authenticated;
GRANT SELECT (created_by_email) ON public.contests TO task3_leaky_reader;
GRANT UPDATE (id) ON public.contest_questions TO authenticated;

DO $$
BEGIN
  IF NOT has_table_privilege('anon', 'public.contests', 'DELETE') THEN
    RAISE EXCEPTION 'Legacy table grants were not seeded on contests';
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.contest_questions', 'INSERT') THEN
    RAISE EXCEPTION 'Legacy table grants were not seeded on questions';
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.contest_registrations', 'DELETE') THEN
    RAISE EXCEPTION 'Legacy table grants were not seeded on registrations';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.contests', 'id', 'INSERT') THEN
    RAISE EXCEPTION 'Legacy INSERT column grant was not seeded';
  END IF;

  IF NOT has_column_privilege('anon', 'public.contests', 'created_by_email', 'SELECT') THEN
    RAISE EXCEPTION 'Legacy PUBLIC creator email grant was not seeded';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.contests', 'title', 'UPDATE') THEN
    RAISE EXCEPTION 'Legacy UPDATE column grant was not seeded';
  END IF;

  IF NOT has_column_privilege('task3_guest', 'public.contests', 'created_by_email', 'SELECT') THEN
    RAISE EXCEPTION 'Inherited PUBLIC email grant was not seeded for task3_guest';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.contests', 'created_by', 'REFERENCES') THEN
    RAISE EXCEPTION 'Legacy REFERENCES column grant was not seeded';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.contests', 'created_by_email', 'SELECT') THEN
    RAISE EXCEPTION 'Parent-role creator email grant was not inherited by authenticated';
  END IF;

  RAISE NOTICE 'PASS: task3_leaky_reader is a parent role of authenticated with a sensitive column privilege';
  RAISE NOTICE 'PASS: Legacy table, column, PUBLIC, and inherited role grants are deliberately present before migration';
END;
$$;
