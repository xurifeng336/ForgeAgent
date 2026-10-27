
<template>
  <div class="provider-settings">
    <!-- 左侧供应商列表 -->
    <aside class="provider-sidebar">
      <div class="sidebar-header">
        <span class="section-title">模型供应商</span>

        <n-dropdown
          v-if="providers.length < availableProviders.length"
          :options="providerOptions"
          :disabled="providerOptions.length === 0"
          trigger="click"
          @select="addProvider"
        >
          <n-button size="tiny"  text >
            + 添加
          </n-button>
        </n-dropdown>
      </div>

      <div v-if="providers.length" class="provider-list">
        <div
          v-for="provider in providers"
          :key="provider.id"
          class="provider-item"
          :class="{ active: activeId === provider.id }"
          @click="activeId = provider.id"
        >
          <span class="provider-name">{{ provider.name }}</span>

          <n-button
            size="tiny"
            quaternary
            type="error"
            @click.stop="deleteProvider(provider.id)"
          >
            删除
          </n-button>
        </div>
      </div>

      <n-empty v-else description="暂无供应商" size="small" style="margin-top: 50px"/>
    </aside>

    <!-- 右侧配置 -->
    <main class="provider-content">
      <template v-if="activeProvider">

        <!-- API Key -->
        <section class="config-section">
          <div
            class="section-header api-header"
            @click="apiExpanded = !apiExpanded"
          >
            <div class="section-heading">
              <span class="section-title">API Key</span>

              <n-tag
                size="small"
                :type="activeProvider.apiKey ? 'success' : 'default'"
                :bordered="false"
              >
                {{ activeProvider.apiKey ? '已配置' : '未配置' }}
              </n-tag>
            </div>

            <span class="expand-indicator">
              {{ apiExpanded ? '收起 ▲' : '展开 ▼' }}
            </span>
          </div>

          <div v-if="apiExpanded" class="api-content">
            <template v-if="activeProvider.apiKey">
              <div class="api-key-row">
                <span class="masked-key">
                  {{ maskApiKey(activeProvider.apiKey) }}
                </span>

                <n-button
                  size="small"
                  type="error"
                  secondary
                  @click="deleteApiKey(activeProvider.id)"
                >
                  删除
                </n-button>
              </div>
            </template>

            <template v-else>
              <div class="api-input-row">
                <n-input
                  v-model:value="apiKeyDraft"
                  type="password"
                  show-password-on="click"
                  placeholder="请输入 API Key"
                  clearable
                  @keyup.enter="saveApiKey"
                />

                <n-button
                  type="primary"
                  :disabled="!apiKeyDraft.trim()"
                  @click="saveApiKey"
                >
                  保存
                </n-button>
              </div>
            </template>
          </div>
        </section>

        <!-- 模型列表 -->
        <section class="config-section models-section">
          <div class="section-header">
            <div class="section-heading">
              <span class="section-title">模型列表</span>

              <span
                style="font-size: 11px; color: #8b5cd2; margin-left: 2px"
                v-if="!activeProvider.apiKey"
                class="section-hint"
              >
                请先配置 API Key
              </span>
            </div>
          </div>

          <div
            v-if="activeProvider.models.length"
            class="model-list"
            :class="{ 'model-list-disabled': !activeProvider.apiKey }"
          >
            <div
              v-for="model in activeProvider.models"
              :key="model.id"
              class="model-item"
              :class="{
                selected:
                  selectedModelKey === getModelKey(activeProvider.id, model.id),
                disabled: !activeProvider.apiKey
              }"
              :aria-disabled="!activeProvider.apiKey"
              @click="selectModel(activeProvider.id, model.id)"
            >
              <span class="model-id">{{ model.id }}</span>

              <div class="model-actions">
                <span
                  v-if="
                    selectedModelKey ===
                    getModelKey(activeProvider.id, model.id)
                  "
                  class="selected-check"
                >
                  ✓
                </span>

                <n-button
                  size="tiny"
                  quaternary
                  type="error"
                  :disabled="!activeProvider.apiKey"
                  @click.stop="deleteModel(activeProvider.id, model.id)"
                >
                  删除
                </n-button>
              </div>
            </div>
          </div>

          <n-empty
            v-else
            description="暂无模型"
            size="small"
          />

          <!-- 默认只显示添加按钮 -->
          <div class="add-model-area">
            <template v-if="!addingModel">
              <n-button
                size="small"
                secondary
                @click="startAddModel"
              >
                + 添加模型
              </n-button>
            </template>

            <!-- 点击添加后才出现输入框和保存按钮 -->
            <template v-else>
              <div class="add-model-row">
                <n-input
                  ref="modelInputRef"
                  v-model:value="modelDraft"
                  placeholder="输入模型 ID"
                  clearable
                  @keyup.enter="addModel"
                  @keyup.esc="cancelAddModel"
                />

                <n-button
                  type="primary"
                  :disabled="!modelDraft.trim()"
                  @click="addModel"
                >
                  保存
                </n-button>

                <n-button
                  secondary
                  @click="cancelAddModel"
                >
                  取消
                </n-button>
              </div>
            </template>
          </div>

          <!-- <div class="selection-hint">
            <template v-if="selectedModelKey">
              当前全局选中：
              <strong>{{ selectedModelKey }}</strong>
            </template>
            <template v-else>
              当前没有选中的模型
            </template>
          </div> -->
        </section>
      </template>

      <n-empty
        v-else
        description="请先添加一个供应商"
        class="empty-content"
      />
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {eventBus} from '@/pages/agent/event/event-bus'
import {
  NButton,
  NDropdown,
  NEmpty,
  NInput,
  NTag
} from 'naive-ui'
import { agentHttpBaseUrl } from '@/utils/pro-config'

interface ModelItem {
  id: string
}

interface ProviderItem {
  id: string
  name: string
  apiKey: string
  models: ModelItem[]
}

interface AvailableProvider {
  id: string
  name: string
  apiKey: string
  models: ModelItem[]
}

/**
 * 支持添加的供应商及其默认模型。
 * 按实际接入情况修改即可。
 */
const availableProviders: AvailableProvider[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    apiKey: '',
    models: [{ id: 'deepseek-flash'}, { id: 'deepseek-v4-pro' }],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    apiKey: '',
    models: [{ id: 'gpt-6-luna' }, { id: 'gpt-6.1-sol' }, { id: 'gpt-6-astra'}],
  },
  {
    id: 'google',
    name: 'Google',
    apiKey: '',
    models: [{ id: 'gemini-3.5-flash-lite' }, { id: 'gemini-3.8-flash'}],
  }
]

/**
 * 默认只有 DeepSeek。
 */
const providers = ref<ProviderItem[]>([
  ...availableProviders
])

const activeId = ref('deepseek')

/**
 * 初始没有配置 API Key，因此初始没有选中的模型。
 */
const selectedModelKey = ref('')

const apiExpanded = ref(false)
const apiKeyDraft = ref('')
const modelDraft = ref('')

/**
 * 控制添加模型表单是否显示。
 */
const addingModel = ref(false)
const modelInputRef = ref<InstanceType<typeof NInput> | null>(null)

const activeProvider = computed(() => {
  return providers.value.find(
    provider => provider.id === activeId.value
  ) ?? null
})

const providerOptions = computed(() => {
  const existingIds = new Set(
    providers.value.map(provider => provider.id)
  )

  return availableProviders
    .filter(provider => !existingIds.has(provider.id))
    .map(provider => ({
      label: provider.name,
      key: provider.id
    }))
})

/**
 * 切换供应商时，重置输入状态。
 */
watch(activeId, () => {
  apiKeyDraft.value = ''
  modelDraft.value = ''
  addingModel.value = false
  apiExpanded.value = false
})

function getModelKey(providerId: string, modelId: string) {
  return `${providerId}:${modelId}`
}

/**
 * 添加供应商，并附带一个默认模型。
 * 不自动选中其模型。
 */
function addProvider(providerId: string) {
  const definition = availableProviders.find(
    provider => provider.id === providerId
  )

  if (!definition) return

  if (providers.value.some(provider => provider.id === providerId)) {
    return
  }

  providers.value.push({
    id: definition.id,
    name: definition.name,
    apiKey: '',
    models: definition.models
  })

  activeId.value = definition.id

  saveProviders()
}

/**
 * 删除供应商。
 * 如果它包含当前选中的模型，清空选中状态，不自动切换。
 */
function deleteProvider(providerId: string) {
  const selectedPrefix = `${providerId}:`

  if (selectedModelKey.value.startsWith(selectedPrefix)) {
    selectedModelKey.value = ''
  }

  providers.value = providers.value.filter(
    provider => provider.id !== providerId
  )

  if (activeId.value === providerId) {
    activeId.value = providers.value[0]?.id ?? ''
  }

  saveProviders()
}

/**
 * 保存 API Key。
 * 接入 Proxy 后，可以在这里先调用加密接口，
 * 再将密文写入 provider.apiKey。
 */
async function saveApiKey() {
  const provider = activeProvider.value
  const value = apiKeyDraft.value.trim()

  if (!provider || !value) return

  const streamRes = await fetch(agentHttpBaseUrl + '/encodeApiKey', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ apiKey: value })
  })

  const res = await streamRes.json()
  if (res.success) {
    provider.apiKey = res.result
    apiKeyDraft.value = ''

    saveProviders()
  }
}

/**
 * 删除 API Key。
 * 删除后，如果当前选中模型属于该供应商，清空选中状态。
 */
function deleteApiKey(providerId: string) {
  const provider = providers.value.find(
    item => item.id === providerId
  )

  if (!provider) return

  provider.apiKey = ''
  apiKeyDraft.value = ''

  if (selectedModelKey.value.startsWith(`${providerId}:`)) {
    selectedModelKey.value = ''
  }

  saveProviders()
}

function maskApiKey(_apiKey: string) {
  return '*'.repeat(40)
}

/**
 * 开始添加模型，显示输入框并聚焦。
 */
async function startAddModel() {
  addingModel.value = true
  modelDraft.value = ''

  await nextTick()
  modelInputRef.value?.focus()
}

/**
 * 保存模型。
 * 保存成功后收起输入框。
 * 不自动选中新增模型。
 */
function addModel() {
  const provider = activeProvider.value
  const modelId = modelDraft.value.trim()

  if (!provider || !modelId) return

  const exists = provider.models.some(
    model => model.id === modelId
  )

  if (exists) return

  provider.models.push({ id: modelId })

  modelDraft.value = ''
  addingModel.value = false

  saveProviders()
}

/**
 * 取消添加并收起输入框。
 */
function cancelAddModel() {
  modelDraft.value = ''
  addingModel.value = false
}

/**
 * 只有已配置 API Key 的供应商，才能选中模型。
 */
function selectModel(providerId: string, modelId: string) {
  const provider = providers.value.find(
    item => item.id === providerId
  )

  if (!provider?.apiKey) return

  const exists = provider.models.some(
    model => model.id === modelId
  )

  if (!exists) return

  selectedModelKey.value = getModelKey(providerId, modelId)

  saveProviders()
}

/**
 * 删除模型。
 * 如果删除的是当前选中模型，只清空选中状态，不自动切换。
 */
function deleteModel(providerId: string, modelId: string) {
  const provider = providers.value.find(
    item => item.id === providerId
  )

  if (!provider?.apiKey) return

  provider.models = provider.models.filter(
    model => model.id !== modelId
  )

  if (
    selectedModelKey.value === getModelKey(providerId, modelId)
  ) {
    selectedModelKey.value = ''
  }

  saveProviders()
}



async function listProviders(onmounted = false){
  const streamRes = await fetch(agentHttpBaseUrl + '/loadModelsConfig', {
      method: 'POST',
      headers: {
          'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
  })
  const res = await streamRes.json()
  if(res.success){
      const config = res.result;
      providers.value = config.providers
      selectedModelKey.value = config.selected
      if(onmounted){
        if(config.selected && config.selected != ''){
            activeId.value = config.selected?.split(':')[0]
        }else{
            activeId.value = providers.value[0]?.id
        }
      }
  }
}

async function saveProviders() {
  const config = {
      providers: providers.value,
      selected: selectedModelKey.value
  }
  const streamRes = await fetch(agentHttpBaseUrl + '/saveModelsConfig', {
      method: 'POST',
      headers: {
          'Content-Type': 'application/json'
      },
      body: JSON.stringify({config})
  })
  const res = await streamRes.json()
  if(res.success){
    eventBus.emit("chat:modelChange")
    await listProviders()
  }
}

onMounted(() => {
  listProviders(true)
})

</script>

<style scoped>
.provider-settings {
  display: flex;
  width: 100%;
  height: 100%;
  color: var(--n-text-color);
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
  overflow: hidden;
}

.provider-sidebar {
  display: flex;
  flex: 0 0 220px;
  flex-direction: column;
  min-width: 0;
  background: var(--n-color-embedded);
  border-right: 1px solid #2d2d30;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 16px 12px;
  border-bottom: 1px solid var(--n-border-color);
}

.section-title {
  font-size: 14px;
  font-weight: 600;
}

.provider-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: 8px;
}

.provider-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: small;
  min-width: 0;
  padding: 8px 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.15s;
}

.provider-item:hover {
  background: #303030;
}

.provider-item.active {
  color: var(--n-primary-color);
  background: #303030;
}

.provider-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.provider-content {
  flex: 1;
  min-width: 0;
  padding: 20px;
  padding-top: 10px;
}

.content-header {
  margin-bottom: 20px;
}

.content-header h3 {
  margin: 0;
  color: var(--n-text-color);
  font-size: 18px;
  font-weight: 600;
}

.config-section {
  margin-bottom: 20px;
  border: 1px solid #303030;
  border-radius: 10px;
  overflow: hidden;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
}

.api-header {
  cursor: pointer;
  user-select: none;
}

.api-header:hover {
  background: var(--n-hover-color);
}

.section-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.section-hint {
  color: var(--n-text-color-3);
  font-size: 12px;
  font-weight: normal;
}

.expand-indicator {
  flex-shrink: 0;
  color: var(--n-text-color-3);
  font-size: 12px;
}

.api-content {
  padding: 16px;
  border-top: 1px solid var(--n-border-color);
}

.api-key-row,
.api-input-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.masked-key {
  flex: 1;
  min-width: 0;
  padding: 5px 1px;
  color: var(--n-text-color);
  background: var(--n-color-embedded);
  border: 1px solid var(--n-border-color);
  border-radius: 5px;
  font-family: monospace;
  font-size: 13px;
  overflow-wrap: anywhere;
}

.api-input-row .n-input,
.add-model-row .n-input {
  flex: 1;
  min-width: 0;
}

.models-section .section-header {
  border-bottom: 1px solid var(--n-border-color);
}

.model-list {
  display: flex;
  flex-direction: column;
}

.model-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
  padding: 10px 16px;
  border-bottom: 1px solid #2d2d30;
  cursor: pointer;
  transition: background-color 0.15s;
  font-size: small;
}

.model-item:last-child {
  border-bottom: none;
}

.model-item:hover {
  background: #303030;
}

.model-item.selected {
  /* background: var(--n-primary-color-suppl); */
}

.model-item.disabled {
  color: var(--n-text-color-3);
  cursor: not-allowed;
}

.model-list-disabled .model-item:hover {
  background: transparent;
}

.model-id {
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: monospace;
  font-size: 13px;
}

.model-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 12px;
}

.selected-check {
  font-weight: 700;
}

.add-model-area {
  padding: 14px 16px;
  border-top: 1px solid var(--n-border-color);
}

.add-model-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.selection-hint {
  padding: 10px 16px;
  color: var(--n-text-color-3);
  border-top: 1px solid var(--n-border-color);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.selection-hint strong {
  color: var(--n-text-color);
  font-weight: 500;
}

.empty-content {
  margin: auto;
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
  height: 100%;
}

@media (max-width: 600px) {
  .provider-sidebar {
    flex-basis: 135px;
  }

  .provider-content {
    padding: 12px;
  }

  .api-input-row,
  .add-model-row {
    flex-wrap: wrap;
  }
}
</style>
