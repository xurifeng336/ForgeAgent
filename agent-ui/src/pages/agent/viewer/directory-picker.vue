<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {agentHttpBaseUrl} from "@/utils/pro-config";

interface DirectoryItem {
    name: string
    isDirectory: boolean
}

interface ListDirectoryResult {
    success: boolean
    path?: string
    result?: DirectoryItem[]
    error?: string
}

const props = defineProps<{
    /**
     * 初始路径
     *
     * "" 表示 Home
     */
    initialPath?: string
}>()

const emit = defineEmits<{
    select: [path: string]
}>()

/**
 * 当前真实路径
 *
 * "" 表示 Home
 */
const currentPath = ref(props.initialPath ?? '')

/**
 * 当前目录下的目录
 */
const directories = ref<DirectoryItem[]>([])

/**
 * 加载状态
 */
const loading = ref(false)

/**
 * 错误信息
 */
const error = ref('')


/**
 * Breadcrumb
 */
const pathParts = computed(() => {

    if (!currentPath.value) {
        return []
    }

    const normalized = currentPath.value.replace(/\//g, '\\')

    const parts = normalized
        .split('\\')
        .filter(Boolean)

    return parts.map((name, index) => {

        let path = parts
            .slice(0, index + 1)
            .join('\\')

        // C: -> C:\
        if (
            index === 0 &&
            /^[A-Za-z]:$/.test(path)
        ) {
            path += '\\'
        }

        return {
            name,
            path
        }
    })
})


/**
 * 请求后台读取目录
 *
 * 这里替换成你自己的 WebSocket 调用。
 *
 * 后台需要返回：
 *
 * {
 *     success: true,
 *     path: "C:\\Users\\wangpengfei",
 *     result: [...]
 * }
 *
 * 当传入 path === "" 时：
 *
 * path = os.homedir()
 */
async function listDirectory( path: string): Promise<ListDirectoryResult> {
    const response = await fetch(agentHttpBaseUrl+'/listDirectory', {
                                    method: 'POST',
                                    headers: {
                                        'Content-Type': 'application/json'
                                    },
                                    body: JSON.stringify({
                                        path
                                    })
                            })
    return await response.json()
}


/**
 * 加载目录
 */
async function loadDirectory(path: string) {

    if (loading.value) {
        return
    }

    loading.value = true
    error.value = ''

    try {

        const result = await listDirectory(path)

        if (!result.success) {
            error.value = result.error || 'Failed to load directory'
            return
        }

        /*
         * 后台返回的 path 才是真实路径。
         *
         * 特别是：
         *
         * list("")
         *
         * 后台可能返回：
         *
         * path: "C:\\Users\\wangpengfei"
         */
        if (result.path !== undefined) {
            currentPath.value = result.path
        } else {
            currentPath.value = path
        }

        directories.value = (result.result || [])
            .filter(item => item.isDirectory)

    } catch (e) {

        error.value = String(e)

    } finally {

        loading.value = false

    }
}


/**
 * 点击 Breadcrumb
 */
async function clickBreadcrumb(path: string) {

    if (path === currentPath.value) {
        return
    }

    await loadDirectory(path)
}


/**
 * 点击目录
 */
async function clickDirectory(
    directory: DirectoryItem
) {

    if (!directory.isDirectory) {
        return
    }

    const nextPath = joinPath(
        currentPath.value,
        directory.name
    )

    await loadDirectory(nextPath)
}


/**
 * 拼接路径
 *
 * Windows:
 *
 * C:\Users + Desktop
 * ->
 * C:\Users\Desktop
 *
 * Linux:
 *
 * /home/user + Desktop
 * ->
 * /home/user/Desktop
 */
function joinPath(
    parent: string,
    child: string
): string {

    if (!parent) {
        return child
    }

    if (
        parent.endsWith('\\') ||
        parent.endsWith('/')
    ) {
        return parent + child
    }

    if (parent.includes('\\')) {
        return parent + '\\' + child
    }

    return parent + '/' + child
}


/**
 * 选择当前目录
 */
function selectCurrent() {

    emit('select', currentPath.value)

}


/**
 * 初始化
 */
onMounted(() => {

    /*
     * initialPath === ""
     *
     * 后台会自动转换成 Home。
     */
    loadDirectory(currentPath.value)

})
</script>


<template>

    <div class="directory-picker">

        <!-- Breadcrumb -->

        <div class="breadcrumb">

            <!-- Home -->

            <span
                class="breadcrumb-home"
                :class="{
                    current: currentPath === ''
                }"
                @click="clickBreadcrumb('')"
            >
                Home
            </span>


            <!-- Path -->

            <template
                v-for="(part, index) in pathParts"
                :key="part.path"
            >

                <span class="separator">
                    ›
                </span>

                <span
                    class="breadcrumb-item"
                    :class="{
                        current:
                            index === pathParts.length - 1
                    }"
                    @click="clickBreadcrumb(part.path)"
                >
                    {{ part.name }}
                </span>

            </template>

        </div>


        <!-- Directory -->

        <div class="directory-container">

            <!-- Loading -->

            <div
                v-if="loading"
                class="loading"
            >
                Loading...
            </div>


            <!-- Error -->

            <div
                v-else-if="error"
                class="error"
            >
                {{ error }}
            </div>


            <!-- Empty -->

            <div
                v-else-if="directories.length === 0"
                class="empty"
            >
                This folder is empty
            </div>


            <!-- Directory List -->

            <div
                v-else
                class="directory-list"
            >

                <div
                    v-for="directory in directories"
                    :key="directory.name"
                    class="directory-item"
                    @click="clickDirectory(directory)"
                >

                    <span class="directory-icon">
                        📁
                    </span>

                    <span class="directory-name">
                        {{ directory.name }}
                    </span>

                </div>

            </div>

        </div>


        <!-- Footer -->

        <div class="footer">

            <div
                class="current-path"
                :title="currentPath"
            >

                <span v-if="currentPath">
                    {{ currentPath }}
                </span>

                <span
                    v-else
                    class="home-path"
                >
                    Home
                </span>

            </div>


            <button
                class="select-button"
                :disabled="loading"
                @click="selectCurrent"
            >
                使用
            </button>

        </div>

    </div>

</template>


<style scoped>

.directory-picker {
    width: 700px;
    height: 500px;

    display: flex;
    flex-direction: column;

    background: #242424;
    color: #ddd;

    /* border: 1px solid #3a3a3a; */
    border-radius: 8px;

    overflow: hidden;
}


/* Breadcrumb */

.breadcrumb {
    height: 44px;
    font-size: small;

    display: flex;
    align-items: center;

    padding: 0 12px;

    border-bottom: 1px solid #353535;

    white-space: nowrap;
    overflow-x: auto;

    scrollbar-width: none;
}

.breadcrumb::-webkit-scrollbar {
    display: none;
}


.breadcrumb-home,
.breadcrumb-item {
    padding: 5px 7px;

    border-radius: 5px;

    color: #999;

    cursor: pointer;
    flex-shrink: 0;
}


.breadcrumb-home:hover,
.breadcrumb-item:hover {
    background: #303030;
    color: #eee;
}


.breadcrumb-home.current,
.breadcrumb-item.current {
    color: #eee;
}


.separator {
    margin: 0 1px;

    color: #555;

    flex-shrink: 0;
}


/* Directory */

.directory-container {
    flex: 1;
    min-height: 0;

    overflow-y: auto;
}


.directory-list {
    padding: 8px;
}


.directory-item {
    font-size: small;
    height: 36px;

    display: flex;
    align-items: center;

    padding: 0 10px;

    border-radius: 5px;

    cursor: pointer;
}


.directory-item:hover {
    background: #303030;
}


.directory-icon {
    width: 28px;
    flex-shrink: 0;
}


.directory-name {
    overflow: hidden;

    text-overflow: ellipsis;
    white-space: nowrap;
}


/* Loading / Error / Empty */

.loading,
.error,
.empty {
    padding: 30px;

    text-align: center;

    color: #777;
}


.error {
    color: #d88;
}


/* Footer */

.footer {
    height: 48px;

    display: flex;
    align-items: center;

    gap: 12px;

    padding: 0 12px;

    border-top: 1px solid #353535;
}


.current-path {
    flex: 1;
    min-width: 0;

    color: #777;

    font-size: 12px;

    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}


.home-path {
    color: #888;
}


.select-button {
    flex-shrink: 0;

    padding: 5px 14px;

    border: 0;
    border-radius: 5px;

    background: #8b5cd2;
    color: #e4e4e4;

    cursor: pointer;
}


.select-button:hover:not(:disabled) {
    background: #8b5cd2;
    opacity: 0.8;
}


.select-button:disabled {
    opacity: 0.5;

    cursor: default;
}

</style>