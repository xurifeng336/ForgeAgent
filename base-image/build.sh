#!/bin/sh
set -e

IMAGE="forgeagent-base:26.04"
REMOTE_IMAGE="xurifeng521/$IMAGE"

echo "========== Build =========="
docker build -t "$IMAGE" .

echo "========== Tag =========="
docker tag "$IMAGE" "$REMOTE_IMAGE"

echo "========== Push =========="
docker push "$REMOTE_IMAGE"

echo "========== Completed =========="
echo "Image: $REMOTE_IMAGE"