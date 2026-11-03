#! /bin/bash

source ./version.sh

npm run build

#打包本地镜像
docker build -t=forgeagent-runtime:$VERSION .

#将本地镜像标记为远程镜像
docker tag forgeagent-runtime:$VERSION $registryUrl/forgeagent-runtime:$VERSION

#推送到远程镜像 (权限配置在 ./m2/settings.xml)
docker push $registryUrl/forgeagent-runtime:$VERSION

#删除本地镜像，避免本地镜像越来越大
docker rmi -f $(docker images |grep forgeagent-runtime |awk '{print $3}')
