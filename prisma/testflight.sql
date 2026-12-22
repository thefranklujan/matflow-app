-- Private TestFlight schema only. Provisioned by the database owner alongside
-- the student tables, never included in the production Prisma migrations.
CREATE TABLE matflow_beta."TestFlightInvite" (
  digest text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  claimed_at timestamptz
);
REVOKE ALL ON matflow_beta."TestFlightInvite" FROM PUBLIC, anon, authenticated, matflow_phone;
GRANT SELECT, UPDATE (claimed_at) ON matflow_beta."TestFlightInvite" TO matflow_phone;
