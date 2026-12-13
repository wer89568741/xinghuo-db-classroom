<script setup lang="ts">
defineProps<{ state: 'work' | 'slack' | 'away'; who: string }>()
</script>

<template>
  <div class="cs" :class="state">
    <template v-if="state === 'work'">
      <div class="bar" />
      <div class="side" />
      <div class="lines">
        <i v-for="n in 9" :key="n" :style="{ width: `${30 + ((n * 37) % 55)}%`, marginLeft: `${(n % 3) * 6}%` }" />
      </div>
    </template>
    <template v-else-if="state === 'slack'">
      <div class="shopbar" />
      <div class="cards"><i v-for="n in 6" :key="n" /></div>
    </template>
    <template v-else>
      <div class="lock"><span class="o" /><span class="t">{{ who }} · 已锁定</span></div>
    </template>
  </div>
</template>

<style scoped>
.cs {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 1px;
}
.work {
  background: #1f2633;
}
.bar {
  height: 10%;
  background: #2d3748;
}
.side {
  position: absolute;
  left: 0;
  top: 10%;
  bottom: 0;
  width: 18%;
  background: #262f3d;
}
.lines {
  position: absolute;
  left: 22%;
  top: 16%;
  right: 4%;
  display: flex;
  flex-direction: column;
  gap: 4%;
}
.lines i {
  display: block;
  height: 3px;
  border-radius: 2px;
  background: #7aa2f7;
  opacity: 0.85;
  animation: type 2.4s steps(6) infinite;
}
.lines i:nth-child(3n) {
  background: #9ece6a;
}
.lines i:nth-child(4n) {
  background: #e0af68;
}
@keyframes type {
  0% { clip-path: inset(0 100% 0 0); }
  60%, 100% { clip-path: inset(0 0 0 0); }
}
.slack {
  background: #fff7ef;
}
.shopbar {
  height: 14%;
  background: #ff6a3d;
}
.cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5%;
  padding: 6% 6%;
}
.cards i {
  display: block;
  aspect-ratio: 1;
  border-radius: 3px;
  background: linear-gradient(160deg, #ffd0b5, #ff9f7a);
}
.cards i:nth-child(2n) {
  background: linear-gradient(160deg, #c9e4ff, #8fbdf0);
}
.away {
  background: radial-gradient(ellipse at 50% 45%, #d4f5d9, #b3e4bd);
}
.lock {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6%;
}
.o {
  width: 22%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 36% 34%, #ffd27a, #f07a12 75%);
}
.t {
  font-size: 6px;
  color: #3f6b4a;
  white-space: nowrap;
}
</style>
