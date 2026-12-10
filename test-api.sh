#!/usr/bin/env bash
# CuidaGo smoke test — starts the server on a test port with a temp data file
# and exercises the main API flows. Usage: ./test-api.sh
set -u
PORT="${TEST_PORT:-3100}"
DATA="/tmp/cuidago-test.json"
BASE="http://localhost:$PORT"
DIR="$(cd "$(dirname "$0")" && pwd)"
PASS=0; FAIL=0; SKIP=0

rm -f "$DATA"
cd "$DIR" || exit 1
CUIDAGO_DATA="$DATA" PORT="$PORT" node server.js > /tmp/cuidago-test.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null; rm -f "$DATA"' EXIT

# wait for server
for i in $(seq 1 30); do curl -s -o /dev/null "$BASE/api/settings" && break; sleep 0.5; done

check() { # check <name> <expected-status> <actual-status> [extra-note]
  if [ "$2" = "$3" ]; then echo "PASS: $1 (HTTP $3)${4:+ — $4}"; PASS=$((PASS+1));
  else echo "FAIL: $1 (expected HTTP $2, got HTTP $3)${4:+ — $4}"; FAIL=$((FAIL+1)); fi
}
check_eq() { # check_eq <name> <expected> <actual>
  if [ "$2" = "$3" ]; then echo "PASS: $1 (=$3)"; PASS=$((PASS+1));
  else echo "FAIL: $1 (expected $2, got $3)"; FAIL=$((FAIL+1)); fi
}
check_contains() { # check_contains <name> <needle> <haystack>
  if echo "$3" | grep -q "$2"; then echo "PASS: $1"; PASS=$((PASS+1));
  else echo "FAIL: $1 (missing '$2' in: $3)"; FAIL=$((FAIL+1)); fi
}

PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII="

# 1. Register family (with document photo)
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/register" -H 'Content-Type: application/json' \
  -d "{\"role\":\"family\",\"name\":\"Familia Teste\",\"email\":\"fam@teste.com\",\"phone\":\"31999990001\",\"cpf\":\"11111111111\",\"password\":\"senha123\",\"docPhoto\":\"$PNG\"}")
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "register family" 201 "$CODE"
FAM_TOKEN=$(echo "$BODY" | jq -r .token)
FAM_ID=$(echo "$BODY" | jq -r .user.id)
check_contains "family token issued" "token" "$BODY"

# 2. Register caregiver WITHOUT cert photo -> 400
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/register" -H 'Content-Type: application/json' \
  -d '{"role":"caregiver","name":"Cuidadora Teste","email":"cuid@teste.com","phone":"31999990002","cpf":"22222222222","password":"senha123","experienceYears":3}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "register caregiver without cert -> 400" 400 "$CODE"
check_contains "cert error message" "Envie a foto do seu certificado" "$BODY"

# 3. Register caregiver WITH cert photo
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/register" -H 'Content-Type: application/json' \
  -d "{\"role\":\"caregiver\",\"name\":\"Cuidadora Teste\",\"email\":\"cuid@teste.com\",\"phone\":\"31999990002\",\"cpf\":\"22222222222\",\"password\":\"senha123\",\"experienceYears\":3,\"certPhoto\":\"$PNG\"}")
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "register caregiver with cert" 201 "$CODE"
CG_TOKEN=$(echo "$BODY" | jq -r .token)
CG_ID=$(echo "$BODY" | jq -r .user.id)
check_eq "caregiver certReview pending" "pending" "$(echo "$BODY" | jq -r .user.certReview)"

# 4. Login family
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"fam@teste.com","password":"senha123"}')
CODE=$(echo "$R" | tail -1)
check "login family" 200 "$CODE"

# 5. GET /api/settings — seed prices
R=$(curl -s "$BASE/api/settings")
check_eq "settings semi h12 = 250" "250" "$(echo "$R" | jq -r .home.semi.h12)"
check_eq "settings hospital h12 = 240" "240" "$(echo "$R" | jq -r .hospital.h12)"
check_eq "settings caregiverPct = 80" "80" "$(echo "$R" | jq -r .caregiverPct)"

# 6. Create home order (level semi, 12h) — send a fake client total to prove server ignores it
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/orders" -H 'Content-Type: application/json' -H "Authorization: Bearer $FAM_TOKEN" \
  -d '{"place":"home","duration":12,"level":"semi","address":{"street":"Praça da Liberdade","number":"100","neighborhood":"Savassi","city":"Belo Horizonte"},"elder":{"name":"Dona Maria","age":82},"paymentMethod":"pix","total":1}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "create home order" 201 "$CODE"
ORDER_ID=$(echo "$BODY" | jq -r .id)
check_eq "server-computed total = 250 (ignores client total=1)" "250" "$(echo "$BODY" | jq -r .total)"
GEOCODED=$(echo "$BODY" | jq -r .geocoded)
OLAT=$(echo "$BODY" | jq -r .lat); OLNG=$(echo "$BODY" | jq -r .lng)
echo "INFO: order geocoded=$GEOCODED lat=$OLAT lng=$OLNG"

# 7. Caregiver goes online, then GET available orders
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/caregiver/online" -H 'Content-Type: application/json' -H "Authorization: Bearer $CG_TOKEN" -d '{"online":true}')
check "caregiver online" 200 "$(echo "$R" | tail -1)"
R=$(curl -s -H "Authorization: Bearer $CG_TOKEN" "$BASE/api/orders/available")
check_contains "available orders include new order" "$ORDER_ID" "$R"

# 8. Accept
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/orders/$ORDER_ID/accept" -H "Authorization: Bearer $CG_TOKEN")
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "accept order" 200 "$CODE"
check_eq "order status accepted" "accepted" "$(echo "$BODY" | jq -r .status)"

# 9. Arrive
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/orders/$ORDER_ID/arrive" -H "Authorization: Bearer $CG_TOKEN")
check "arrive" 200 "$(echo "$R" | tail -1)"

# 10. Start FAR away (only meaningful when geocoded)
if [ "$GEOCODED" = "true" ]; then
  R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/orders/$ORDER_ID/start" -H 'Content-Type: application/json' -H "Authorization: Bearer $CG_TOKEN" -d '{"lat":-23.5505,"lng":-46.6333}')
  CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
  check "start far away -> 403" 403 "$CODE"
  DIST=$(echo "$BODY" | jq -r .distanceKm)
  echo "INFO: far-start distanceKm=$DIST"
  # 11. Start NEAR using order's geocoded lat/lng
  R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/orders/$ORDER_ID/start" -H 'Content-Type: application/json' -H "Authorization: Bearer $CG_TOKEN" -d "{\"lat\":$OLAT,\"lng\":$OLNG}")
  CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
  check "start near (geocoded coords) -> 200" 200 "$CODE"
  check_eq "order in_progress" "in_progress" "$(echo "$BODY" | jq -r .status)"
else
  echo "SKIP: far/near start checks (geocoding unavailable, GPS-fallback mode)"
  SKIP=$((SKIP+2))
  R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/orders/$ORDER_ID/start" -H 'Content-Type: application/json' -H "Authorization: Bearer $CG_TOKEN" -d '{"lat":-19.9318,"lng":-43.9380}')
  CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
  check "start in GPS-fallback mode -> 200" 200 "$CODE"
  check_contains "gps-fallback warning" "gps-fallback" "$BODY"
fi

# 12. End early WITHOUT reason -> 403
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/orders/$ORDER_ID/end" -H 'Content-Type: application/json' -H "Authorization: Bearer $CG_TOKEN" -d '{}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "end early without reason -> 403" 403 "$CODE"
check_contains "end 403 includes endsAt" "endsAt" "$BODY"

# 13. End WITH reason -> completed + endedEarly true
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/orders/$ORDER_ID/end" -H 'Content-Type: application/json' -H "Authorization: Bearer $CG_TOKEN" -d '{"reason":"Família pediu encerramento antecipado"}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "end with reason -> 200" 200 "$CODE"
check_eq "order completed" "completed" "$(echo "$BODY" | jq -r .status)"
check_eq "endedEarly true" "true" "$(echo "$BODY" | jq -r .endedEarly)"

# 14. Wallet: caregiver credit 200 = 80% of 250
R=$(curl -s -H "Authorization: Bearer $CG_TOKEN" "$BASE/api/wallet")
check_eq "caregiver wallet available = 200" "200" "$(echo "$R" | jq -r .available)"

# 15. Manager setup + cert review renewal then ok
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/manager/setup" -H 'Content-Type: application/json' -d '{"email":"gestora@teste.com","password":"senha123","name":"Gestora"}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "manager setup" 201 "$CODE"
MGR_TOKEN=$(echo "$BODY" | jq -r .token)
# second setup must fail
R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/manager/setup" -H 'Content-Type: application/json' -d '{"email":"outra@teste.com","password":"x","name":"Outra"}')
check "second manager setup -> 409" 409 "$(echo "$R" | tail -1)"

R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/manager/cert-review/$CG_ID" -H 'Content-Type: application/json' -H "Authorization: Bearer $MGR_TOKEN" -d '{"decision":"renewal"}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "cert-review renewal" 200 "$CODE"
check_eq "certReview renewal" "renewal" "$(echo "$BODY" | jq -r .certReview)"
DL=$(echo "$BODY" | jq -r .renewalDeadline)
[ -n "$DL" ] && [ "$DL" != "null" ] && echo "PASS: renewalDeadline set ($DL)" && PASS=$((PASS+1)) || { echo "FAIL: renewalDeadline missing"; FAIL=$((FAIL+1)); }

R=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/manager/cert-review/$CG_ID" -H 'Content-Type: application/json' -H "Authorization: Bearer $MGR_TOKEN" -d '{"decision":"ok"}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "cert-review ok" 200 "$CODE"
check_eq "certReview approved" "approved" "$(echo "$BODY" | jq -r .certReview)"

# 16. PUT settings (manager) — change semi h12 to 260, verify
R=$(curl -s -w "\n%{http_code}" -X PUT "$BASE/api/settings" -H 'Content-Type: application/json' -H "Authorization: Bearer $MGR_TOKEN" -d '{"home":{"semi":{"h12":260,"h24":450}}}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | head -n -1)
check "PUT settings" 200 "$CODE"
check_eq "settings semi h12 now 260" "260" "$(echo "$BODY" | jq -r .home.semi.h12)"
R=$(curl -s "$BASE/api/settings")
check_eq "GET settings reflects 260" "260" "$(echo "$R" | jq -r .home.semi.h12)"

# 17. Phone privacy: order view for caregiver must not contain family phone
R=$(curl -s -H "Authorization: Bearer $CG_TOKEN" "$BASE/api/orders/$ORDER_ID")
if echo "$R" | grep -q "31999990001"; then echo "FAIL: family phone leaked in order view"; FAIL=$((FAIL+1));
else echo "PASS: family phone not exposed to caregiver"; PASS=$((PASS+1)); fi

echo "----------------------------------------"
echo "RESULT: $PASS passed, $FAIL failed, $SKIP skipped"
[ "$FAIL" -eq 0 ] && exit 0 || exit 1
