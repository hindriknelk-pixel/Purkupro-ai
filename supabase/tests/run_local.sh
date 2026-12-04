#!/usr/bin/env bash
# Runs the access-rule tests in a throwaway Postgres (no Supabase needed).
# Usage: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
psql -v ON_ERROR_STOP=1 -q -c "drop database if exists pp_test" -c "create database pp_test"
psql -v ON_ERROR_STOP=1 -q -d pp_test -f tests/supabase_stub.sql -f migrations/0001_init.sql -f migrations/0002_grants.sql -f migrations/0003_roles.sql -f migrations/0005_typed_sites.sql -f migrations/0006_bug_reports.sql -f migrations/0007_storage.sql -f migrations/0008_work_cars.sql -f migrations/0009_chat_push.sql -f migrations/0010_vacations.sql -f migrations/0011_bug_alerts.sql -f migrations/0012_last_seen.sql -f migrations/0013_car_driver.sql -f migrations/0014_car_users.sql -f migrations/0015_car_vin.sql -f migrations/0016_contacts.sql -f migrations/0017_shown_role.sql -f migrations/0018_machine_remove.sql -f migrations/0019_staff_sites.sql -f tests/rls_test.sql -f tests/roles_test.sql -f tests/sites_test.sql -f tests/bugs_test.sql -f tests/storage_test.sql -f tests/push_test.sql -f tests/vacations_test.sql -f tests/bug_alerts_test.sql -f tests/last_seen_test.sql -f tests/car_users_test.sql -f tests/contacts_test.sql -f tests/shown_role_test.sql -f tests/machine_remove_test.sql -f tests/staff_sites_test.sql 2>&1 | grep -E "ok:|FAILED|ERROR" | sed 's/.*NOTICE: *//'
