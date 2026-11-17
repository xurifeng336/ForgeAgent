import mitt from 'mitt'

type Events = {
    'chat:reference-file': {
        path: string,
        name: string,
        type: "file" | "directory"
    },

    'file:file-preview': string,

    'chat:paste-image-request': string,
    'chat:paste-image-response': {
        path: string,
        name: string,
        type: "file" | "directory"
    },

    'chat:usage': string,

    'chat:modelChange': void
    
}

export const eventBus = mitt<Events>()