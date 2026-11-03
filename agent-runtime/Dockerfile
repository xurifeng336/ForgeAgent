# 保持 alpine 镜像
FROM xurifeng521/forgeagent-base:26.04

WORKDIR /runtime

# 这里的顺序优化：先复制 package.json 安装依赖，利用 Docker 缓存层
COPY package.json /runtime/
RUN npm install

# 再复制构建后的代码
COPY ./dist/ /runtime/

# ✅ 关键点 2：使用 JSON 数组格式 (Exec Form)
CMD ["node", "main.js"]