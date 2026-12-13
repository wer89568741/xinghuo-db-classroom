<script setup lang="ts">
import { RefreshCw, TriangleAlert } from '@lucide/vue'
import { desk } from './store'
</script>

<template>
  <div class="shop">
    <header>
      <div class="brand"><span class="logo" />湘农鲜达 · 商家后台</div>
      <span class="tag">教学模拟</span>
    </header>
    <div class="sub">
      <span>商品库存（直接读取练习库 dbo.Product）</span>
      <span class="sync"><RefreshCw :size="13" /> 已同步 · 第 {{ desk.dbVersion }} 次</span>
    </div>
    <ul>
      <li v-for="p in desk.products" :key="p.id" :class="{ neg: p.stock < 0, zero: p.stock === 0 }" :data-testid="`shop-${p.id}`">
        <span class="fruit" :class="p.id === 'P3' ? 'peach' : ''"><i /></span>
        <div class="info">
          <b>{{ p.name }}</b>
          <small>{{ p.id }} · {{ p.coop }} · ¥{{ p.price }}/箱</small>
          <em v-if="p.stock < 0"><TriangleAlert :size="13" /> 库存为负：前台可能继续接单，存在超卖风险</em>
          <em v-else-if="p.stock === 0" class="soldout">已售罄</em>
        </div>
        <div class="stock"><strong>{{ p.stock }}</strong><span>箱</span></div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.shop {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #fffaf3;
  font-family: 'Microsoft YaHei UI', 'Microsoft YaHei', sans-serif;
  color: #2b2b2b;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: linear-gradient(90deg, #ff8a3d, #ffb35c);
  color: #fff;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 18px;
  font-weight: 700;
}
.logo {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #ffd27a, #ff7a1a 70%);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.7);
}
.tag {
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.25);
  font-size: 12px;
}
.sub {
  display: flex;
  justify-content: space-between;
  padding: 10px 16px 4px;
  font-size: 12.5px;
  color: #7a6a58;
}
.sync {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
ul {
  list-style: none;
  margin: 0;
  padding: 6px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: auto;
}
li {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid #f1e3cf;
  transition: background 0.4s, border-color 0.4s;
}
li.neg {
  background: #fff0ee;
  border-color: #f2b2a8;
}
.fruit {
  position: relative;
  width: 46px;
  height: 46px;
  flex: none;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #ffc268, #ff7a12 70%);
}
.fruit i {
  position: absolute;
  top: -6px;
  right: 4px;
  width: 16px;
  height: 10px;
  border-radius: 10px 0;
  background: #3f9d4a;
}
.fruit.peach {
  background: radial-gradient(circle at 35% 35%, #ffe0a8, #f39a6b 70%);
}
.info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.info b {
  font-size: 16px;
}
.info small {
  color: #8a7a68;
}
.info em {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-style: normal;
  color: #c0291f;
  font-size: 12.5px;
  font-weight: 600;
}
.info em.soldout {
  color: #8a7a68;
}
.stock {
  display: flex;
  align-items: baseline;
  gap: 3px;
}
.stock strong {
  font-size: 34px;
  color: #6b3a10;
  font-variant-numeric: tabular-nums;
}
li.neg .stock strong {
  color: #c0291f;
}
</style>
