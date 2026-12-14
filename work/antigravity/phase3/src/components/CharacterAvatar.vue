<script setup lang="ts">
import { computed } from 'vue'
import teamSprite from '@repo-assets/team.png'
import { PEOPLE, type Actor } from '../data/e01.ts'

const props = withDefaults(
  defineProps<{
    who: Actor
    size?: 'sm' | 'md' | 'lg'
  }>(),
  { size: 'md' },
)

const meta = computed(() => PEOPLE[props.who])
const bgStyle = computed(() => ({
  backgroundImage: `url(${teamSprite})`,
  backgroundPosition: meta.value.position,
}))
</script>

<template>
  <span
    class="p3-avatar"
    :class="['p3-avatar-' + who, 'p3-avatar-' + size]"
    aria-hidden="true"
  >
    <span class="p3-avatar-sprite" :style="bgStyle"></span>
  </span>
</template>
