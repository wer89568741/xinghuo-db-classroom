<script setup lang="ts">
import { computed, ref } from 'vue'
import { Download, FlaskConical, Play, RefreshCw } from '@lucide/vue'
import { handout } from './handout.ts'
import { saveText } from '../lesson/export.ts'
import { type Trial } from './lab.ts'
import { type Trials, type Step } from './outline.ts'
import checkSQL from '../../docs/课堂样板/第10次课-练习库核对.sql?raw'

const props = defineProps<{ page:Step; trial: Trial; trials:Trials; pending:boolean; error:string }>()
const emit = defineEmits<{run:[guarded:boolean]; switchStock:[]}>()
const prediction = defineModel<'stop'|'pass'|null>('prediction', {required:true})
const summary = ref(false)
const example = ref(false)
const reading = computed(()=>props.trials[props.trial])
const lab = {
  build:['第一关','客户表是空的，先写订单会怎样？','订单表有客户外键。第 1、3 单填 C1，第 2、4 单填 C2。','先写订单','先写客户'],
  alter:['第二关','加了产地列，老商品就有产地吗？','先查原来的 P1，再给商品表添加 Origin，比较两次回查。','只加列','加列并填值'],
  negative:['第二关','把库存改成 −5，数据库会接受吗？','P1 起点为 5 箱。比较有无 Stock ≥ 0 检查时的结果。','无库存检查','有库存检查'],
  zero:['第二关','卖完最后一箱，库存能记 0 吗？','从同样的 5 箱重新开始。只把写入值换成 0。','无库存检查','有库存检查'],
  owner:['第二关','第 5 单写给 C999，谁来收货？','起点只有 C1 和 C2 两个客户，订单数是 4。请先预测。','无客户外键','有客户外键'],
  peer:['第三关','换台电脑，产地还在吗？','同桌从新库第一次运行，再在同库跑同版脚本。两次都不清库。','漏掉改表步骤','同步改表步骤'],
}
const scenario = computed(()=>lab[props.trial])
const tips = {
  build: '在 SSMS 中分表查 COUNT(*)，再核对每张订单的客户号。',
  alter: '先 ALTER TABLE，再 UPDATE。用原商品号查库存和产地。',
  negative: '在个人副本试写后，用原商品号回查。记录数据库的原始反馈。',
  zero: '售罄是合法状态。检查条件要不要包含等号？',
  owner: '查看第 5 单是否存在，再查找不到客户的订单有几条。',
  peer: '作者先不提示。同桌记下脚本版本、首个卡点与回查，修订后重测。',
}
function lessonFile() {
  saveText('湘农鲜达-第10课-个人跟做单.html',handout())
}
</script>

<template>
  <section v-if="page==='brief'" class="file-content">
    <h1>把三张表交给下一位同事</h1>
    <p class="lead">先在 SSMS 建库，再打开“三表字段说明”。每人使用自己的练习库。</p>
    <dl class="lesson-list">
      <div><dt>第一关　30 分</dt><dd>从空库建表，插入样例并核对行数。</dd></div>
      <div><dt>第二关　25 分</dt><dd>补上产地，检查旧数据和异常输入。</dd></div>
      <div><dt>第三关　20 分</dt><dd>互换脚本，原作者先不提示，记录第一次卡点。</dd></div>
    </dl>
    <div class="actions"><button class="key-action" @click="lessonFile"><Download />学生跟做单</button>
      <button class="pick" @click="saveText('练习库只读核对.sql',checkSQL)"><Download />只读核对脚本</button>
      <span>说明 8 分钟，复盘 7 分钟</span></div>
  </section>
  <section v-else-if="page==='connect'" class="file-content">
    <h1>先确认实例，再建自己的练习库</h1>
    <p class="lead">在 SSMS 核对 SQL Server 版本与授权。以下只演示首次建库，库名换成本人代号。</p>
    <pre class="code"><span>CREATE DATABASE</span> XN_Lab_A;
<span>GO
USE</span> XN_Lab_A;
<span>GO
SELECT</span> DB_NAME();</pre>
    <p class="note-line">已有获准空库就直接切换。结果与目标库不符时先停下，别在系统库建表。</p>
  </section>
  <section v-else-if="page==='schema'" class="file-content">
    <h1>第一关　哪些表有先后顺序？</h1>
    <p v-if="!example" class="lead">第一课缺的订单号，现在是 OrderID。这里的 5 箱是新盘点的库存。</p>
    <pre v-if="example" class="code"><span>CREATE TABLE</span> dbo.Product (
  ProductID varchar(10) PRIMARY KEY,
  ProductName nvarchar(40) NOT NULL,
  Stock int NOT NULL CHECK (Stock &gt;= 0)
);
<span>SELECT COUNT(*) FROM</span> dbo.Product;</pre>
    <table v-else class="fields">
      <thead><tr><th>试运行表</th><th>字段</th><th>合成样例</th></tr></thead>
      <tbody>
        <tr><td>商品 Product</td><td>ProductID, ProductName, Stock</td><td>P1　黔阳冰糖橙　5 箱</td></tr>
        <tr><td>客户 Customer</td><td>CustomerID</td><td>C1、C2</td></tr>
        <tr><td>订单 Orders</td><td>OrderID, CustomerID</td><td>1、3 归 C1，2、4 归 C2</td></tr>
      </tbody>
    </table>
    <div class="actions"><button class="pick" @click="example=!example">{{example?'返回三表':'看建表示例'}}</button>
      <span>{{example?'SSMS 片段。建表后先查空表，再写 P1 并重查。':'各表指定主键。商品名用 NVARCHAR，整箱库存用 INT。'}}</span></div>
  </section>
  <section v-else-if="page==='delivery'" class="file-content">
    <h1>同桌收到了哪一版脚本？</h1>
    <dl class="lesson-list">
      <div><dt>交脚本</dt><dd>交最终 .sql 和三次改动记录，附脱敏的 SSMS 反馈。</dd></div>
      <div><dt>交证据</dt><dd>分开记录异库首跑和同库再跑。用 100 字说明卡点与修订。</dd></div>
      <div><dt>独立迁移</dt><dd>试做订单明细。分开测购买量为零、商品不存在两种情况。</dd></div>
    </dl>
    <p>SSMS 中用单独的查询保存建表和数据脚本，不含建库和 USE。点“复跑”在新副本完整执行两次。每次写入前先判断表、记录或列是否已存在。</p>
    <div class="actions"><button class="key-action" @click="lessonFile"><Download />学生跟做单</button>
      <span>预习 6.9，想想约束和数据类型有何不同。</span></div>
  </section>
  <section v-else class="file-content lab-slide">
    <div class="lab-label"><strong>{{scenario[0]}}</strong><span><FlaskConical/> SQLite 沙盒实算　每次使用新副本</span></div>
    <h1>{{scenario[1]}}</h1>
    <p class="lead">{{scenario[2]}}</p>
    <div v-if="page==='build' && !reading" class="actions">
      <span>举手预测，老师代选</span>
      <button class="pick" :aria-pressed="prediction==='stop'" @click="prediction='stop'">外键会拦下</button>
      <button class="pick" :aria-pressed="prediction==='pass'" @click="prediction='pass'">能写入</button>
    </div>
    <div v-if="page!=='build' || reading || prediction" class="actions">
      <template v-if="page==='build' && !reading">
        <button class="key-action" :disabled="pending" @click="emit('run',false)"><Play/>先写订单验证</button>
        <span>也可以先回办公室，点格子衫陆工。</span>
      </template>
      <template v-else>
        <button v-for="flag in [false,true]" :key="String(flag)" class="pick" :disabled="pending"
          :aria-pressed="reading?.guarded===flag" @click="emit('run',flag)"><Play/>{{scenario[flag?4:3]}}</button>
        <button v-if="page==='negative'" class="pick" @click="emit('switchStock')"><RefreshCw/>{{trial==='zero'?'再试 −5':'改试 0'}}</button>
        <button v-if="page==='build'" class="quiet" @click="prediction=null;summary=false">重新预测</button>
      </template>
    </div>
    <div v-if="pending || error" role="status" class="note-line">{{error || '正在核对副本…'}}</div>
    <div v-else-if="reading" class="lab-output" aria-live="polite">
      <table><thead><tr><th v-for="c in reading.result.columns" :key="c">{{c}}</th></tr></thead>
        <tbody><tr v-for="(row,i) in reading.result.rows" :key="i">
          <td v-for="(value,j) in row" :key="j">{{value??'NULL'}}</td></tr></tbody>
      </table>
      <div class="actions"><strong :class="{issue:!reading.result.ok}">{{reading.result.message}}</strong>
        <button v-if="page==='build' && !summary" class="pick" @click="summary=true">教师小结</button></div>
    </div>
    <p v-if="page!=='build' || reading" class="note-line">{{page==='build' && summary ?
      '订单要引用已有客户。先建客户表并写入客户，再写订单。商品表可以独立创建。' :
      page==='build' ? '刚才的预测是“'+(prediction==='pass'?'能写入':'外键会拦下')+'”。请对比两次的订单行数。' : tips[trial]}}</p>
    <p v-if="page==='build' && reading && !reading.guarded && !summary" class="small-note">预设对话　小陈：“订单一行都没进去。”　苏师姐：“先查查，C1 登记了吗？”</p>
    <p v-else class="small-note">机房另验　请在自己的 SQL Server 练习库执行个人脚本，保留原始反馈和回查。</p>
  </section>
</template>
