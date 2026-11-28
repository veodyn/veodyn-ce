#!/bin/sh

set -eu

CHART="helm/charts/veodyn-api"
MODULE="veodyn_enterprise.registration"
FAILURES=0
CHECKS=0

if [ ! -f "$CHART/Chart.yaml" ]; then
	echo "run this from the repository root: $CHART/Chart.yaml not found" >&2
	exit 2
fi

render() {
	helm template render "$CHART" --set appName=app "$@" >/tmp/helm-render.out 2>/tmp/helm-render.err
}

pass() {
	CHECKS=$((CHECKS + 1))
	printf 'ok   %s\n' "$1"
}

fail() {
	CHECKS=$((CHECKS + 1))
	FAILURES=$((FAILURES + 1))
	printf 'FAIL %s\n' "$1"
	sed 's/^/       /' /tmp/helm-render.err
}

renders() {
	description="$1"
	shift
	if render "$@"; then
		pass "renders: $description"
	else
		fail "renders: $description"
	fi
}

refuses() {
	description="$1"
	expected="$2"
	shift 2
	if render "$@"; then
		CHECKS=$((CHECKS + 1))
		FAILURES=$((FAILURES + 1))
		printf 'FAIL refuses: %s -- it rendered instead\n' "$description"
	elif grep -qF "$expected" /tmp/helm-render.err; then
		pass "refuses: $description"
	else
		fail "refuses: $description -- refused, but not with the expected message"
	fi
}

contains() {
	description="$1"
	expected="$2"
	shift 2
	if ! render "$@"; then
		fail "contains: $description -- it did not render at all"
	elif grep -qF "$expected" /tmp/helm-render.out; then
		pass "contains: $description"
	else
		CHECKS=$((CHECKS + 1))
		FAILURES=$((FAILURES + 1))
		printf 'FAIL contains: %s -- %s is not in the rendered manifest\n' "$description" "$expected"
	fi
}

EE="--set app.runMigrations=true --set app.runEnterpriseMigrations=true"

# shellcheck disable=SC2086
renders "the module in app.env" $EE --set app.env.VEODYN_EXTRA_MODULES="$MODULE"

# shellcheck disable=SC2086
renders "the module in app.baseEnv, which the pod gets too" $EE \
	--set app.baseEnv.VEODYN_EXTRA_MODULES="$MODULE"

# shellcheck disable=SC2086
renders "the module among others in a comma-separated list" $EE \
	--set "app.env.VEODYN_EXTRA_MODULES=some.other.pack\\,$MODULE"

# shellcheck disable=SC2086
renders "the module in app.baseEnv with an unrelated app.env present" $EE \
	--set app.baseEnv.VEODYN_EXTRA_MODULES="$MODULE" --set app.env.LOGGING_LEVEL=DEBUG

# shellcheck disable=SC2086
refuses "an empty VEODYN_EXTRA_MODULES" 'the effective value is ""' $EE \
	--set app.env.VEODYN_EXTRA_MODULES=""

# shellcheck disable=SC2086
refuses "a VEODYN_EXTRA_MODULES naming some other pack" "some.other.pack" $EE \
	--set app.env.VEODYN_EXTRA_MODULES="some.other.pack"

# shellcheck disable=SC2086
refuses "a module name the real one is a prefix of" "does not name" $EE \
	--set app.env.VEODYN_EXTRA_MODULES="${MODULE}_disabled"

# shellcheck disable=SC2086
refuses "no VEODYN_EXTRA_MODULES anywhere" "neither app.env nor app.baseEnv sets it" $EE

refuses "the module without runEnterpriseMigrations" "runEnterpriseMigrations is false" \
	--set app.runMigrations=true --set app.env.VEODYN_EXTRA_MODULES="$MODULE"

renders "the module on a non-migrating release" --set app.env.VEODYN_EXTRA_MODULES="$MODULE"

renders "a community migrating release" --set app.runMigrations=true

contains "the community hook runs one chain" 'command: ["uv", "run", "--no-dev", "alembic", "upgrade", "head"]' \
	--set app.runMigrations=true

# shellcheck disable=SC2086
contains "the enterprise hook runs the preflight before either chain" \
	"veodyn_enterprise.migrate preflight && uv run --no-dev alembic upgrade head" $EE \
	--set app.env.VEODYN_EXTRA_MODULES="$MODULE"

contains "baseEnv reaches the Deployment with no app.env at all" "VEODYN_EXTRA_MODULES" \
	--set app.baseEnv.VEODYN_EXTRA_MODULES="$MODULE"

renders "the example values files, as their header documents" \
	-f "$CHART/values.example.yaml" -f "$CHART/values.example-api.yaml"

VALIDATOR_CHART="helm/charts/veodyn-validator"

validator_render() {
	helm template render "$VALIDATOR_CHART" --set appName=app \
		-f "$VALIDATOR_CHART/values.example.yaml" \
		>/tmp/helm-render.out 2>/tmp/helm-render.err
}

validator_lacks() {
	description="$1"
	forbidden="$2"
	if ! validator_render; then
		fail "validator: $description -- it did not render at all"
	elif grep -qF "$forbidden" /tmp/helm-render.out; then
		CHECKS=$((CHECKS + 1))
		FAILURES=$((FAILURES + 1))
		printf 'FAIL validator: %s -- %s is in the rendered manifest\n' "$description" "$forbidden"
	else
		pass "validator: $description"
	fi
}

validator_contains() {
	description="$1"
	expected="$2"
	if ! validator_render; then
		fail "validator: $description -- it did not render at all"
	elif grep -qF "$expected" /tmp/helm-render.out; then
		pass "validator: $description"
	else
		CHECKS=$((CHECKS + 1))
		FAILURES=$((FAILURES + 1))
		printf 'FAIL validator: %s -- %s is not in the rendered manifest\n' "$description" "$expected"
	fi
}

validator_lacks "renders no Ingress, so nothing outside the cluster can reach it" "kind: Ingress"
validator_contains "renders its Service as ClusterIP" "type: ClusterIP"
validator_contains "renders one replica, because each holds its own prepared archive" "replicas: 1"
validator_lacks "renders no migrate Job, having no database" "kind: Job"
validator_contains "binds the port its readiness probe checks" "containerPort: 8000"
validator_contains "carries an imagePullSecrets block at all" "imagePullSecrets"

ENVS="helm/envs"
if [ ! -d "$ENVS" ]; then
	printf 'skip validator: no %s in this tree, so the API-to-validator link is not checkable here\n' "$ENVS"
elif [ ! -f "$ENVS/veodyn-api-dev/values.yaml" ] || [ ! -f "$ENVS/veodyn-validator-dev/values.yaml" ]; then
	printf 'skip validator: the dev values for one side are missing, so the link is not checkable\n'
else
	VALIDATOR_RELEASE="veodyn-validator-dev-app"
	if helm template "$VALIDATOR_RELEASE" "$VALIDATOR_CHART" --set appName=app \
		--set image=render --set imageTag=check \
		-f "$ENVS/values-base.yaml" -f "$ENVS/values-dev.yaml" \
		-f "$ENVS/veodyn-validator-dev/values.yaml" \
		-f "$ENVS/veodyn-validator-dev/veodyn-validator-app.yaml" \
		>/tmp/helm-render.out 2>/tmp/helm-render.err; then
		if grep -qF "name: $VALIDATOR_RELEASE" /tmp/helm-render.out &&
			grep -qF "port: 8000" /tmp/helm-render.out &&
			grep -qF "http://$VALIDATOR_RELEASE:8000" "$ENVS/veodyn-api-dev/values.yaml"; then
			pass "validator: the dev API's VEODYN_FEED_VALIDATOR_URL names the Service and port the chart creates"
		else
			CHECKS=$((CHECKS + 1))
			FAILURES=$((FAILURES + 1))
			printf 'FAIL validator: the dev API points at a validator Service or port that is not what the chart renders\n'
		fi
	else
		fail "validator: the dev values do not render at all"
	fi
fi

echo
if [ "$FAILURES" -ne 0 ]; then
	echo "$FAILURES of $CHECKS render checks failed"
	exit 1
fi
echo "all $CHECKS render checks passed"
