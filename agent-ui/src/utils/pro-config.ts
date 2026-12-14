
type ServerMode = "try" | "production"

let agentSocketUrl = 'http://localhost:8972';
let agentHttpBaseUrl = 'http://localhost:8973';

let serverMode: ServerMode = 'try'as ServerMode;
// let serverMode: ServerMode = 'production' as ServerMode;

if (serverMode === 'try') {
  agentSocketUrl = 'https://demo-forgeagent-socket.363637.xyz';
  agentHttpBaseUrl = 'https://demo-forgeagent-api.363637.xyz';
}

export {
  agentSocketUrl,
  agentHttpBaseUrl,
  serverMode
};
