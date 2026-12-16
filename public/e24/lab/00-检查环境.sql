-- 第24课 | 湘农鲜达 | 四表练习 | 检查环境
-- 用 SSMS 打开。确认连接自己的本机实例，取消文字选区，整份执行（F5）。
-- 只读。若已经存在同名库，先看手册第 2 页。请勿删除或覆盖。
SELECT @@SERVERNAME AS 当前实例, SERVERPROPERTY('ProductVersion') AS 引擎版本,
       SERVERPROPERTY('InstanceDefaultBackupPath') AS 默认备份目录,
       GETDATE() AS 服务器时间;
SELECT name AS 已存在的同名库, state_desc AS 状态
FROM sys.databases
WHERE name IN (N'XiangNong_Lab', N'XiangNong_Lab_Full',
               N'XiangNong_Lab_Diff', N'XiangNong_Lab_Time');
-- 同名库查询只显示当前用户可见的对象，不能证明有备份、还原或目录写入权限。
