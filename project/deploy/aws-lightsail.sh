#!/usr/bin/env bash
# Deploy the public Kavach demo (API + dashboard + demo site) to one AWS Lightsail container.
#
# One container on purpose: runs, approvals and the live event stream are kept in memory, so every request has to
# reach the same process. Public mode: scripted agent only, no model calls, no phone approvals, read-only policy.
#
#   aws login                      # once; any identity that can manage Lightsail
#   project/deploy/aws-lightsail.sh
#
# Needs Docker (with buildx) and lightsailctl (brew install aws/tap/lightsailctl).
set -euo pipefail

REGION=${AWS_REGION:-ap-southeast-2}  # the AWS organisation only allows Sydney
SERVICE=${KAVACH_SERVICE:-kavach}
POWER=${KAVACH_POWER:-micro}
cd "$(dirname "$0")/.."

# lightsailctl (the image push) can't read `aws login` sessions; hand it temporary keys instead.
[ -n "${AWS_ACCESS_KEY_ID:-}" ] || eval "$(aws configure export-credentials --format env)"
# It also only looks at /var/run/docker.sock; Docker Desktop's socket lives elsewhere.
export DOCKER_HOST=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}

state() { aws lightsail get-container-services --service-name "$SERVICE" --region "$REGION" --query 'containerServices[0].state' --output text 2>/dev/null || echo MISSING; }

if [ "$(state)" = MISSING ]; then
  echo "Creating Lightsail container service $SERVICE ($POWER, 1 node) in $REGION"
  aws lightsail create-container-service --service-name "$SERVICE" --power "$POWER" --scale 1 --region "$REGION" >/dev/null
fi
until [ "$(state)" != PENDING ]; do echo "  waiting for the service ($(state))"; sleep 15; done

echo "Building the image (linux/amd64)"
docker buildx build --platform linux/amd64 -t kavach:latest --load .

echo "Pushing the image"
IMAGE=$(aws lightsail push-container-image --service-name "$SERVICE" --label kavach --image kavach:latest --region "$REGION" \
  | grep -o ":$SERVICE\.kavach\.[0-9]*" | tail -1)
[ -n "$IMAGE" ] || { echo "push failed" >&2; exit 1; }

SECRET=${KAVACH_SECRET:-$(openssl rand -hex 32)}
# The website opens the live event stream on this container directly (see frontend/src/api.ts).
CORS=${KAVACH_CORS_ORIGINS:-https://agentverse26.vercel.app,https://kavach.pallabdas.me}
CONTAINERS=$(mktemp) ENDPOINT=$(mktemp)
cat > "$CONTAINERS" <<JSON
{"kavach": {"image": "$IMAGE", "ports": {"8765": "HTTP"},
  "environment": {"KAVACH_PUBLIC": "1", "KAVACH_CORS_ORIGINS": "$CORS", "KAVACH_SECRET": "$SECRET", "HOST": "0.0.0.0", "PORT": "8765"}}}
JSON
cat > "$ENDPOINT" <<JSON
{"containerName": "kavach", "containerPort": 8765,
 "healthCheck": {"path": "/api/health", "intervalSeconds": 10, "timeoutSeconds": 5, "healthyThreshold": 2, "unhealthyThreshold": 3, "successCodes": "200"}}
JSON

echo "Deploying $IMAGE"
aws lightsail create-container-service-deployment --service-name "$SERVICE" --region "$REGION" \
  --containers "file://$CONTAINERS" --public-endpoint "file://$ENDPOINT" >/dev/null
rm -f "$CONTAINERS" "$ENDPOINT"
until [ "$(state)" = RUNNING ]; do echo "  deploying ($(state))"; sleep 15; done

URL=$(aws lightsail get-container-services --service-name "$SERVICE" --region "$REGION" --query 'containerServices[0].url' --output text)
echo "Live: $URL"
curl -fsS "${URL%/}/api/health" && echo
