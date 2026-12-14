<script setup lang="ts">
import { computed, inject, type Ref } from 'vue'
import { NAMES } from '../../../work/antigravity/living-office/src/scene/layout'
import chen from '../../../work/antigravity/living-office/src/assets/portraits/avatar-chen.jpg'
import tang from '../../../work/antigravity/living-office/src/assets/portraits/avatar-tang.jpg'

// 兼容 OfficeWorld 的原有 Desktop 调用。缩略图按实测内框铺满，不挂载第二套 SQL 引擎。
const props = defineProps<{ mini: boolean; scale: number; owner: string }>()
const opened = inject<Readonly<Ref<boolean>>>('e01-paper-open')
const deskA = computed(() => props.owner === NAMES.chen)
</script>

<template>
  <svg
    class="e01-mini"
    data-testid="e01-mini"
    :data-open="opened"
    aria-hidden="true"
    viewBox="0 0 114 73"
    preserveAspectRatio="none"
  >
    <rect width="114" height="73" fill="#e4ecfa" />
    <path d="M0 0H114V11H0Z" fill="#283560" />
    <path d="M6 5.5H10M14 5.5H34M95 5.5H98M102 5.5H106" stroke="#eaf2ff" stroke-width="2" />

    <!-- 角色的头发会挡住半块屏幕，私信和附件始终在露出的一侧。 -->
    <g :transform="deskA ? 'translate(42 0)' : 'translate(4 0)'">
      <rect y="15" width="68" height="54" rx="3" fill="#f9fcff" />
      <image x="4" y="18" width="14" height="14" :href="deskA ? tang : chen" />
      <circle v-if="!opened" cx="17" cy="19" r="2.4" fill="#ed6543" />
      <path d="M22 22H41M22 28H63" stroke="#455d87" stroke-width="2.5" />
      <g v-if="opened">
        <g v-for="(color, i) in ['#14836d', '#cd702d']" :key="color" :transform="'translate(' + (5 + 31 * i) + ' 36)'">
          <rect width="27" height="28" fill="#fff7e7" stroke="#dbd3c4" />
          <rect width="27" height="5" :fill="color" />
          <path d="M4 11H23M4 16H23M4 21H18" stroke="#b9a891" stroke-width="1.5" />
        </g>
      </g>
      <g v-else>
        <path d="M14 36H45L54 45V64H14Z" fill="#fff1cf" stroke="#d9af68" />
        <path d="M45 36V45H54Z" fill="#e6a63f" />
        <path d="M19 43H37M19 48H47M19 56H44" stroke="#bd945f" stroke-width="1.8" />
        <path d="M14 51H54" stroke="#e1c797" stroke-dasharray="2 2" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
.e01-mini { display: block; width: 100%; height: 100%; pointer-events: none; }
</style>
