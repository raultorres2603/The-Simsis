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
  # Without `--agent` the CLI looks for an AI agent and gives each one another shape of JSON.
  raw=$(supabase db query --agent yes --output-format json "$1" 2>/dev/null) ||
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

# The profile insert trigger seeds a read-only wallet with the starting balances.
curl_split GET "/rest/v1/wallets?select=coins,gems&user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 200 ] || fail "Alice own wallet read returned $CODE: $BODY"
python3 -c 'import json,sys; rows=json.load(sys.stdin); assert len(rows)==1 and rows[0]["coins"]==200000 and rows[0]["gems"]==0, rows' <<<"$BODY"
echo "PASS Alice own wallet read -> HTTP 200, 1 row at 2000/0"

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

curl_split GET "/rest/v1/wallets?select=coins,gems&user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $BOB_TOKEN"
[ "$CODE" = 200 ] || fail "Bob cross-user wallet read returned $CODE: $BODY"
python3 -c 'import json,sys; assert json.load(sys.stdin)==[], "RLS leak"' <<<"$BODY"
echo "PASS Bob cannot read Alice wallet -> HTTP 200, 0 rows"

# No wallet INSERT, UPDATE or DELETE grant exists for authenticated, own row included.
curl_split PATCH "/rest/v1/wallets?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -H 'Prefer: return=representation' \
  -d '{"coins":999999}'
[ "$CODE" = 403 ] || fail "Alice own wallet PATCH returned $CODE (expected 403): $BODY"
echo "PASS authenticated own wallet PATCH -> HTTP 403 (privilege denied)"

curl_split PATCH "/rest/v1/wallets?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $BOB_TOKEN" -H 'Prefer: return=representation' \
  -d '{"coins":999999}'
[ "$CODE" = 403 ] || fail "Bob cross-user wallet PATCH returned $CODE (expected 403): $BODY"
echo "PASS authenticated cross-user wallet PATCH -> HTTP 403 (privilege denied)"

curl_split POST '/rest/v1/wallets' \
  -H "Authorization: Bearer $ALICE_TOKEN" -H 'Prefer: return=representation' \
  -d "{\"user_id\":\"$ALICE_ID\",\"coins\":1,\"gems\":1}"
[ "$CODE" = 403 ] || fail "Alice wallet INSERT returned $CODE (expected 403): $BODY"
echo "PASS authenticated wallet INSERT -> HTTP 403 (privilege denied)"

curl_split DELETE "/rest/v1/wallets?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 403 ] || fail "Alice wallet DELETE returned $CODE (expected 403): $BODY"
echo "PASS authenticated wallet DELETE -> HTTP 403 (privilege denied)"

curl_split GET "/rest/v1/wallets?select=coins,gems&user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 200 ] || fail "Alice wallet re-read returned $CODE: $BODY"
python3 -c 'import json,sys; rows=json.load(sys.stdin); assert len(rows)==1 and rows[0]["coins"]==200000 and rows[0]["gems"]==0, rows' <<<"$BODY"
echo "PASS Alice wallet unchanged after refused writes -> 2000/0"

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

CODE=$(curl -sS -o /tmp/supabase-anon-wallet.$$ -w '%{http_code}' \
  "$API_URL/rest/v1/wallets?select=coins" -H "apikey: $PK")
rm -f "/tmp/supabase-anon-wallet.$$"
case "$CODE" in
  401|403) echo "PASS anon cannot read wallets -> HTTP $CODE" ;;
  *) fail "anon wallet read returned $CODE (expected 401 or 403)" ;;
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
  'wallets_authenticated', (
    select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
    from information_schema.role_table_grants
    where grantee = 'authenticated' and table_schema = 'public' and table_name = 'wallets'
  ),
  'wallets_anon', (
    select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
    from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public' and table_name = 'wallets'
  ),
  'characters_anon', (
    select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
    from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public' and table_name = 'characters'
  ),
  'profiles_rls', (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'characters_rls', (select relrowsecurity from pg_class where oid = 'public.characters'::regclass),
  'wallets_rls', (select relrowsecurity from pg_class where oid = 'public.wallets'::regclass),
  'policy_count', (
    select count(*) from pg_policies
    where schemaname = 'public' and tablename in ('profiles', 'characters')
  ),
  'wallet_policy_count', (
    select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'wallets'
  ),
  'trigger_count', (
    select count(*) from pg_trigger
    where not tgisinternal
      and tgrelid in ('public.profiles'::regclass, 'public.characters'::regclass, 'public.wallets'::regclass)
  ),
  'wallet_seed_trigger', (
    select count(*) from pg_trigger
    where not tgisinternal and tgname = 'profiles_create_wallet'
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
    "wallets_authenticated": ["SELECT"],
    "wallets_anon": [],
}
for key, want in expected.items():
    got = sorted(data.get(key) or [])
    if got != want:
        raise SystemExit(f"FAIL: {key} is {got}, expected {want}")
if not data.get("profiles_rls") or not data.get("characters_rls") or not data.get("wallets_rls"):
    raise SystemExit("FAIL: row level security is not enabled on all three tables")
if data.get("policy_count") != 7:
    raise SystemExit(f"FAIL: expected 7 policies, found {data.get('policy_count')}")
if data.get("wallet_policy_count") != 1:
    raise SystemExit(f"FAIL: expected 1 wallet policy, found {data.get('wallet_policy_count')}")
if data.get("trigger_count") != 5:
    raise SystemExit(f"FAIL: expected 5 triggers, found {data.get('trigger_count')}")
if data.get("wallet_seed_trigger") != 1:
    raise SystemExit(f"FAIL: expected the profile wallet seed trigger, found {data.get('wallet_seed_trigger')}")
print("PASS authenticated holds exactly select, insert, update on profiles")
print("PASS authenticated holds exactly select, insert, update, delete on characters")
print("PASS authenticated holds exactly select on wallets")
print("PASS anon holds no table privileges on profiles, characters or wallets")
print("PASS RLS enabled, seven character policies, one wallet policy and five triggers")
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


# ---------------------------------------------------------------------------
# TASK-040 slice 40A: shop catalog, purchases and equipment (AC-02, AC-04..08).
# ---------------------------------------------------------------------------

# rpc <token> <function> <json-body> -> sets BODY and CODE
rpc() {
  curl_split POST "/rest/v1/rpc/$2" -H "Authorization: Bearer $1" -d "$3"
}

# json_check <python-assertion-over-d> <label>; BODY is the JSON under test as `d`.
json_check() {
  python3 -c 'import json,sys; d=json.load(sys.stdin); assert '"$1"', d' <<<"$BODY" ||
    fail "$2: $BODY"
}

# expect_rpc_error <token> <function> <json-body> <error-code> <label>
expect_rpc_error() {
  rpc "$1" "$2" "$3"
  [ "$CODE" = 400 ] || fail "$5 returned HTTP $CODE (expected 400): $BODY"
  json_check "d['message']=='$4'" "$5 did not return $4"
  echo "PASS $5 -> HTTP 400 $4"
}

count_rows() {
  # count_rows <token> <table> [filter] -> row count of a REST read
  curl_split GET "/rest/v1/$2?select=*${3:+&$3}" -H "Authorization: Bearer $1"
  [ "$CODE" = 200 ] || fail "$2 read returned $CODE: $BODY"
  python3 -c 'import json,sys; print(len(json.load(sys.stdin)))' <<<"$BODY"
}

wallet_coins() {
  curl_split GET "/rest/v1/wallets?select=coins&user_id=eq.$2" -H "Authorization: Bearer $1"
  [ "$CODE" = 200 ] || fail "wallet read returned $CODE: $BODY"
  python3 -c 'import json,sys; print(json.load(sys.stdin)[0]["coins"])' <<<"$BODY"
}

# AC-02 schema contract: grants, RLS, policies and function execute rights.
shop_sql=$(cat <<'SQL'
select json_build_object(
  'grants', (
    select json_object_agg(t.name, json_build_object(
      'authenticated', (
        select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
        from information_schema.role_table_grants g
        where g.grantee = 'authenticated' and g.table_schema = 'public' and g.table_name = t.name),
      'anon', (
        select coalesce(json_agg(privilege_type order by privilege_type), '[]'::json)
        from information_schema.role_table_grants g
        where g.grantee = 'anon' and g.table_schema = 'public' and g.table_name = t.name),
      'rls', (select relrowsecurity from pg_class where oid = format('public.%I', t.name)::regclass)
    ))
    from (values ('shop_items'), ('owned_items'), ('purchases'), ('purchase_lines'),
                 ('character_equipment')) as t(name)
  ),
  'policies', (
    select json_agg(tablename || '.' || policyname || '.' || cmd order by tablename, policyname)
    from pg_policies
    where schemaname = 'public'
      and tablename in ('shop_items', 'owned_items', 'purchases', 'purchase_lines', 'character_equipment')
  ),
  'functions', (
    select json_object_agg(f.sig, json_build_object(
      'authenticated', has_function_privilege('authenticated', f.sig, 'EXECUTE'),
      'anon', has_function_privilege('anon', f.sig, 'EXECUTE'),
      'security_definer', (select prosecdef from pg_proc where oid = f.sig::regprocedure),
      'config', (select proconfig from pg_proc where oid = f.sig::regprocedure)
    ))
    from (values
      ('public.purchase_items(text[],bigint,uuid,boolean)'),
      ('public.set_equipment(jsonb)'),
      ('public.shop_equipment_json(uuid)'),
      ('public.shop_purchase_receipt(uuid,boolean)')) as f(sig)
  ),
  'catalog_rows', (select count(*) from public.shop_items),
  'catalog_price_range', (select json_build_array(min(price_coins), max(price_coins)) from public.shop_items)
) as result
SQL
)
SHOP_SCHEMA=$(sql_json "$shop_sql" | python3 -c '
import json, sys
print(json.dumps(json.load(sys.stdin)["rows"][0]["result"]))
')
python3 - "$SHOP_SCHEMA" <<'PY' || fail "shop schema contract assertion failed"
import json, sys
data = json.loads(sys.argv[1])
for table in ("shop_items", "owned_items", "purchases", "purchase_lines", "character_equipment"):
    entry = data["grants"][table]
    if sorted(entry["authenticated"]) != ["SELECT"]:
        raise SystemExit(f"FAIL: authenticated on {table} is {entry['authenticated']}, expected only SELECT")
    if entry["anon"]:
        raise SystemExit(f"FAIL: anon holds {entry['anon']} on {table}")
    if entry["rls"] is not True:
        raise SystemExit(f"FAIL: RLS is not enabled on {table}")
expected_policies = sorted([
    "character_equipment.character_equipment_select_own.SELECT",
    "owned_items.owned_items_select_own.SELECT",
    "purchase_lines.purchase_lines_select_own.SELECT",
    "purchases.purchases_select_own.SELECT",
    "shop_items.shop_items_select_active.SELECT",
])
if sorted(data["policies"]) != expected_policies:
    raise SystemExit(f"FAIL: policies are {data['policies']}, expected {expected_policies}")
for sig in ("public.purchase_items(text[],bigint,uuid,boolean)", "public.set_equipment(jsonb)"):
    fn = data["functions"][sig]
    if fn["authenticated"] is not True or fn["anon"] is not False:
        raise SystemExit(f"FAIL: {sig} must be executable by authenticated only: {fn}")
for sig in ("public.shop_equipment_json(uuid)", "public.shop_purchase_receipt(uuid,boolean)"):
    fn = data["functions"][sig]
    if fn["authenticated"] is not False or fn["anon"] is not False:
        raise SystemExit(f"FAIL: helper {sig} must not be executable by browser roles: {fn}")
for sig, fn in data["functions"].items():
    if fn["security_definer"] is not True or "search_path=" not in "".join(fn["config"] or []):
        raise SystemExit(f"FAIL: {sig} must be security definer with a fixed search_path: {fn}")
if data["catalog_rows"] != 402 or data["catalog_price_range"] != [250, 169000]:
    raise SystemExit(f"FAIL: unexpected catalog seed: {data['catalog_rows']} rows, {data['catalog_price_range']}")
print("PASS five shop tables: RLS on, authenticated SELECT only, anon none")
print("PASS five shop policies (catalog active read plus four own-row reads)")
print("PASS purchase_items and set_equipment: authenticated execute only, definer, fixed search_path")
print("PASS helper functions have no browser EXECUTE")
print("PASS catalog seed: 402 items priced 2.50 to 1,690 EUR")
PY

# Catalog read: signed in sees 402 active items; anon has no table access.
[ "$(count_rows "$ALICE_TOKEN" shop_items)" = 402 ] || fail "Alice must read the 402-item catalog"
echo "PASS authenticated reads the 402-item catalog"
CODE=$(curl -sS -o /dev/null -w '%{http_code}' "$API_URL/rest/v1/shop_items?select=id" -H "apikey: $PK")
case "$CODE" in
  401|403) echo "PASS anon cannot read the catalog -> HTTP $CODE" ;;
  *) fail "anon catalog read returned $CODE (expected 401 or 403)" ;;
esac
CODE=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "$API_URL/rest/v1/rpc/purchase_items" \
  -H "apikey: $PK" -H 'Content-Type: application/json' \
  -d '{"p_item_ids":["top.kinetik.track-tee"],"p_expected_total":2195,"p_idempotency_key":"00000000-0000-4000-8000-000000000001","p_equip":false}')
case "$CODE" in
  401|403) echo "PASS anon cannot call purchase_items -> HTTP $CODE" ;;
  *) fail "anon purchase_items returned $CODE (expected 401 or 403)" ;;
esac

# AC-04 atomic purchase: 21.95 + 65.95 = 87.90 EUR, two items, equipped in the same call.
KEY1=$(python3 -c 'import uuid; print(uuid.uuid4())')
rpc "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[\"top.kinetik.track-tee\",\"shoes.kinetik.pulse-runners\"],\"p_expected_total\":8790,\"p_idempotency_key\":\"$KEY1\",\"p_equip\":true}"
[ "$CODE" = 200 ] || fail "Alice purchase returned $CODE: $BODY"
json_check "d['total_coins']==8790 and d['coins_after']==191210 and d['replayed'] is False and len(d['items'])==2 and d['equipment']['top']=='top.kinetik.track-tee' and d['equipment']['shoes']=='shoes.kinetik.pulse-runners'" \
  "unexpected purchase receipt"
PURCHASE1=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["purchase_id"])' <<<"$BODY")
echo "PASS purchase two items for 8790 coins -> 191210 left, both equipped (purchase $PURCHASE1)"
[ "$(wallet_coins "$ALICE_TOKEN" "$ALICE_ID")" = 191210 ] || fail "wallet must read 191210 after the purchase"
[ "$(count_rows "$ALICE_TOKEN" owned_items)" = 2 ] || fail "Alice must own 2 items"
[ "$(count_rows "$ALICE_TOKEN" purchases)" = 1 ] || fail "Alice must have 1 purchase"
[ "$(count_rows "$ALICE_TOKEN" purchase_lines)" = 2 ] || fail "Alice must have 2 purchase lines"
curl_split GET "/rest/v1/character_equipment?select=top,shoes,bag" -H "Authorization: Bearer $ALICE_TOKEN"
json_check "len(d)==1 and d[0]['top']=='top.kinetik.track-tee' and d[0]['shoes']=='shoes.kinetik.pulse-runners' and d[0]['bag'] is None" \
  "equipment row mismatch"
echo "PASS wallet, owned_items, purchases, purchase_lines and equipment agree after the purchase"

# AC-05 idempotency: the same key replays the receipt and never debits twice.
rpc "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[\"top.kinetik.track-tee\",\"shoes.kinetik.pulse-runners\"],\"p_expected_total\":8790,\"p_idempotency_key\":\"$KEY1\",\"p_equip\":true}"
[ "$CODE" = 200 ] || fail "Alice replay returned $CODE: $BODY"
json_check "d['replayed'] is True and d['purchase_id']=='$PURCHASE1' and d['coins_after']==191210 and d['total_coins']==8790" \
  "replay must return the stored receipt"
[ "$(wallet_coins "$ALICE_TOKEN" "$ALICE_ID")" = 191210 ] || fail "replay must not debit"
[ "$(count_rows "$ALICE_TOKEN" purchases)" = 1 ] || fail "replay must not add a purchase"
echo "PASS same idempotency key replays the receipt, balance unchanged at 191210"

# Two concurrent calls with one new key: exactly one debit of 995 coins.
KEY2=$(python3 -c 'import uuid; print(uuid.uuid4())')
RACE_DIR=$(mktemp -d)
RACE_BODY="{\"p_item_ids\":[\"head.kinetik.sport-cap\"],\"p_expected_total\":995,\"p_idempotency_key\":\"$KEY2\",\"p_equip\":false}"
for n in 1 2; do
  curl -sS -X POST "$API_URL/rest/v1/rpc/purchase_items" -H "apikey: $PK" \
    -H "Authorization: Bearer $ALICE_TOKEN" -H 'Content-Type: application/json' \
    -d "$RACE_BODY" -o "$RACE_DIR/$n.json" -w '%{http_code}' >"$RACE_DIR/$n.code" &
done
wait
python3 - "$RACE_DIR" <<'PY' || fail "concurrent same-key purchases did not collapse to one debit"
import json, sys
base = sys.argv[1]
results = []
for n in (1, 2):
    code = open(f"{base}/{n}.code").read().strip()
    assert code == "200", f"call {n} returned HTTP {code}: {open(f'{base}/{n}.json').read()}"
    results.append(json.load(open(f"{base}/{n}.json")))
assert sorted(r["replayed"] for r in results) == [False, True], results
assert results[0]["purchase_id"] == results[1]["purchase_id"], results
assert all(r["total_coins"] == 995 for r in results), results
PY
rm -rf "$RACE_DIR"
[ "$(wallet_coins "$ALICE_TOKEN" "$ALICE_ID")" = 190215 ] || fail "concurrent same-key calls must debit exactly once (expected 190215)"
[ "$(count_rows "$ALICE_TOKEN" purchases)" = 2 ] || fail "concurrent same-key calls must create one purchase"
echo "PASS two concurrent same-key calls: one debit of 995, one replay, balance 190215"

# AC-06 refusals: each returns a stable code and leaves every table unchanged.
new_key() { python3 -c 'import uuid; print(uuid.uuid4())'; }
expect_rpc_error "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[\"hands.ateliernorte.diamond-ring-and-wedding-band\",\"bag.ateliernorte.leather-satchel\",\"top.ateliernorte.duffle-coat\",\"shoes.stridelab.trail-boots\"],\"p_expected_total\":196985,\"p_idempotency_key\":\"$(new_key)\",\"p_equip\":false}" \
  insufficient_funds "purchase above the balance"
expect_rpc_error "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[\"top.kinetik.track-tee\"],\"p_expected_total\":2195,\"p_idempotency_key\":\"$(new_key)\",\"p_equip\":false}" \
  already_owned "purchase of an owned item"
expect_rpc_error "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[\"top.ateliernorte.linen-shirt\"],\"p_expected_total\":1,\"p_idempotency_key\":\"$(new_key)\",\"p_equip\":false}" \
  price_changed "purchase with a stale expected total"
expect_rpc_error "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[\"top.nope.nothing\"],\"p_expected_total\":100,\"p_idempotency_key\":\"$(new_key)\",\"p_equip\":false}" \
  unknown_item "purchase of an unknown item"
expect_rpc_error "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[\"top.ateliernorte.linen-shirt\",\"top.ateliernorte.wool-sweater\"],\"p_expected_total\":11790,\"p_idempotency_key\":\"$(new_key)\",\"p_equip\":false}" \
  duplicate_slot "two items in one slot"
expect_rpc_error "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":$(python3 -c 'import json; print(json.dumps(["top.kinetik.track-tee"] + ["x%d" % n for n in range(10)]))'),\"p_expected_total\":1,\"p_idempotency_key\":\"$(new_key)\",\"p_equip\":false}" \
  cart_too_large "eleven items"
expect_rpc_error "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[],\"p_expected_total\":0,\"p_idempotency_key\":\"$(new_key)\",\"p_equip\":false}" \
  empty_cart "empty cart"
expect_rpc_error "$ALICE_TOKEN" purchase_items \
  '{"p_item_ids":["top.ateliernorte.linen-shirt"],"p_expected_total":4395,"p_idempotency_key":null,"p_equip":false}' \
  missing_idempotency_key "missing idempotency key"
[ "$(wallet_coins "$ALICE_TOKEN" "$ALICE_ID")" = 190215 ] || fail "refusals must not change the wallet"
[ "$(count_rows "$ALICE_TOKEN" purchases)" = 2 ] || fail "refusals must not leave a purchase row"
[ "$(count_rows "$ALICE_TOKEN" owned_items)" = 3 ] || fail "refusals must not grant ownership"
[ "$(count_rows "$ALICE_TOKEN" purchase_lines)" = 3 ] || fail "refusals must not add purchase lines"
echo "PASS refusals left wallet 190215, 2 purchases, 3 owned items and 3 lines"

# AC-07: no direct write on any shop table, own or cross-user; cross-user reads are empty.
# A body that names a real column, so PostgREST reaches the privilege check.
declare -A WRITE_BODY=(
  [shop_items]='{"price_coins":1}'
  [owned_items]='{"item_id":"top.kinetik.track-tee"}'
  [purchases]='{"total_coins":0}'
  [purchase_lines]='{"price_coins":1}'
  [character_equipment]='{"top":null}'
)
declare -A WRITE_FILTER=(
  [shop_items]='id=not.is.null'
  [owned_items]='user_id=not.is.null'
  [purchases]='id=not.is.null'
  [purchase_lines]='purchase_id=not.is.null'
  [character_equipment]='user_id=not.is.null'
)
for table in shop_items owned_items purchases purchase_lines character_equipment; do
  body=${WRITE_BODY[$table]}
  filter=${WRITE_FILTER[$table]}
  curl_split PATCH "/rest/v1/$table?$filter" -H "Authorization: Bearer $ALICE_TOKEN" \
    -H 'Prefer: return=representation' -d "$body"
  [ "$CODE" = 403 ] || fail "$table PATCH returned $CODE (expected 403): $BODY"
  curl_split POST "/rest/v1/$table" -H "Authorization: Bearer $ALICE_TOKEN" \
    -H 'Prefer: return=representation' -d "$body"
  [ "$CODE" = 403 ] || fail "$table POST returned $CODE (expected 403): $BODY"
  curl_split DELETE "/rest/v1/$table?$filter" -H "Authorization: Bearer $ALICE_TOKEN"
  [ "$CODE" = 403 ] || fail "$table DELETE returned $CODE (expected 403): $BODY"
  echo "PASS authenticated PATCH, POST and DELETE on $table -> HTTP 403"
done
for table in owned_items purchases purchase_lines character_equipment; do
  [ "$(count_rows "$BOB_TOKEN" "$table")" = 0 ] || fail "Bob must not read Alice rows in $table"
done
echo "PASS Bob reads 0 rows of Alice owned_items, purchases, purchase_lines and equipment"
[ "$(wallet_coins "$ALICE_TOKEN" "$ALICE_ID")" = 190215 ] || fail "refused writes must not change the wallet"

# AC-08 equipment authority.
expect_rpc_error "$ALICE_TOKEN" set_equipment \
  '{"p_slots":{"top":"top.ateliernorte.linen-shirt"}}' not_owned "equip an item she does not own"
expect_rpc_error "$ALICE_TOKEN" set_equipment \
  '{"p_slots":{"top":"shoes.kinetik.pulse-runners"}}' wrong_slot "equip owned shoes in the top slot"
expect_rpc_error "$ALICE_TOKEN" set_equipment \
  '{"p_slots":{"cape":null}}' unknown_slot "unknown slot name"
expect_rpc_error "$BOB_TOKEN" set_equipment \
  '{"p_slots":{"top":"top.kinetik.track-tee"}}' not_owned "Bob equips Alice's item"
rpc "$ALICE_TOKEN" set_equipment '{"p_slots":{"head":"head.kinetik.sport-cap","top":null}}'
[ "$CODE" = 200 ] || fail "Alice set_equipment returned $CODE: $BODY"
json_check "d['head']=='head.kinetik.sport-cap' and d['top'] is None and d['shoes']=='shoes.kinetik.pulse-runners'" \
  "set_equipment must equip the cap, clear the top and keep the shoes"
echo "PASS set_equipment equips an owned item, null clears a slot, other slots keep their value"
[ "$(wallet_coins "$ALICE_TOKEN" "$ALICE_ID")" = 190215 ] || fail "equipment calls must not touch the wallet"

# ---------------------------------------------------------------------------
# TASK-055: needs row, café food and the service-role-only needs functions.
# The positive service-role paths are covered by supabase/local/verify.sql; this
# script never holds that key, so it proves the browser-side denials only.
# ---------------------------------------------------------------------------

new_uuid() { python3 -c 'import uuid; print(uuid.uuid4())'; }

food_key=$(new_uuid)
rpc "$ALICE_TOKEN" order_food \
  "{\"p_cafe_id\":\"mercat\",\"p_food_id\":\"croissant\",\"p_expected_price\":180,\"p_idempotency_key\":\"$food_key\"}"
[ "$CODE" = 200 ] || fail "Alice order_food returned $CODE: $BODY"
json_check "d['food_id']=='croissant' and d['coins_after']==190035 and d['replayed'] is False" \
  "order_food must debit 180 coins once"
FOOD_ORDER_ID=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["order_id"])' <<<"$BODY")
echo "PASS order_food buys a croissant for 180 coins -> 190035 left"
rpc "$ALICE_TOKEN" order_food \
  "{\"p_cafe_id\":\"mercat\",\"p_food_id\":\"croissant\",\"p_expected_price\":180,\"p_idempotency_key\":\"$food_key\"}"
[ "$CODE" = 200 ] || fail "order_food replay returned $CODE: $BODY"
json_check "d['replayed'] is True and d['coins_after']==190035" "order_food replay must not debit twice"
echo "PASS order_food replay returns the same receipt, balance unchanged"
expect_rpc_error "$ALICE_TOKEN" order_food \
  "{\"p_cafe_id\":\"mercat\",\"p_food_id\":\"pizza\",\"p_expected_price\":180,\"p_idempotency_key\":\"$(new_uuid)\"}" \
  unknown_food "order_food of an unknown food"
expect_rpc_error "$ALICE_TOKEN" order_food \
  "{\"p_cafe_id\":\"mercat\",\"p_food_id\":\"salad\",\"p_expected_price\":1,\"p_idempotency_key\":\"$(new_uuid)\"}" \
  price_changed "order_food with a stale price"
[ "$(wallet_coins "$ALICE_TOKEN" "$ALICE_ID")" = 190035 ] || fail "refused food orders must not change the wallet"

# The browser can never call the service-role functions, for its own id or anyone's.
for call in \
  "needs_load|{\"p_user\":\"$ALICE_ID\"}" \
  "needs_save|{\"p_user\":\"$ALICE_ID\",\"p_hunger\":100,\"p_thirst\":100,\"p_energy\":100,\"p_observed_at\":\"2099-01-01T00:00:00Z\",\"p_bladder\":100,\"p_hygiene\":100}" \
  "consume_order|{\"p_user\":\"$ALICE_ID\",\"p_kind\":\"food\",\"p_order_id\":\"$FOOD_ORDER_ID\"}"; do
  fn=${call%%|*}
  rpc "$ALICE_TOKEN" "$fn" "${call#*|}"
  case "$CODE" in
    401|403|404) ;;
    *) fail "authenticated $fn returned $CODE (expected a denial): $BODY" ;;
  esac
  CODE=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "$API_URL/rest/v1/rpc/$fn" \
    -H "apikey: $PK" -H 'Content-Type: application/json' -d "${call#*|}")
  case "$CODE" in
    401|403|404) ;;
    *) fail "anon $fn returned $CODE (expected a denial)" ;;
  esac
done
echo "PASS needs_load, needs_save and consume_order are denied to authenticated and anon"

# No browser write path to needs or food orders; reads are own-row only.
curl_split POST "/rest/v1/character_needs" -H "Authorization: Bearer $ALICE_TOKEN" \
  -H 'Prefer: return=representation' \
  -d "{\"user_id\":\"$ALICE_ID\",\"hunger\":100,\"thirst\":100,\"energy\":100}"
[ "$CODE" = 403 ] || fail "character_needs POST returned $CODE (expected 403): $BODY"
curl_split PATCH "/rest/v1/character_needs?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"hunger":100}'
[ "$CODE" = 403 ] || fail "character_needs PATCH returned $CODE (expected 403): $BODY"
curl_split PATCH "/rest/v1/food_orders?id=eq.$FOOD_ORDER_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"consumed_at":"2099-01-01T00:00:00Z"}'
[ "$CODE" = 403 ] || fail "food_orders PATCH returned $CODE (expected 403): $BODY"
echo "PASS authenticated writes to character_needs and food_orders -> HTTP 403"
[ "$(count_rows "$ALICE_TOKEN" food_orders)" = 1 ] || fail "Alice must read her one food order"
[ "$(count_rows "$BOB_TOKEN" food_orders)" = 0 ] || fail "Bob must not read Alice food orders"
[ "$(count_rows "$BOB_TOKEN" character_needs)" = 0 ] || fail "Bob must not read needs rows"
echo "PASS food_orders and character_needs reads are own-row only"

# TASK-062: exercise the expanded equipment response through PostgREST.
accessories_key=$(new_uuid)
rpc "$ALICE_TOKEN" purchase_items \
  "{\"p_item_ids\":[\"neck.stridelab.white-snood\",\"ears.olastreet.small-hoops\",\"hands.kinetik.wristbands\"],\"p_expected_total\":3085,\"p_idempotency_key\":\"$accessories_key\",\"p_equip\":true}"
[ "$CODE" = 200 ] || fail "Alice accessory purchase returned $CODE: $BODY"
json_check "d['coins_after']==186950 and d['equipment']['neck']=='neck.stridelab.white-snood' and d['equipment']['ears']=='ears.olastreet.small-hoops' and d['equipment']['hands']=='hands.kinetik.wristbands'" \
  "purchase must equip the three accessories and debit 3085 coins"
rpc "$ALICE_TOKEN" set_equipment '{"p_slots":{"ears":null}}'
[ "$CODE" = 200 ] || fail "Alice removing earrings returned $CODE: $BODY"
json_check "d['ears'] is None and d['neck']=='neck.stridelab.white-snood' and d['hands']=='hands.kinetik.wristbands'" \
  "taking off earrings must leave the snood and wristbands equipped"
echo "PASS purchase through PostgREST equips neck, ears and hands; taking off earrings preserves other slots"

# TASK-071: a player picks a career, and has no way to write time, level or pay.
rpc "$ALICE_TOKEN" take_job '{"p_career_id":"technology"}'
[ "$CODE" = 200 ] || fail "Alice take_job returned $CODE: $BODY"
json_check "d['career_id']=='technology' and d['level']==1 and d['month_seconds']==0" \
  "a new job must start at level 1"
expect_rpc_error "$ALICE_TOKEN" take_job '{"p_career_id":"piracy"}' unknown_career "unknown career"
# TASK-072: promotions cost gems, and a new account has none and cannot give itself any.
expect_rpc_error "$ALICE_TOKEN" promote_job \
  '{"p_career_id":"technology","p_level":2,"p_expected_gems":20}' insufficient_gems "a promotion without gems"
curl_split PATCH "/rest/v1/wallets?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"gems":1000}'
[ "$CODE" = 403 ] || fail "wallets PATCH of gems returned $CODE (expected 403): $BODY"
rpc "$ALICE_TOKEN" work_settle "{\"p_user\":\"$ALICE_ID\"}"
case "$CODE" in
  401|403|404) ;;
  *) fail "authenticated work_settle returned $CODE (expected a denial): $BODY" ;;
esac
curl_split PATCH "/rest/v1/character_jobs?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"last_seen_at":"2020-01-01T00:00:00Z","level":5}'
[ "$CODE" = 403 ] || fail "character_jobs PATCH returned $CODE (expected 403): $BODY"
curl_split POST "/rest/v1/payslips" -H "Authorization: Bearer $ALICE_TOKEN" \
  -d "{\"user_id\":\"$ALICE_ID\",\"career_id\":\"technology\",\"level\":1,\"net_coins\":999999}"
[ "$CODE" = 403 ] || fail "payslips POST returned $CODE (expected 403): $BODY"
[ "$(count_rows "$ALICE_TOKEN" character_jobs)" = 1 ] || fail "Alice must read her job"
[ "$(count_rows "$BOB_TOKEN" character_jobs)" = 0 ] || fail "Bob must not read Alice's job"
[ "$(count_rows "$ALICE_TOKEN" job_levels)" = 30 ] || fail "Alice must read the 30 job levels"
echo "PASS take_job works; work_settle and direct writes to jobs and payslips are refused"

# TASK-073: every account has a home it can read and not change, and its own street only.
[ "$(count_rows "$ALICE_TOKEN" homes)" = 1 ] || fail "Alice must read her home and no other"
curl_split PATCH "/rest/v1/homes?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"rent_coins":0}'
[ "$CODE" = 403 ] || fail "homes PATCH returned $CODE (expected 403): $BODY"
rpc "$ALICE_TOKEN" street_residents '{}'
[ "$CODE" = 200 ] || fail "street_residents returned $CODE: $BODY"
json_check "1 <= len(d) <= 10 and all(sorted(r) == ['building','display_name','unit'] for r in d)" \
  "street_residents must return addresses and names only"
rpc "$ALICE_TOKEN" assign_home "{\"p_user\":\"$BOB_ID\"}"
case "$CODE" in
  401|403|404) ;;
  *) fail "authenticated assign_home returned $CODE (expected a denial): $BODY" ;;
esac
echo "PASS homes are read-only and street_residents shows names and addresses only"

# TASK-074: the wall view is a preference of the account, one of three values.
curl_split PATCH "/rest/v1/profiles?id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -H "Prefer: return=representation" -d '{"wall_view":"full"}'
[ "$CODE" = 200 ] || fail "wall_view PATCH returned $CODE: $BODY"
json_check "len(d) == 1 and d[0]['wall_view'] == 'full'" "Alice must save her wall view"
curl_split PATCH "/rest/v1/profiles?id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"wall_view":"none"}'
[ "$CODE" = 400 ] || fail "an unknown wall_view returned $CODE (expected 400): $BODY"
curl_split PATCH "/rest/v1/profiles?id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $BOB_TOKEN" -H "Prefer: return=representation" -d '{"wall_view":"half"}'
json_check "d == []" "Bob must not change Alice's wall view"
echo "PASS the wall view is saved with the account and only by its owner"

# TASK-076: the furniture is readable by its owner and changed only by the room of the home.
[ "$(count_rows "$ALICE_TOKEN" home_items)" -ge 20 ] || fail "Alice must read the furniture of her flat"
curl_split PATCH "/rest/v1/home_items?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"paid_coins":999999}'
[ "$CODE" = 403 ] || fail "home_items PATCH returned $CODE (expected 403): $BODY"
curl_split POST '/rest/v1/home_items' -H "Authorization: Bearer $ALICE_TOKEN" \
  -d "{\"user_id\":\"$ALICE_ID\",\"sku\":\"fridge-steel\",\"paid_coins\":79900}"
[ "$CODE" = 403 ] || fail "home_items POST returned $CODE (expected 403): $BODY"
rpc "$ALICE_TOKEN" home_commit \
  "{\"p_user\":\"$ALICE_ID\",\"p_key\":\"$ALICE_ID\",\"p_revision\":0,\"p_expected_total\":0,\"p_changes\":{}}"
case "$CODE" in
  401|403|404) ;;
  *) fail "authenticated home_commit returned $CODE (expected a denial): $BODY" ;;
esac
echo "PASS the furniture is read-only and home_commit is closed to the browser"

# TASK-082: the player reads who is coming, and only the room of the home lets them in.
rpc "$ALICE_TOKEN" home_delivery "{\"p_user\":\"$ALICE_ID\"}"
[ "$CODE" = 200 ] || fail "home_delivery returned $CODE (expected 200): $BODY"
rpc "$ALICE_TOKEN" home_delivery_start "{\"p_user\":\"$ALICE_ID\",\"p_ready\":[]}"
case "$CODE" in
  401 | 403 | 404) ;;
  *) fail "authenticated home_delivery_start returned $CODE (expected a denial): $BODY" ;;
esac
echo "PASS the delivery is readable and home_delivery_start is closed to the browser"

# TASK-084: only the room says how far a box is, and only it takes the money of the workers.
for call in \
  "home_assembly_start {\"p_user\":\"$ALICE_ID\",\"p_item\":\"$ALICE_ID\"}" \
  "home_assembly_save {\"p_user\":\"$ALICE_ID\",\"p_item\":\"$ALICE_ID\",\"p_done\":8,\"p_working\":false}" \
  "home_assembly_call {\"p_user\":\"$ALICE_ID\",\"p_key\":\"$ALICE_ID\",\"p_item\":\"$ALICE_ID\",\"p_expected_coins\":0}"; do
  rpc "$ALICE_TOKEN" "${call%% *}" "${call#* }"
  case "$CODE" in
    401 | 403 | 404) ;;
    *) fail "authenticated ${call%% *} returned $CODE (expected a denial): $BODY" ;;
  esac
done
curl_split PATCH "/rest/v1/home_items?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"assembly_by":null,"assembly_done":null}'
[ "$CODE" = 403 ] || fail "home_items PATCH of the assembly returned $CODE (expected 403): $BODY"
curl_split GET '/rest/v1/home_items?select=assembly_by,assembly_done&limit=1' \
  -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 200 ] || fail "home_items GET of the assembly returned $CODE (expected 200): $BODY"
echo "PASS the boxes are readable and their assembly is closed to the browser"

# TASK-077: the walls are part of the home, which is read-only, and the prices are closed.
curl_split PATCH "/rest/v1/homes?user_id=eq.$ALICE_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" -d '{"structure":{}}'
[ "$CODE" = 403 ] || fail "homes.structure PATCH returned $CODE (expected 403): $BODY"
curl_split GET '/rest/v1/home_works?select=code' -H "Authorization: Bearer $ALICE_TOKEN"
[ "$CODE" = 403 ] || fail "home_works GET returned $CODE (expected 403): $BODY"
echo "PASS the walls are read-only and the prices of the works are closed to the browser"

echo "PASS local Supabase auth and RLS verified"
