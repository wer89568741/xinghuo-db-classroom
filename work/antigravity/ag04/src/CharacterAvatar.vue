<script setup lang="ts">
import { computed } from 'vue'
import { PEOPLE, type Actor } from '../../phase3/src/data/e01'
import { CAST_ASSETS } from './portraits'

const props = withDefaults(
  defineProps<{
    who: Actor
    size?: 'sm' | 'md' | 'lg'
  }>(),
  { size: 'md' },
)

const meta = computed(() => PEOPLE[props.who])
const asset = computed(() => CAST_ASSETS[props.who])
</script>

<template>
  <span
    class="ag04-avatar"
    :class="['is-' + who, 'is-' + size]"
    :style="{ '--avatar-accent': meta.accent }"
    aria-hidden="true"
  >
    <img :src="asset.avatar" alt="" draggable="false" />
  </span>
</template>

<style scoped>
.ag04-avatar {
  --avatar-accent: #2c5a8f;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: 50%;
  overflow: hidden;
  background: #edf2f7;
  border: 2px solid color-mix(in srgb, var(--avatar-accent) 42%, #ffffff);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.14);
}

.ag04-avatar.is-sm {
  width: 38px;
  height: 38px;
}

.ag04-avatar.is-md {
  width: 48px;
  height: 48px;
}

.ag04-avatar.is-lg {
  width: 66px;
  height: 66px;
  border-width: 2.5px;
}

.ag04-avatar img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center top;
  user-select: none;
  pointer-events: none;
}
</style>
