<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search } from '@lucide/vue'
import type { Lesson } from './outline.ts'
const props=defineProps<{lesson:Lesson}>()
const term=ref('')
const notes: [number,string,string,string?][]=[
  [1,'订单号 · 同一笔业务怎么认','同一天、同一商品、同一收货人也可能有两笔订单。先找能唯一标记订单的编号。若一笔订单分车运输，还要查每个发货批次。'],
  [1,'签收数量 · 发完和收到差在哪','接单记的是客户需求，发货单记的是装车数量。签收凭证才能说明实际收到了多少。回电话前把三个口径分开。'],
  [1,'Excel · 为什么改过的品名又变回去了','两人从同一个旧副本开始修改。后一份保存时整份覆盖，前一份中的改动就可能丢失。打开桥头合作社台账，分别模拟两人保存。'],
  [1,'数据库、DBMS 和应用程序','数据库保存有组织的数据。数据库管理系统（DBMS）负责读写和约束。商家后台通过它查库存，SSMS 则是开发人员操作数据库的工具。'],
  [0,'SSMS · 连接后先确认什么','看清实例和当前库名。在查询窗口按 F5 运行，选中一段可以单独执行。这里是内存沙盒，实际版本和实例信息需在机房核对。','SELECT @@VERSION;\nSELECT DB_NAME();'],
  [10,'建库和切库 · CREATE DATABASE / USE','新建库后，当前连接仍在原库。先运行建库标签里的脚本，确认切换成功，再在另一个标签写要交给同事的表和数据脚本。'],
  [10,'主键 PRIMARY KEY 与外键 REFERENCES','主键标记一行。外键要能在被引用表中找到对应值。例如一张运单只归一个已有网点，先建网点表，再在运单表里引用它。开工前对照三表字段说明。','BranchID varchar(10) NOT NULL\n  REFERENCES dbo.Branch(BranchID)'],
  [10,'外键报错 · 先插入哪张表','先写被引用的记录。一次写入多行时，每行的外键都要有对应的主键。再 LEFT JOIN 查有没有找不到归属的记录。',"INSERT INTO dbo.Branch (BranchID) VALUES ('B1'), ('B2');"],
  [10,'库存 CHECK · 可以为零吗','售罄时库存可以是 0。写条件时考虑空值及边界，试改后再回查。单独做异常测试，别把故意出错的语句留在交付脚本中。','Quantity int NOT NULL CHECK (Quantity >= 0)'],
  [10,'改表 ALTER TABLE · 旧行要保留','给现有表加列，旧行不会自动填上业务值。先判断是否已有该列，加列后另起批次，按编号填值。商品 P1 的产地需要登记为黔阳。',"IF COL_LENGTH(N'dbo.Branch', N'City') IS NULL\nALTER TABLE dbo.Branch ADD City nvarchar(20);\nGO\nUPDATE dbo.Branch SET City=N'长沙' WHERE BranchID='B1';"],
  [10,'复跑 · 对象已存在、重复键怎么查','把建表和插入分别放到条件后面。沙盒每个条件只接一条语句。空库首跑查漏项，同库再跑查重复。不要靠清库绕开报错。',"IF OBJECT_ID(N'dbo.Branch', N'U') IS NULL\nCREATE TABLE dbo.Branch (BranchID varchar(10) PRIMARY KEY);\nIF NOT EXISTS (SELECT 1 FROM dbo.Branch WHERE BranchID='B1')\nINSERT INTO dbo.Branch (BranchID) VALUES ('B1');"],
]
const found=computed(()=>notes.filter(([lesson,...body])=>(!lesson||lesson===props.lesson)&&body.join(' ').toLowerCase().includes(term.value.trim().toLowerCase())))
</script>
<template>
  <div class="reference">
    <label><Search/><input v-model="term" type="search" aria-label="查找项目资料" :placeholder="lesson===1?'搜索订单号、签收、Excel…':'搜索建库、外键、复跑…'"></label>
    <div class="lookup">
      <details v-for="[,title,text,example] in found" :key="title">
        <summary>{{title}}</summary>
        <p>{{text}}</p><pre v-if="example">{{example}}</pre>
      </details>
      <p v-if="!found.length">没查到这条资料。换个关键词，或问问陆工。</p>
    </div>
  </div>
</template>
<style scoped>
.reference { font-size:1.17em; display:grid; grid-template-rows:auto minmax(0,1fr); min-height:0 }
.reference label { display:flex; align-items:center; gap:.6em; padding:.55em .9em; margin:1.2em 1.35em .4em; border:1px solid #aac4d6; border-radius:.4em; background:#f8fbfe }
.reference label:focus-within { border-color:#2472c8 }
.reference input { flex:1; min-width:0; outline:none; border:0; background:none }
.lookup { overflow:auto; padding:.5em 1.35em 1.25em }
.lookup details { border-bottom:1px solid #dce6ec }
.lookup summary { padding:.86em .25em; cursor:pointer; font-weight:600; color:#204c72 }
.lookup p { padding:0 1.2em 1em; line-height:1.75; color:#3a5268 }
.lookup pre { padding:.9em 1.2em; margin:0 0 1em; background:#f0f5fa; overflow:auto; font:1em/1.55 var(--mono) }
</style>
