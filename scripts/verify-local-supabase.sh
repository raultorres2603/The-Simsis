#!/usr/bin/env bash
# Verify the real local Supabase stack: sign-up, email confirmation, sign-in,
# own-row writes/reads, and cross-user RLS denial through the HTTP APIs.
#
# Requires a running stack (`supabase start --eager --runtime podman`).
# Reads the API URL, publishable key, and mail-catcher URL from `supabase status`.
# Override with SUPABASE_LOCAL_API_URL, SUPABASE_LOCAL_PUBLISHABLE_KEY, and
# SUPABASE_LOCAL_MAILPIT_URL. Never uses the service-role key.
set -euo pipefail

cd "$(dirname "$0")/.."

status_json=$(supabase status --output-format json)

read_env() {
  python3 -c 'import json,sys; print(json.load(sys.stdin)["env"].get(sys.argv[1], ""))' "$1" <<<"$status_json"
}

API_URL=${SUPABASE_LOCAL_API_URL:-$(read_env API_URL)}
PK=${SUPABASE_LOCAL_PUBLISHABLE_KEY:-$(read_env PUBLISHABLE_KEY)}
MAILPIT_URL=${SUPABASE_LOCAL_MAILPIT_URL:-$(read_env MAILPIT_URL)}
: "${API_URL:?missing API_URL}"
: "${PK:?missing PUBLISHABLE_KEY}"
: "${MAILPIT_URL:?missing MAILPIT_URL}"

SUFFIX=$(date +%s)
ALICE="alice.${SUFFIX}@example.test"
BOB="bob.${SUFFIX}@example.test"
PASSWORD='CorrectHorse1!'

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# sql_json <sql> -> one compact JSON object from `supabase db query`, parsed from the
# CLI output (it prefixes a "Target:" line). Used only for read-only schema assertions.
sql_json() {
  local raw
  raw=$(supabase db query --output-format json "$1" 2>/dev/null) ||
    fail "schema assertion query failed: $1"
  python3 -c '
import json, sys
text = sys.stdin.read()
start = text.find("{")
if start < 0:
    raise SystemExit("no JSON in supabase db query output")
print(json.dumps(json.loads(text[start:])))
' <<<"$raw"
}

# curl_split <method> <path> [curl args...] -> sets BODY and CODE
curl_split() {
  local method=$1 path=$2
  shift 2
  local out
  out=$(curl -sS -w '\n%{http_code}' -X "$method" "$API_URL$path" \
    -H "apikey: $PK" -H 'Content-Type: application/json' "$@")
  CODE=${out##*$'\n'}
  BODY=${out%$'\n'*}
}

mail_token_for() {
  local address=$1 id token
  id=$(curl -sS "$MAILPIT_URL/api/v1/messages?limit=50" | python3 -c '
import json, sys
address = sys.argv[1]
messages = json.load(sys.stdin)["messages"]
match = [m for m in messages if any(t["Address"] == address for t in m["To"])]
print(match[0]["ID"] if match else "")
' "$address")
  [ -n "$id" ] || fail "no confirmation email for $address"
  token=$(curl -sS "$MAILPIT_URL/api/v1/message/$id" | python3 -c '
import json, re, sys
message = json.load(sys.stdin)
body = message.get("Text") or message.get("HTML") or ""
match = re.search(r"token=([a-f0-9]+)", body)
print(match.group(1) if match else "")
')
  [ -n "$token" ] || fail "no confirmation token in email for $address"
  printf '%s' "$token"
}

sign_up_and_confirm() {
  local email=$1 id token code
  curl_split POST '/auth/v1/signup' -d "{\"email\":\"$email\",\"password\":\"$PASSWORD\"}"
  [ "$CODE" = 200 ] || fail "signup $email returned $CODE: $BODY"
  id=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])' <<<"$BODY")
  echo "PASS signup $email -> HTTP 200 (id $id, confirmation pending)" >&2

  token=$(mail_token_for "$email")
  code=$(curl -sS -o /dev/null -w '%{http_code}' \
    "$API_URL/auth/v1/verify?token=$token&type=signup&redirect_to=http://localhost:5173")
  [ "$code" = 303 ] || fail "email confirmation for $email returned $code"
  echo "PASS confirm $email via mail catcher -> HTTP 303" >&2

  curl_split POST '/auth/v1/token?grant_type=password' \
    -d "{\"email\":\"$email\",\"password\":\"$PASSWORD\"}"
  [ "$CODE" = 200 ] || fail "sign-in $email returned $CODE: $BODY"
  python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["access_token"]); print(d["user"]["id"])' <<<"$BODY"
}

echo "Local Supabase endpoint: $API_URL"
echo "Mail catcher: $MAILPIT_URL"

mapfile -t alice_session < <(sign_up_and_confirm "$ALICE")
ALICE_TOKEN=${alice_session[0]}
ALICE_ID=${alice_session[1]}
mapfile -t bob_session < <(sign_up_and_confirm "$BOB")
BOB_TOKEN=${bob_session[0]}
BOB_ID=${bob_session[1]}

curl_split POST '/rest/v1/profiles' \
  -H "Authorization: Bearer $ALICE_TOKEN" -H 'Prefer: return=representation' \
  -d "{\"id\":\"$ALICE_ID\",\"display_name\":\"Alice\",\"locale\":\"en\"}"
[ "$CODE" = 201 ] || fail "Alice profile insert returned $CODE: $BODY"
echo "PASS Alice profile insert -> HTTP 201"

curl_split POST '/rest/v1/characters' \
  -H "Authorization: Bearer $ALICE_TOKEN" -H 'Prefer: return=representation' \
  -d "{\"user_id\":\"$ALICE_ID\",\"appearance\":{\"skinTone\":1,\"hairStyle\":2,\"hairColor\":3,\"topColor\":1,\"bottomColor\":2,\"shoeColor\":0}}"
[ "$CODE" = 201 ] || fail "Alice character insert returned $CODE: $BODY"
echo "PASS Alice character insert -> HTTP 201"

curl_split POST '/rest/v1/profiles' \
  -H "Authorization: Bearer $BOB_TOKEN" -H 'Prefer: return=representation' \
  -d "{\"id\":\"$BOB_ID\",\"display_name\":\"Bob\",\"locale\":\"es\"}"
[ "$CODE" = 201 ] || fail "Bob profile insert returned $CODE: $BODY"
echo "PASS Bob profile insert -> HTTP 201"

curl_split POST '/rest/v1/characters' \
  -H "Authorization: Bearer $BOB_TOKEN" -H 'Prefer: return=representation' \
  -d "{\"user_id\":\"$BOB_ID\",\"appearance\":{\"skinTone\":0,\"hairStyle\":0,\"hairColor\":0,\"topColor\":0,\"bottomColor\":0,\"shoeColor\":0}}"
[ "$CODE" = 201 ] || fail "Bob character insert returned $CODE: $BODY"
echo "PASS Bob character insert -> HTTP 201"

# Own-row read: Alice sees exactly her profile and character.
curl_split GET "/rest/v1/profiles?select=id,display_name&id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 200 ] || fail "Alice own profile read returned $CODE: $BODY"
python3 -c 'import json,sys; rows=json.load(sys.stdin); assert len(rows)==1 and rows[0]["display_name"]=="Alice", rows' <<<"$BODY"
echo "PASS Alice own profile read -> HTTP 200, 1 row"

curl_split GET "/rest/v1/characters?select=user_id&user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 200 ] || fail "Alice own character read returned $CODE: $BODY"
python3 -c 'import json,sys; rows=json.load(sys.stdin); assert len(rows)==1, rows' <<<"$BODY"
echo "PASS Alice own character read -> HTTP 200, 1 row"

# Cross-user reads and writes must return no rows under RLS.
curl_split GET "/rest/v1/profiles?select=id,display_name&id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $BOB_TOKEN"
[ "$CODE" = 200 ] || fail "Bob cross-user profile read returned $CODE: $BODY"
python3 -c 'import json,sys; assert json.load(sys.stdin)==[], "RLS leak"' <<<"$BODY"
echo "PASS Bob cannot read Alice profile -> HTTP 200, 0 rows"

curl_split GET "/rest/v1/characters?select=user_id&user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $BOB_TOKEN"
[ "$CODE" = 200 ] || fail "Bob cross-user character read returned $CODE: $BODY"
python3 -c 'import json,sys; assert json.load(sys.stdin)==[], "RLS leak"' <<<"$BODY"
echo "PASS Bob cannot read Alice character -> HTTP 200, 0 rows"

curl_split PATCH "/rest/v1/profiles?id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $BOB_TOKEN" -H 'Prefer: return=representation' \
  -d '{"display_name":"Hacked"}'
[ "$CODE" = 200 ] || fail "Bob cross-user profile update returned $CODE: $BODY"
python3 -c 'import json,sys; assert json.load(sys.stdin)==[], "RLS leak"' <<<"$BODY"
echo "PASS Bob cannot update Alice profile -> HTTP 200, 0 rows"

# Anonymous requests have no table privileges at all.
CODE=$(curl -sS -o /tmp/supabase-anon-read.$$ -w '%{http_code}' \
  "$API_URL/rest/v1/profiles?select=id" -H "apikey: $PK")
rm -f "/tmp/supabase-anon-read.$$"
case "$CODE" in
  401|403) echo "PASS anon cannot read profiles -> HTTP $CODE" ;;
  *) fail "anon profiles read returned $CODE (expected 401 or 403)" ;;
esac

# Schema assertions (TASK-028 Slice A): the applied migrations leave authenticated holding
# exactly the documented grant set, anon holding none, and RLS/policies/triggers unchanged.
grants_sql=$(cat <<'SQL'
select json_build_object(
  'profiles_authenticated', (
    select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
    from information_schema.role_table_grants
    where grantee = 'authenticated' and table_schema = 'public' and table_name = 'profiles'
  ),
  'characters_authenticated', (
    select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
    from information_schema.role_table_grants
    where grantee = 'authenticated' and table_schema = 'public' and table_name = 'characters'
  ),
  'profiles_anon', (
    select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
    from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public' and table_name = 'profiles'
  ),
  'characters_anon', (
    select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
    from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public' and table_name = 'characters'
  ),
  'profiles_rls', (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'characters_rls', (select relrowsecurity from pg_class where oid = 'public.characters'::regclass),
  'policy_count', (
    select count(*) from pg_policies
    where schemaname = 'public' and tablename in ('profiles', 'characters')
  ),
  'trigger_count', (
    select count(*) from pg_trigger
    where not tgisinternal
      and tgrelid in ('public.profiles'::regclass, 'public.characters'::regclass)
  )
) as result
SQL
)
GRANTS=$(sql_json "$grants_sql" | python3 -c '
import json, sys
print(json.dumps(json.load(sys.stdin)["rows"][0]["result"]))
')
python3 - "$GRANTS" <<'PY' || fail "grant/RLS matrix assertion failed"
import json, sys
data = json.loads(sys.argv[1])
expected = {
    "profiles_authenticated": ["INSERT", "SELECT", "UPDATE"],
    "characters_authenticated": ["DELETE", "INSERT", "SELECT", "UPDATE"],
    "profiles_anon": [],
    "characters_anon": [],
}
for key, want in expected.items():
    got = sorted(data.get(key) or [])
    if got != want:
        raise SystemExit(f"FAIL: {key} is {got}, expected {want}")
if not data.get("profiles_rls") or not data.get("characters_rls"):
    raise SystemExit("FAIL: row level security is not enabled on both tables")
if data.get("policy_count") != 7:
    raise SystemExit(f"FAIL: expected 7 policies, found {data.get('policy_count')}")
if data.get("trigger_count") != 2:
    raise SystemExit(f"FAIL: expected 2 updated_at triggers, found {data.get('trigger_count')}")
print("PASS authenticated holds exactly select, insert, update on profiles")
print("PASS authenticated holds exactly select, insert, update, delete on characters")
print("PASS anon holds no table privileges on profiles or characters")
print("PASS RLS enabled, seven own-row policies and two triggers unchanged")
PY

# AC-16 least-privilege denial: profiles has no DELETE grant for authenticated, so PostgREST
# returns 403 before RLS runs, for own and cross-user rows alike.
curl_split DELETE "/rest/v1/profiles?id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 403 ] || fail "Alice own profile DELETE returned $CODE (expected 403): $BODY"
echo "PASS authenticated own profile DELETE -> HTTP 403 (privilege denied)"

curl_split DELETE "/rest/v1/profiles?id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $BOB_TOKEN"
[ "$CODE" = 403 ] || fail "Bob cross-user profile DELETE returned $CODE (expected 403): $BODY"
echo "PASS authenticated cross-user profile DELETE -> HTTP 403 (privilege denied)"

# characters keeps its documented DELETE grant, but RLS still limits it to own rows.
curl_split DELETE "/rest/v1/characters?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $BOB_TOKEN" -H 'Prefer: return=representation'
[ "$CODE" = 200 ] || fail "Bob cross-user character DELETE returned $CODE: $BODY"
python3 -c 'import json,sys; assert json.load(sys.stdin)==[], "RLS leak: cross-user delete removed rows"' <<<"$BODY"
echo "PASS cross-user character DELETE -> HTTP 200, 0 rows (RLS)"

curl_split GET "/rest/v1/characters?select=user_id&user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 200 ] || fail "Alice character re-read returned $CODE: $BODY"
python3 -c 'import json,sys; rows=json.load(sys.stdin); assert len(rows)==1, rows' <<<"$BODY"
echo "PASS Alice character still present after blocked cross-user DELETE -> 1 row"

echo "PASS local Supabase auth and RLS verified"
