import type SocketClient from "./socket-client"

let spaceClient: SocketClient | null = null

export function setSpaceClient(client: SocketClient) {
    spaceClient = client
}

export function getSpaceClient(): SocketClient {
    if (!spaceClient) {
        throw new Error('spaceClient 尚未初始化')
    }
    return spaceClient
}