# 迁移记录 · 2026-12-13

**工作区**　原来散放在 `C:\Users\gl\Desktop\长征` 的星火数科项目已迁至 `D:\DATA_BASE`。新目录起初为空，已建立独立本地 Git 仓库，分支为 `main`。没有配置远程或上传资料。

## 范围

| 原位置 | 迁入位置 | 份数 |
| --- | --- | ---: |
| PRD v1.3 | [docs/](../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) | 1 |
| 开发前准备，含用户提供的 Marvis 参考图 | [docs/星火数科_开发前准备/](../docs/星火数科_开发前准备/) | 6 |
| 课程对照和 JSON 映射 | [docs/星火数科_启动评审/](../docs/星火数科_启动评审/) | 2 |
| 早期 PRD、启动建议及验证脚本 | [archive/docs/](../archive/docs/) | 3 |
| spark-studio 样板、原图、脚本、讲义、测试与许可 | [archive/spark-studio/](../archive/spark-studio/) | 13 |

原件合计 25 份，4,253,239 字节。其他长征项目、长征期末复习沙盘、其他课程、视频和本地语音服务留在原处。D 盘的 Obsidian 与教案原库没有迁移或改写。[卡名清单](card-names.txt)只登记了与现有知识点同名的卡片文件名。

## 复核与恢复

- 原件恢复包为 `C:\Users\gl\Desktop\长征\星火数科_迁移前原件_20261213.zip`。ZIP 的 SHA-256 为 `5f2efeb4aaff5d06d687e8e7edaa18c963fc5c3c88bc627fdbbef1dc4c19e5f4`。原 docs 目录留有单独的迁移说明。
- 本地标签 `migration-original` 对应原始提交 `4ccbad81cb1f3e58fe16432ea97538e0ae6b737f`。ZIP 和该提交的 25 个文件路径、字节逐一核过。
- 整理提交 `15392e1` 区分现行资料和历史资料。21 份与原件逐字节一致。PRD v1.3、准备清单、旧启动建议、旧教师试讲卡这 4 份仅替换链接地址。按原路径及整理后路径可查 [SHA-256 清单](migration-sha256.tsv)。此清单记录迁移当时的快照，无需因日常修订而重写。
- `ready-for-agents-v1` 标记首轮协作基线。迁移时使用命令级的 `Codex <codex@localhost>` 记录本地提交，没有改全局 Git 身份。
- 回溯时先用 `git ls-tree -r --name-only migration-original` 查路径，再用 `git show migration-original:相对路径` 查看文本。需要整套原件时可将 ZIP 解压到独立空目录比对，避免覆盖新工作区或其他 Agent 的改动。

迁移只确认文件和资料结构，未运行旧原型或接入任何模型。旧原型缺少 `src/main.js` 的情况见[历史说明](../archive/README.md)。
