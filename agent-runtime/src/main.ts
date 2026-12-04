import AgentRunTime from "./agent/agent-runtime.js";

const agnetRuntime = new AgentRunTime({
    version: '1.0.0',
    isProduction: false,
    isElectron: false,
});

agnetRuntime.start(8972);