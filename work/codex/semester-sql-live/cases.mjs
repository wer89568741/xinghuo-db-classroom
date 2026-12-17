// Only compiled-in synthetic exercises are permitted through the live test executor.
// These probes test the lesson objectives independently of the learner handouts.
export const probes = {
  E08: [`SELECT IIF(DB_NAME()=N'{DB}',1,0),COUNT(*) FROM sys.databases WHERE database_id BETWEEN 1 AND 4;`, ['1','4']],
  E09: [`CREATE TABLE Farm(id int PRIMARY KEY);
 CREATE TABLE Goods(id int PRIMARY KEY, farm int REFERENCES Farm(id), sku varchar(4) UNIQUE, qty int CHECK(qty>=0));
 INSERT Farm VALUES(1); INSERT Goods VALUES(1,1,'A',10);
 DECLARE @n int=0;
 BEGIN TRY INSERT Goods VALUES(2,1,'B',-1); END TRY BEGIN CATCH IF ERROR_NUMBER()<>547 THROW; SET @n+=1; END CATCH;
 BEGIN TRY INSERT Goods VALUES(2,2,'B',10); END TRY BEGIN CATCH IF ERROR_NUMBER()<>547 THROW; SET @n+=1; END CATCH;
 BEGIN TRY INSERT Goods VALUES(2,1,'A',0); END TRY BEGIN CATCH IF ERROR_NUMBER()<>2627 THROW; SET @n+=1; END CATCH;
 SELECT COUNT(*),@n FROM Goods;`, ['1','3']],
  E10: [`IF OBJECT_ID('dbo.Item') IS NULL BEGIN
 CREATE TABLE dbo.Item(id int PRIMARY KEY,qty int);
 CREATE TABLE dbo.Orders(id int PRIMARY KEY);
 CREATE TABLE dbo.Line(oid int REFERENCES dbo.Orders,id int REFERENCES dbo.Item);
 INSERT dbo.Item VALUES(1,9); INSERT dbo.Orders VALUES(1); INSERT dbo.Line VALUES(1,1); END;
 GO
 IF COL_LENGTH('dbo.Item','origin') IS NULL ALTER TABLE dbo.Item ADD origin nvarchar(12) NOT NULL DEFAULT N'长沙' WITH VALUES;
 GO
 SELECT SUM(qty),COUNT(origin), (SELECT COUNT(*) FROM sys.tables WHERE is_ms_shipped=0) FROM dbo.Item;`,['9','1','3']],
  E12: [`CREATE TABLE P(id int PRIMARY KEY,price int); INSERT P VALUES(1,19),(2,39);
 BEGIN TRAN; UPDATE P SET price=1; IF @@ROWCOUNT<>2 THROW 51000,'rowcount',1; ROLLBACK;
 UPDATE P SET price=29 WHERE id=1; INSERT P VALUES(3,1); DELETE FROM P WHERE id=3;
 SELECT SUM(price),COUNT(*),@@TRANCOUNT FROM P;`,['68','2','0']],
  E15: [`SELECT TOP (2) id,price INTO #w FROM (VALUES(1,39),(2,68),(3,5))t(id,price) ORDER BY price DESC;
 SELECT COUNT(*),SUM(price) FROM #w;`,['2','107']],
  E16: [`SELECT TOP(1) id,COUNT(*) OVER() FROM (VALUES(1,37),(2,40),(3,NULL),(4,40))p(id,qty)
 WHERE qty>=40 OR qty IS NULL ORDER BY qty DESC,id;`,['2','3']],
  E17: [`CREATE TABLE Farm(id int); INSERT Farm VALUES(1),(2),(3);
 CREATE TABLE Sale(farm int,amount int,paid bit); INSERT Sale VALUES(1,100,1),(2,200,1),(3,99,0);
 WITH s AS (SELECT f.id,COALESCE(SUM(amount),0) AS amt FROM Farm f LEFT JOIN Sale o ON f.id=o.farm AND paid=1 GROUP BY f.id)
 SELECT COUNT(*), AVG(amt), (SELECT AVG(amount) FROM Sale WHERE paid=1),
 (SELECT COUNT(*) FROM Farm f WHERE NOT EXISTS(SELECT 1 FROM Sale o WHERE o.farm=f.id AND o.paid=1)) FROM s;`,['3','100','150','1']],
  E18: [`CREATE TABLE Sale(id int,paid bit); INSERT Sale VALUES(1,1),(2,0);
 GO
 CREATE VIEW dbo.Paid AS SELECT id FROM dbo.Sale WHERE paid=1;
 GO
 CREATE INDEX IX_paid ON dbo.Sale(paid) INCLUDE(id);
 SELECT COUNT(*),(SELECT COUNT(*) FROM sys.indexes WHERE name='IX_paid') FROM dbo.Paid;`,['1','1']],
  E19: [`DECLARE @x table(id int,n int); INSERT @x VALUES(1,200),(1,-60),(2,30);
 DECLARE @n int,@s int=0; DECLARE charges CURSOR LOCAL FAST_FORWARD FOR SELECT SUM(n) FROM @x GROUP BY id;
 OPEN charges; FETCH NEXT FROM charges INTO @n; WHILE @@FETCH_STATUS=0 BEGIN SET @s+=@n; FETCH NEXT FROM charges INTO @n; END
 CLOSE charges; DEALLOCATE charges; SELECT @s,SUM(n),CURSOR_STATUS('local','charges') FROM @x;`,['170','170','-3']],
  E20: [`DECLARE @a int=5,@b int=2;SELECT @a/@b,CAST(@a*1.0/@b AS decimal(4,2)),COALESCE(1/NULLIF(0,0),-1),LEN(CAST('ABCDE' AS varchar(3)));`,['2','2.50','-1','3']],
  E21: [`DECLARE @n int=101;
 GO
 CREATE FUNCTION dbo.Rebate(@n int) RETURNS int AS BEGIN RETURN CASE WHEN @n>=100 THEN 10 ELSE 0 END; END;
 GO
 DECLARE @n int=0;WHILE @n<100 BEGIN SET @n+=1; END; SELECT dbo.Rebate(@n-1),dbo.Rebate(@n);`,['0','10']],
  E22: [`CREATE TABLE Product(id int PRIMARY KEY,stock int CHECK(stock>=0)); INSERT Product VALUES(1,100);
 CREATE TABLE Line(id int,qty int CHECK(qty>0));
 GO
 CREATE TRIGGER dbo.consume ON dbo.Line AFTER INSERT AS BEGIN SET NOCOUNT ON;
 UPDATE p SET stock=stock-i.q FROM dbo.Product p JOIN (SELECT id,SUM(qty) q FROM inserted GROUP BY id)i ON p.id=i.id; END;
 GO
 CREATE PROCEDURE dbo.PlaceLines @a int,@b int AS BEGIN SET NOCOUNT ON; INSERT dbo.Line VALUES(1,@a),(1,@b); END;
 GO
 EXEC dbo.PlaceLines 30,20; SELECT stock,(SELECT SUM(qty) FROM Line) FROM Product;`,['50','50']],
  E23: [`CREATE TABLE Stock(id int PRIMARY KEY,n int); INSERT Stock VALUES(1,100); SELECT n FROM Stock;`,['100']]
}
