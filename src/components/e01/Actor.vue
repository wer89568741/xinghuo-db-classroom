<script setup lang="ts">
import { CAST_ASSETS } from '../../../work/antigravity/ag04/src/portraits'
import CharacterAvatar from '../../../work/antigravity/ag04/src/CharacterAvatar.vue'
import type { Actor } from '../../lesson/course.ts'

withDefaults(defineProps<{ who: Actor; size?: 'sm' | 'md' | 'lg' }>(), { size: 'md' })
</script>

<template>
  <img v-if="size === 'lg'" class="p3-avatar real-photo" :src="CAST_ASSETS[who].portrait" alt="" draggable="false">
  <CharacterAvatar v-else :who="who" :size="size" />
</template>

<style scoped>
.p3-avatar.real-photo { object-fit: cover; object-position: 50% 20%; }
</style>
