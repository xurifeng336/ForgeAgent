<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { agentHttpBaseUrl } from "@/utils/pro-config";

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
 * 创建文件夹状态
 */
const creating = ref(false)

/**
 * 创建文件夹弹窗
 */
const showCreateDialog = ref(false)

/**
 * 文件夹名称
 */
const directoryName = ref('')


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
async function listDirectory(path: string): Promise<ListDirectoryResult> {
    const response = await fetch(agentHttpBaseUrl + '/listDirectory', {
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
 * 创建文件夹
 */
async function createDirectory(name: string): Promise<ListDirectoryResult> {
     const nextPath = joinPath(
        currentPath.value,
        name
    )
    const response = await fetch(agentHttpBaseUrl + '/createDirectory', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            path: nextPath,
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
 * 打开创建文件夹弹窗
 */
function openCreateDialog() {

    directoryName.value = ''
    error.value = ''
    showCreateDialog.value = true

}


/**
 * 关闭创建文件夹弹窗
 */
function closeCreateDialog() {

    if (creating.value) {
        return
    }

    showCreateDialog.value = false

}


/**
 * 创建文件夹
 */
async function handleCreateDirectory() {

    const name = directoryName.value.trim()

    if (!name || creating.value || loading.value) {
        return
    }

    creating.value = true
    error.value = ''

    try {

        const result = await createDirectory(name)

        if (!result.success) {
            error.value = result.error || 'Failed to create directory'
            return
        }

        showCreateDialog.value = false
        directoryName.value = ''

        // 刷新当前目录
        await loadDirectory(currentPath.value)

    }finally {
        creating.value = false
    }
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
                v-else-if="error && !showCreateDialog"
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


            <!-- 创建文件夹 -->

            <button
                class="create-button"
                :disabled="loading || creating"
                @click="openCreateDialog"
            >
                新建目录
            </button>


            <button
                class="select-button"
                :disabled="loading"
                @click="selectCurrent"
            >
                使用
            </button>

        </div>


        <!-- 创建文件夹弹窗 -->

        <div
            v-if="showCreateDialog"
            class="dialog-mask"
            @click.self="closeCreateDialog"
            @keydown.esc="closeCreateDialog"
            @keydown.enter.prevent="handleCreateDirectory"
        >

            <div class="create-dialog">

                <!-- Header -->

                <div class="dialog-header">

                    <span>
                        新建目录
                    </span>

                    <span
                        class="dialog-close"
                        @click="closeCreateDialog"
                    >
                        ×
                    </span>

                </div>


                <!-- Body -->

                <div class="dialog-body">

                    <input
                        v-model="directoryName"
                        class="directory-input"
                        placeholder="请输入目录名称"
                        autofocus
                        :disabled="creating"
                    />

                    <div
                        v-if="error"
                        class="dialog-error"
                    >
                        {{ error }}
                    </div>

                </div>


                <!-- Footer -->

                <div class="dialog-footer">

                    <button
                        class="dialog-cancel"
                        :disabled="creating"
                        @click="closeCreateDialog"
                    >
                        取消
                    </button>

                    <button
                        class="dialog-confirm"
                        :disabled="creating || !directoryName.trim()"
                        @click="handleCreateDirectory"
                    >
                        {{ creating ? '创建中...' : '创建' }}
                    </button>

                </div>

            </div>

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

    position: relative;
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


/* 创建文件夹按钮 */

.create-button {
    flex-shrink: 0;

    padding: 5px 14px;

    border: 1px solid #454545;
    border-radius: 5px;

    background: #303030;
    color: #ccc;

    cursor: pointer;
}


.create-button:hover:not(:disabled) {
    background: #3a3a3a;
}


.create-button:disabled {
    opacity: 0.5;
    cursor: default;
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


/* Dialog */

.dialog-mask {
    position: absolute;
    inset: 0;

    display: flex;
    align-items: center;
    justify-content: center;

    padding: 16px;

    background: rgba(0, 0, 0, 0.55);

    z-index: 1000;
}


.create-dialog {
    width: 300px;
    max-width: 100%;

    background: #2b2b2b;

    border: 1px solid #414141;
    border-radius: 8px;

    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);

    overflow: hidden;
}


.dialog-header {
    height: 46px;

    display: flex;
    align-items: center;
    justify-content: space-between;

    padding: 0 20px;

    font-size: 14px;
    color: #ddd;

    border-bottom: 1px solid #3a3a3a;
}


.dialog-close {
    font-size: 22px;
    color: #888;

    cursor: pointer;
}


.dialog-close:hover {
    color: #eee;
}


.dialog-body {
    padding: 20px 16px;
}


.dialog-label {
    font-size: 12px;
    color: #aaa;

    margin-bottom: 9px;
}


.directory-input {
    width: 100%;
    height: 34px;

    box-sizing: border-box;

    padding: 0 10px;

    outline: none;

    border: 1px solid #454545;
    border-radius: 5px;

    background: #202020;
    color: #ddd;

    font-size: 13px;
}


.directory-input:focus {
    border-color: #8b5cd2;
}


.directory-input::placeholder {
    color: #666;
}


.dialog-error {
    margin-top: 10px;

    font-size: 12px;
    color: #d88;
}


.dialog-footer {
    height: 52px;

    display: flex;
    align-items: center;
    justify-content: flex-end;

    gap: 10px;

    padding: 0 16px;

    border-top: 1px solid #3a3a3a;

    margin-bottom: -3px;
}


.dialog-cancel,
.dialog-confirm {
    padding: 6px 18px;

    border-radius: 5px;

    font-size: 12px;
    cursor: pointer;
}


.dialog-cancel {
    border: 1px solid #454545;

    background: #303030;
    color: #ccc;
}


.dialog-cancel:hover {
    background: #3a3a3a;
}


.dialog-confirm {
    border: 0;

    background: #8b5cd2;
    color: #fff;
}


.dialog-confirm:hover:not(:disabled) {
    opacity: 0.85;
}


.dialog-confirm:disabled,
.dialog-cancel:disabled {
    opacity: 0.5;
    cursor: default;
}

</style>
