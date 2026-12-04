
FROM ubuntu:26.04

ENV DEBIAN_FRONTEND=noninteractive \
    TZ=Asia/Shanghai \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    PYTHONUTF8=1 \
    PYTHONIOENCODING=utf-8 \
    PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright \
    PLAYWRIGHT_SKIP_BROWSER_GC=1

# -----------------------------
# Version configuration
# -----------------------------
ARG PLAYWRIGHT_VERSION=1.64.1
ARG IMAGEMAGICK_VERSION=7.1.2-35

# -----------------------------
# System dependencies
# -----------------------------
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    wget \
    git \
    tzdata \
    unzip \
    xz-utils \
    build-essential \
    pkg-config \
    python3 \
    python3-dev \
    python3-pip \
    python3-venv \
    pandoc \
    ffmpeg \
    yt-dlp \
    libreoffice \
    fontconfig \
    fonts-noto-core \
    fonts-noto-cjk \
    fonts-liberation \
    fonts-crosextra-carlito \
    fonts-crosextra-caladea \
    && ln -sf /usr/bin/python3 /usr/local/bin/python \
    && ln -sf /usr/bin/pip3 /usr/local/bin/pip \
    && ln -snf /usr/share/zoneinfo/${TZ} /etc/localtime \
    && echo "${TZ}" > /etc/timezone \
    && fc-cache -f \
    && rm -rf /var/lib/apt/lists/*

# -----------------------------
# Windows font aliases
# -----------------------------
RUN cat > /etc/fonts/conf.d/60-winfonts-alias.conf <<'EOF'
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
 <!-- 中文：衬线族（中文名 / 英文名必须映射到同一族，这是本次问题的根因） -->
  <match target="pattern"><test name="family"><string>宋体</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>SimSun</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>新宋体</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>NSimSun</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>楷体</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>KaiTi</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <!-- 新增：仿宋 -->
  <match target="pattern"><test name="family"><string>仿宋</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>FangSong</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>思源宋体</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>

  <!-- 中文：无衬线族 -->
  <match target="pattern"><test name="family"><string>微软雅黑</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>Microsoft YaHei</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <!-- 新增：Word 实际常写 UI 变体 -->
  <match target="pattern"><test name="family"><string>Microsoft YaHei UI</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>黑体</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>SimHei</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>等线</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>DengXian</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <!-- 新增：Mac / 思源系来源 -->
  <match target="pattern"><test name="family"><string>苹方</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>PingFang SC</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>华文细黑</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>STHeiti</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>思源黑体</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>

  <!-- 等宽：改成 Mono CJK，让代码块里的中文也对齐 -->
  <match target="pattern"><test name="family"><string>Consolas</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans Mono CJK SC</string></edit></match>

  <!-- 西文 -->
  <match target="pattern"><test name="family"><string>Segoe UI</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans</string></edit></match>
  <match target="pattern"><test name="family"><string>Arial</string></test>
    <edit name="family" mode="assign" binding="same"><string>Liberation Sans</string></edit></match>
  <match target="pattern"><test name="family"><string>Times New Roman</string></test>
    <edit name="family" mode="assign" binding="same"><string>Liberation Serif</string></edit></match>
  <match target="pattern"><test name="family"><string>Courier New</string></test>
    <edit name="family" mode="assign" binding="same"><string>Liberation Mono</string></edit></match>

   <!-- 繁体中文 -->
  <match target="pattern"><test name="family"><string>Microsoft JhengHei</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK TC</string></edit></match>
  <match target="pattern"><test name="family"><string>微軟正黑體</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK TC</string></edit></match>
  <match target="pattern"><test name="family"><string>新細明體</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK TC</string></edit></match>
  <match target="pattern"><test name="family"><string>PMingLiU</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK TC</string></edit></match>

  <!-- 思源英文族名 -->
  <match target="pattern"><test name="family"><string>Source Han Sans SC</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>Source Han Sans TC</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK TC</string></edit></match>
  <match target="pattern"><test name="family"><string>Source Han Serif SC</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK SC</string></edit></match>
  <match target="pattern"><test name="family"><string>Source Han Serif TC</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK TC</string></edit></match>

  <match target="pattern"><test name="family"><string>Microsoft JhengHei UI</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK TC</string></edit></match>

  <match target="pattern"><test name="family"><string>Source Han Sans HK</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Sans CJK HK</string></edit></match>
  <match target="pattern"><test name="family"><string>Source Han Serif HK</string></test>
    <edit name="family" mode="assign" binding="same"><string>Noto Serif CJK HK</string></edit></match>

</fontconfig>
EOF

RUN fc-cache -f

# -----------------------------
# Node.js 24
# -----------------------------
RUN curl -fsSL https://deb.nodesource.com/setup_24.x | bash - \
    && apt-get update \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# -----------------------------
# uv
# -----------------------------
RUN curl -LsSf https://astral.sh/uv/install.sh \
    | env UV_INSTALL_DIR=/usr/local/bin UV_NO_MODIFY_PATH=1 sh

# -----------------------------
# ImageMagick 7 (Official AppImage)
# -----------------------------
RUN set -eux; \
    cd /tmp; \
    curl -fL -o imagemagick.AppImage \
      "https://github.com/ImageMagick/ImageMagick/releases/download/${IMAGEMAGICK_VERSION}/ImageMagick-${IMAGEMAGICK_VERSION}-gcc-x86_64.AppImage"; \
    echo "f111044ed06b68cfb478df724c5a32d35145afa21073242f888d234a2f8cc002  imagemagick.AppImage" | sha256sum -c -; \
    chmod +x imagemagick.AppImage; \
    ./imagemagick.AppImage --appimage-extract; \
    mkdir -p /opt/imagemagick; \
    cp -a squashfs-root/. /opt/imagemagick/; \
    test -e /opt/imagemagick/AppRun; \
    printf '#!/bin/sh\nexec /opt/imagemagick/AppRun "$@"\n' > /usr/local/bin/magick; \
    chmod +x /usr/local/bin/magick; \
    rm -rf /tmp/imagemagick.AppImage /tmp/squashfs-root

# -----------------------------
# Chromium (Playwright)
# -----------------------------
RUN npx --yes playwright@${PLAYWRIGHT_VERSION} install --with-deps chromium \
    && chmod -R a+rX /opt/ms-playwright \
    && CHROME_BIN="$(find /opt/ms-playwright -type f -name chrome -executable | head -n 1)" \
    && test -n "$CHROME_BIN" \
    && ln -s "$CHROME_BIN" /usr/local/bin/chromium \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /root/.npm

# -----------------------------
# ForgeAgent workspace
# -----------------------------
WORKDIR /opt/forgeagent

# -----------------------------
# Verify installed dependencies
# -----------------------------
RUN set -eux; \
    node --version; \
    npm --version; \
    python --version; \
    python3 --version; \
    pip --version; \
    pip3 --version; \
    uv --version; \
    pandoc --version; \
    ffmpeg -version; \
    yt-dlp --version; \
    soffice --version; \
    magick -version; \
    chromium --version; \
    fc-list :lang=zh family | sort -u

CMD ["bash"]
