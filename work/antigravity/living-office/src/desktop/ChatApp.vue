<script setup lang="ts">
import { desk } from './store'
</script>

<template>
  <div class="chat">
    <aside>
      <div class="ch on"># 研发一组</div>
      <div class="ch">工单 04 · 批量导入</div>
      <div class="ch">湘农鲜达对接</div>
    </aside>
    <main>
      <div v-for="(m, i) in desk.chat" :key="i" class="msg">
        <span class="av" :style="{ background: m.color }">{{ m.from.slice(0, 1) }}</span>
        <div>
          <div class="meta"><b>{{ m.from }}</b><time>{{ m.time }}</time></div>
          <p>{{ m.text }}</p>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.chat {
  flex: 1;
  min-height: 0;
  display: flex;
  background: #fff;
  font-family: 'Microsoft YaHei UI', 'Microsoft YaHei', sans-serif;
  font-size: 13.5px;
}
aside {
  width: 150px;
  flex: none;
  padding: 10px 6px;
  background: #2e3440;
  color: #c9d1dd;
}
.ch {
  padding: 7px 10px;
  border-radius: 6px;
  margin-bottom: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ch.on {
  background: #4c566a;
  color: #fff;
}
main {
  flex: 1;
  overflow: auto;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.msg {
  display: flex;
  gap: 10px;
}
.av {
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 8px;
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 700;
}
.meta {
  display: flex;
  gap: 8px;
  align-items: baseline;
}
.meta time {
  color: #8a94a3;
  font-size: 12px;
}
p {
  margin: 3px 0 0;
  line-height: 1.5;
  color: #263140;
}
</style>
