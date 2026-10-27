
<template>
  <div
    ref="overlayRef"
    class="region-overlay"
    @pointerdown="onOverlayDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
  >
    <div
      v-if="selection"
      class="selection-box"
      :style="boxStyle"
      @pointerdown.stop="onMoveDown"
    >
      <!-- 四个角 -->
      <div
        v-for="handle in cornerHandles"
        :key="handle"
        class="handle corner"
        :class="handle"
        @pointerdown.stop="onResizeDown($event, handle)"
      />

      <!-- 四条边 -->
      <div
        v-for="handle in edgeHandles"
        :key="handle"
        class="handle edge"
        :class="handle"
        @pointerdown.stop="onResizeDown($event, handle)"
      />
    </div>

    <!-- 确认 / 取消 -->
    <div
      v-if="selection && selection.width >= 4 && selection.height >= 4"
      class="selection-toolbar"
      :style="toolbarStyle"
      @pointerdown.stop
    >
      <button
        class="action-button cancel"
        title="取消框选"
        @click.stop="emit('cancel')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>

      <button
        class="action-button confirm"
        title="确认选区"
        @click.stop="confirmSelection"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m5 12 4 4L19 6" />
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

interface SelectionRect {
  x: number
  y: number
  width: number
  height: number
}

type ResizeHandle =
  | 'nw' | 'n' | 'ne'
  | 'w' | 'e'
  | 'sw' | 's' | 'se'

type DragMode = 'create' | 'move' | 'resize'

const emit = defineEmits<{
  (e: 'confirm', rect: SelectionRect): void
  (e: 'cancel'): void
}>()

const overlayRef = ref<HTMLDivElement | null>(null)
const selection = ref<SelectionRect | null>(null)

const cornerHandles: ResizeHandle[] = [
  'nw', 'ne', 'sw', 'se'
]

const edgeHandles: ResizeHandle[] = [
  'n', 's', 'w', 'e'
]

let dragMode: DragMode | null = null
let activeHandle: ResizeHandle | null = null
let startX = 0
let startY = 0
let originalRect: SelectionRect | null = null

const boxStyle = computed(() => {
  const rect = selection.value
  if (!rect) return {}

  return {
    left: `${rect.x}px`,
    top: `${rect.y}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`
  }
})

const toolbarStyle = computed(() => {
  const rect = selection.value
  const el = overlayRef.value
  if (!rect || !el) return {}

  const width = el.clientWidth
  const height = el.clientHeight
  const toolbarHeight = 48

  const below = rect.y + rect.height + toolbarHeight + 10 <= height

  return {
    left: `${clamp(rect.x + rect.width / 2, 50, width - 50)}px`,
    top: `${clamp(
      below ? rect.y + rect.height + 10 : rect.y - toolbarHeight - 10,
      0,
      height - toolbarHeight
    )}px`
  }
})

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function capturePointer(event: PointerEvent) {
  overlayRef.value?.setPointerCapture(event.pointerId)
}

function getLocalPoint(event: PointerEvent) {
  const rect = overlayRef.value!.getBoundingClientRect()

  return {
    x: clamp(event.clientX - rect.left, 0, rect.width),
    y: clamp(event.clientY - rect.top, 0, rect.height)
  }
}

function onOverlayDown(event: PointerEvent) {
  if (event.button !== 0) return

  const point = getLocalPoint(event)

  dragMode = 'create'
  activeHandle = null
  startX = point.x
  startY = point.y

  selection.value = {
    x: point.x,
    y: point.y,
    width: 0,
    height: 0
  }

  originalRect = { ...selection.value }

  capturePointer(event)
}

function onMoveDown(event: PointerEvent) {
  if (event.button !== 0 || !selection.value) return

  const point = getLocalPoint(event)

  dragMode = 'move'
  activeHandle = null
  startX = point.x
  startY = point.y
  originalRect = { ...selection.value }

  capturePointer(event)
}

function onResizeDown(
  event: PointerEvent,
  handle: ResizeHandle
) {
  if (event.button !== 0 || !selection.value) return

  const point = getLocalPoint(event)

  dragMode = 'resize'
  activeHandle = handle
  startX = point.x
  startY = point.y
  originalRect = { ...selection.value }

  capturePointer(event)
}

function onPointerMove(event: PointerEvent) {
  if (!dragMode || !originalRect) return

  const point = getLocalPoint(event)
  const dx = point.x - startX
  const dy = point.y - startY

  const maxWidth = overlayRef.value!.clientWidth
  const maxHeight = overlayRef.value!.clientHeight

  if (dragMode === 'create') {
    selection.value = {
      x: Math.min(startX, point.x),
      y: Math.min(startY, point.y),
      width: Math.abs(point.x - startX),
      height: Math.abs(point.y - startY)
    }
    return
  }

  if (dragMode === 'move') {
    const rect = originalRect

    selection.value = {
      ...rect,
      x: clamp(rect.x + dx, 0, maxWidth - rect.width),
      y: clamp(rect.y + dy, 0, maxHeight - rect.height)
    }
    return
  }

  if (dragMode === 'resize' && activeHandle) {
    const rect = originalRect

    let left = rect.x
    let top = rect.y
    let right = rect.x + rect.width
    let bottom = rect.y + rect.height

    if (activeHandle.includes('w')) {
      left = clamp(rect.x + dx, 0, right - 1)
    }

    if (activeHandle.includes('e')) {
      right = clamp(
        rect.x + rect.width + dx,
        left + 1,
        maxWidth
      )
    }

    if (activeHandle.includes('n')) {
      top = clamp(rect.y + dy, 0, bottom - 1)
    }

    if (activeHandle.includes('s')) {
      bottom = clamp(
        rect.y + rect.height + dy,
        top + 1,
        maxHeight
      )
    }

    selection.value = {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top
    }
  }
}

function onPointerUp() {
  dragMode = null
  activeHandle = null
  originalRect = null
}

function confirmSelection() {
  const rect = selection.value
  if (!rect || rect.width < 4 || rect.height < 4) return

  emit('confirm', {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height)
  })
}
</script>

<style scoped>


.selection-box {
  position: absolute;
  box-sizing: border-box;
  border: 2px solid #ff3030;
  background: rgb(255 48 48 / 8%);
  cursor: move;
}


.handle {
  position: absolute;
  z-index: 2;
  box-sizing: border-box;
  width: 10px;
  height: 10px;
  background: #fff;
  border: 2px solid #ff3030;
  border-radius: 2px;
}

.nw { left: -6px; top: -6px; cursor: nw-resize; }
.ne { right: -6px; top: -6px; cursor: ne-resize; }
.sw { left: -6px; bottom: -6px; cursor: sw-resize; }
.se { right: -6px; bottom: -6px; cursor: se-resize; }

.edge {
  width: 14px;
  height: 14px;
  border: 0;
  background: transparent;
}

.edge.n {
  top: -7px;
  left: 50%;
  transform: translateX(-50%);
  cursor: n-resize;
}

.edge.s {
  bottom: -7px;
  left: 50%;
  transform: translateX(-50%);
  cursor: s-resize;
}

.edge.w {
  left: -7px;
  top: 50%;
  transform: translateY(-50%);
  cursor: w-resize;
}

.edge.e {
  right: -7px;
  top: 50%;
  transform: translateY(-50%);
  cursor: e-resize;
}

.selection-toolbar {
  position: absolute;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 6px 25px;
  border-radius: 20px;
  background: rgb(255 255 255 / 80%);
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
  transform: translateX(-50%);
}

.region-overlay {
  position: absolute;
  inset: 0;
  z-index: 999999;
  cursor: crosshair;
  user-select: none;
  touch-action: none;
  background: rgb(0 0 0 / 20%);
}

.action-button {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: white;
  cursor: pointer;
  transition: filter 0.15s, transform 0.15s;
}

.action-button:hover {
  filter: brightness(1.12);
  transform: scale(1.06);
}

.action-button svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.cancel { background: #ff3030; }
.confirm { background: #22c55e; }
</style>
