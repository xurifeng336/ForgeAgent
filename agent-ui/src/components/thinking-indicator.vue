
<template>
  <Transition name="thinking">
    <div v-if="visible" class="thinking-indicator">
      <span class="thinking-icon">
        <svg viewBox="0 0 24 24" fill="none">
          <path
            d="M12 4.5v15M12 8.5C10 5 5 6 5 10
               c-3 2-2 7 2 7 1 3 4 2 5 0
               M12 8.5c2-3.5 7-2.5 7 1.5
               3 2 2 7-2 7-1 3-4 2-5 0"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>

      <span class="thinking-text">正在思考</span>

      <span class="thinking-dots" aria-hidden="true">
        <i></i><i></i><i></i>
      </span>
    </div>
  </Transition>
</template>

<script setup lang="ts">
defineProps<{
  visible: boolean
}>()
</script>

<style scoped>
.thinking-indicator {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 4px 8px;
  color: #7c8da5;
  font-size: 13px;
  line-height: 20px;
  border-radius: 8px;
  background: rgba(145, 166, 195, 0.07);
  border: 1px solid rgba(145, 166, 195, 0.13);
}

.thinking-icon {
  display: flex;
  color: #91a9cb;
}

.thinking-icon svg {
  width: 17px;
  height: 17px;
}

.thinking-text {
  white-space: nowrap;
}

.thinking-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: 1px;
}

.thinking-dots i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: #9aafcc;
  opacity: 0.35;
  animation: thinking-pulse 1.2s infinite ease-in-out;
}

.thinking-dots i:nth-child(2) {
  animation-delay: 0.2s;
}

.thinking-dots i:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes thinking-pulse {
  0%, 60%, 100% {
    opacity: 0.3;
    transform: translateY(0);
  }
  30% {
    opacity: 0.9;
    transform: translateY(-2px);
  }
}

.thinking-enter-active,
.thinking-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.thinking-enter-from,
.thinking-leave-to {
  opacity: 0;
  transform: translateY(2px);
}

@media (prefers-reduced-motion: reduce) {
  .thinking-dots i {
    animation: none;
    opacity: 0.6;
  }

  .thinking-enter-active,
  .thinking-leave-active {
    transition: none;
  }
}
</style>
