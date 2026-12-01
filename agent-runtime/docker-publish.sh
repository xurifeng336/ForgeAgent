#! /bin/bash

source ./version.sh

#直接发布
docker pull $registryUrl/forgeagent-runtime:$VERSION
docker stop forgeagent-runtime || true
docker rm forgeagent-runtime || true
docker run --init -d --name forgeagent-runtime --network=host --restart=always  -p 8972:8972 -p 8973:8973 -v "$PWD/forgeagent-home:/root" -v "$PWD/workspaces:/workspaces" --env-file .env $registryUrl/forgeagent-runtime:$VERSION