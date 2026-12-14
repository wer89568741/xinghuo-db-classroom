<script setup lang="ts">
import type { Actor } from '../lesson/course.ts'
import chen from '../../work/antigravity/living-office/src/assets/portraits/avatar-chen.jpg'
import tang from '../../work/antigravity/living-office/src/assets/portraits/avatar-tang.jpg'
import lu from '../../work/antigravity/living-office/src/assets/portraits/avatar-lu.jpg'
import su from '../../work/antigravity/living-office/src/assets/portraits/avatar-su.jpg'
import xu from '../../work/antigravity/living-office/src/assets/portraits/avatar-xu.jpg'
import zhou from '../../work/antigravity/living-office/src/assets/portraits/avatar-zhou.jpg'

const avatars: Record<Actor, string> = { chen, tang, lu, su, xu, zhou }
defineProps<{ who: Actor }>()
</script>

<template>
  <span class="portrait" :class="'portrait-' + who" aria-hidden="true">
    <img :src="avatars[who]" alt="" draggable="false" />
  </span>
</template>
