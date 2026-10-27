
npm run build -w agent-runtime
npm run dev -w agent-electron

"build:win": "npm run build && electron-builder --win"



`"build:win": "npm run build -w agent-runtime && node ./scripts/package-win.cjs --win"`


`"build:win": "npm run build -w agent-runtime && npm run build && electron-builder --win"`
