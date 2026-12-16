#!/usr/bin/env python3
"""
AG09 数据库设计组离线算术复核与 SQLite 沙盒自检脚本（verify_math.py）

安全声明：
- 仅使用 Python 标准库与 SQLite 内存数据库（:memory:）进行纯离线验证。
- 严禁连接任何真实 SQL Server 实例或触碰任何本地保护数据库。
- 本脚本所有通过项仅代表“沙盒实算/离线算术复核”，严禁冒充“SQL Server正式实测”。
"""

from __future__ import annotations

import json
import re
import sqlite3
import sys
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parents[3]


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def check_e01_e05(ds: dict[str, Any]) -> dict[str, Any]:
    s1 = ds["stage1_e01_e05"]
    e01 = s1["e01_paper_slips"]
    gap = e01["coopSlip"]["recordedBoxes"] - e01["warehouseSlip"]["shippedBoxes"]
    assert gap == e01["expectedAnalysis"]["apparentGapBoxes"] == 2
    assert e01["expectedAnalysis"]["canReshipImmediately"] is False

    e02 = s1["e02_excel_conflicts"]
    base_total = sum(r["boxes"] for r in e02["baseVersion"]["rows"])
    assert base_total == e02["expectedFindings"]["totalBoxesInBase"] == 8
    assert e02["coopEditedVersion"]["rows"][0]["address"] == "麓山路 18 号"
    assert e02["warehouseEditedVersion"]["rows"][0]["address"] == "麓山路 10 号"
    assert e02["warehouseEditedVersion"]["rows"][0]["boxes"] == 4

    e03 = s1["e03_e04_entities_and_mixed_order"]
    prod_price = {p["ProductID"]: Decimal(str(p["CurrentPrice"])) for p in e03["products"]}
    items = e03["mixedOrderExample"]["items"]
    hist_total = sum(Decimal(str(i["Quantity"])) * Decimal(str(i["UnitPrice"])) for i in items)
    wrong_total = sum(Decimal(str(i["Quantity"])) * prod_price[i["ProductID"]] for i in items)
    assert hist_total == Decimal(str(e03["mixedOrderExample"]["expectedHistoricalAmount"])) == Decimal("353")
    assert wrong_total == Decimal(str(e03["mixedOrderExample"]["wrongCurrentPriceAmount"])) == Decimal("373")
    batch_sum = sum(b["ShippedQty"] for b in e03["multiBatchShipmentExtension"]["batches"])
    assert batch_sum == e03["multiBatchShipmentExtension"]["orderedBoxes"] == 5

    e05 = s1["e05_signed_coops_vs_legacy_report"]
    signed_ids = [c["CoopID"] for c in e05["signedCooperatives"]]
    missing = [cid for cid in signed_ids if cid not in e05["legacyReportCoopIds"]]
    assert missing == e05["missingCoopIds"] == ["COOP_C"]

    return {
        "checkId": "stage1_e01_e05",
        "verificationLabel": "离线算术复核",
        "status": "PASS",
        "details": {
            "e01GapBoxes": gap,
            "e02BaseTotalBoxes": base_total,
            "e04HistoricalOrderTotal": float(hist_total),
            "e04WrongCurrentPriceTotal": float(wrong_total),
            "e04ShipmentBatchSum": batch_sum,
            "e05MissingCoops": missing,
        },
    }


def check_e06_e07_sqlite(ds: dict[str, Any]) -> dict[str, Any]:
    s2 = ds["stage2_e06_e07"]
    conn = sqlite3.connect(":memory:")
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.executescript(
            """
            CREATE TABLE Cooperative (CoopID TEXT PRIMARY KEY, CoopName TEXT NOT NULL, County TEXT NOT NULL);
            CREATE TABLE Product (
                ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL,
                CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID),
                OnSale INTEGER NOT NULL CHECK (OnSale IN (0, 1)),
                Price REAL NOT NULL CHECK (Price > 0)
            );
            CREATE TABLE SampleOrders (
                OrderID TEXT PRIMARY KEY, CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID),
                Amount REAL NOT NULL CHECK (Amount > 0), Status TEXT NOT NULL
            );
            """
        )
        conn.executemany(
            "INSERT INTO Cooperative VALUES (:CoopID, :CoopName, :County)",
            s2["cooperatives"],
        )
        conn.executemany(
            "INSERT INTO Product VALUES (:ProductID, :ProductName, :CoopID, :OnSale, :Price)",
            s2["products"],
        )
        conn.executemany(
            "INSERT INTO SampleOrders VALUES (:OrderID, :CoopID, :Amount, :Status)",
            s2["sampleOrders"],
        )

        hongjiang = [
            r[0]
            for r in conn.execute(
                """
                SELECT p.ProductID FROM Cooperative c
                JOIN Product p ON c.CoopID = p.CoopID
                WHERE c.County = '洪江市' AND p.OnSale = 1
                ORDER BY p.ProductID
                """
            ).fetchall()
        ]
        zero_paid = [
            r[0]
            for r in conn.execute(
                """
                SELECT CoopID FROM Cooperative
                EXCEPT
                SELECT CoopID FROM SampleOrders WHERE Status = '已支付'
                ORDER BY CoopID
                """
            ).fetchall()
        ]
        never_ordered = [
            r[0]
            for r in conn.execute(
                """
                SELECT CoopID FROM Cooperative
                EXCEPT
                SELECT CoopID FROM SampleOrders
                ORDER BY CoopID
                """
            ).fetchall()
        ]

        exp = s2["expectedAlgebraResults"]
        assert hongjiang == exp["hongjiangOnSaleProducts"] == ["P1"]
        assert zero_paid == exp["zeroPaidCoopIds"] == ["COOP_C"]
        assert never_ordered == exp["neverOrderedCoopIds"] == []
        assert zero_paid != never_ordered
        return {
            "checkId": "stage2_e06_e07",
            "verificationLabel": "沙盒实算",
            "status": "PASS",
            "details": {
                "hongjiangOnSaleProducts": hongjiang,
                "zeroPaidCoops": zero_paid,
                "neverOrderedCoops": never_ordered,
                "equivalenceDisproved": True,
            },
        }
    finally:
        conn.close()


def _seed_e09_db(kind: str, guarded: bool, init_data: dict[str, Any]) -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.execute("PRAGMA foreign_keys = ON;")
    assert conn.execute("PRAGMA foreign_keys;").fetchone()[0] == 1
    has_check = (kind == "order") or guarded
    has_fk = (kind == "stock") or guarded
    check_clause = "CONSTRAINT Stock_nonnegative CHECK (Stock >= 0)" if has_check else ""
    fk_clause = "REFERENCES Customer(CustomerID)" if has_fk else ""
    conn.executescript(
        f"""
        CREATE TABLE Product (
            ProductID TEXT PRIMARY KEY NOT NULL,
            ProductName TEXT NOT NULL,
            Stock INTEGER NOT NULL {check_clause}
        );
        CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY NOT NULL);
        CREATE TABLE Orders (
            OrderID INTEGER PRIMARY KEY,
            CustomerID TEXT NOT NULL {fk_clause}
        );
        """
    )
    conn.executemany(
        "INSERT INTO Product VALUES (:ProductID, :ProductName, :Stock)",
        init_data["Product"],
    )
    conn.executemany("INSERT INTO Customer VALUES (:CustomerID)", init_data["Customer"])
    conn.executemany(
        "INSERT INTO Orders VALUES (:OrderID, :CustomerID)",
        init_data["Orders"],
    )
    return conn


def check_e09_e10_sqlite(ds: dict[str, Any]) -> dict[str, Any]:
    pilot = ds["stage3_e08_e10"]["e09_e10_three_table_pilot"]
    init_data = pilot["initialTables"]
    trial_summary = []

    for trial in pilot["e09Trials"]:
        for side in ("plain", "guarded"):
            guarded = side == "guarded"
            exp = trial["guardedExpected"] if guarded else trial["plainExpected"]
            conn = _seed_e09_db(trial["kind"], guarded, init_data)
            try:
                status = "ok"
                err_msg = ""
                affected = 0
                try:
                    cur = conn.execute(trial["sql"])
                    affected = cur.rowcount
                    conn.commit()
                except sqlite3.IntegrityError as exc:
                    status = "error"
                    err_msg = str(exc)

                assert status == exp["status"], f"{trial['trialId']}/{side}: {status} != {exp['status']}"
                if status == "ok":
                    assert affected == exp["affected"]
                else:
                    assert exp["errorContains"] in err_msg.upper()

                p1_stock = conn.execute("SELECT Stock FROM Product WHERE ProductID='P1'").fetchone()[0]
                orders_cnt = conn.execute("SELECT COUNT(*) FROM Orders").fetchone()[0]
                o5_row = conn.execute("SELECT CustomerID FROM Orders WHERE OrderID=5").fetchone()
                o5_cust = o5_row[0] if o5_row else None
                orphans = conn.execute(
                    """
                    SELECT COUNT(*) FROM Orders o
                    LEFT JOIN Customer c ON o.CustomerID = c.CustomerID
                    WHERE c.CustomerID IS NULL
                    """
                ).fetchone()[0]

                if trial["kind"] == "stock":
                    assert p1_stock == exp["p1Stock"]
                else:
                    assert orders_cnt == exp["ordersCount"]
                    assert o5_cust == exp["order5Customer"]
                    assert orphans == exp["orphanCount"]

                trial_summary.append(
                    {
                        "trialId": trial["trialId"],
                        "side": side,
                        "status": status,
                        "p1Stock": p1_stock,
                        "ordersCount": orders_cnt,
                        "orphanCount": orphans,
                    }
                )
            finally:
                conn.close()

    # E10: ALTER TABLE + idempotent rerun + OrderItem personal migration
    conn = sqlite3.connect(":memory:")
    try:
        conn.execute("PRAGMA foreign_keys = ON;")

        def run_e10_script() -> tuple[int, int, int, int, str]:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS Product (
                    ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL,
                    Stock INTEGER NOT NULL CHECK (Stock >= 0)
                );
                CREATE TABLE IF NOT EXISTS Customer (CustomerID TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS Orders (
                    OrderID INTEGER PRIMARY KEY,
                    CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID)
                );
                INSERT INTO Product (ProductID, ProductName, Stock)
                VALUES ('P1', '黔阳冰糖橙', 5) ON CONFLICT(ProductID) DO NOTHING;
                INSERT INTO Customer VALUES ('C1'), ('C2') ON CONFLICT(CustomerID) DO NOTHING;
                INSERT INTO Orders VALUES (1,'C1'),(2,'C2'),(3,'C1'),(4,'C2') ON CONFLICT(OrderID) DO NOTHING;
                """
            )
            cols = [r[1] for r in conn.execute("PRAGMA table_info('Product')").fetchall()]
            if "Origin" not in cols:
                conn.execute("ALTER TABLE Product ADD Origin TEXT;")
            conn.execute("UPDATE Product SET Origin = '黔阳' WHERE ProductID = 'P1' AND Origin IS NULL;")
            p_cnt = conn.execute("SELECT COUNT(*) FROM Product").fetchone()[0]
            c_cnt = conn.execute("SELECT COUNT(*) FROM Customer").fetchone()[0]
            o_cnt = conn.execute("SELECT COUNT(*) FROM Orders").fetchone()[0]
            stock, origin = conn.execute("SELECT Stock, Origin FROM Product WHERE ProductID='P1'").fetchone()
            return p_cnt, c_cnt, o_cnt, stock, origin

        first = run_e10_script()
        second = run_e10_script()
        assert first == second == (1, 2, 4, 5, "黔阳")

        conn.execute(
            """
            CREATE TABLE OrderItem (
                OrderID INTEGER NOT NULL REFERENCES Orders(OrderID),
                ProductID TEXT NOT NULL REFERENCES Product(ProductID),
                Quantity INTEGER NOT NULL CHECK (Quantity > 0),
                PRIMARY KEY (OrderID, ProductID)
            );
            """
        )
        migration_results = []
        for t in pilot["e10AlterAndReplay"]["personalOrderItemMigrationTests"]:
            try:
                conn.execute(
                    "INSERT INTO OrderItem VALUES (?, ?, ?)",
                    (t["OrderID"], t["ProductID"], t["Quantity"]),
                )
                actual_status = "ok"
            except sqlite3.IntegrityError:
                actual_status = "error"
            assert actual_status == t["expectedStatus"]
            migration_results.append({"case": t["case"], "status": actual_status})
    finally:
        conn.close()

    return {
        "checkId": "stage3_e09_e10",
        "verificationLabel": "沙盒实算",
        "status": "PASS",
        "details": {
            "e09RunsVerified": len(trial_summary),
            "e10FirstAndSecondRunIdentical": [1, 2, 4, 5, "黔阳"],
            "e10PersonalOrderItemTests": migration_results,
        },
    }


def check_e11_e14_sqlite(ds: dict[str, Any]) -> dict[str, Any]:
    s4 = ds["stage4_e11_e14"]
    # E11 raw wide table
    raw_rows = s4["e11_raw_wide_table"]["rows"]
    coop_a_rows = [r for r in raw_rows if r["CoopID"] == "COOP_A"]
    coop_a_phones = {r["CoopPhone"] for r in coop_a_rows}
    coop_c_rows = [r for r in raw_rows if r["CoopID"] == "COOP_C"]
    m = s4["e11_raw_wide_table"]["expectedAnomalyMetrics"]
    assert len(raw_rows) == m["totalRows"] == 10
    assert len(coop_a_rows) == m["coopARowCount"] == 8
    assert len(coop_a_phones) == m["coopADistinctPhones"] == 3
    assert len(coop_c_rows) == m["coopCRowCount"] == 1

    # E12 isolated price sandbox
    e12 = s4["e12_isolated_price_sandbox"]
    conn = sqlite3.connect(":memory:")
    try:
        conn.execute(
            "CREATE TABLE Product (ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL, Price INTEGER NOT NULL CHECK (Price >= 0));"
        )
        conn.executemany(
            "INSERT INTO Product VALUES (:ProductID, :ProductName, :Price)",
            e12["initialProducts"],
        )
        cur = conn.execute(e12["mistakeRun"]["sql"])
        assert cur.rowcount == e12["mistakeRun"]["affected"] == 3
        after_mistake = [r[0] for r in conn.execute("SELECT Price FROM Product ORDER BY ProductID").fetchall()]
        assert after_mistake == e12["mistakeRun"]["afterPrices"] == [1, 1, 1]

        # Reset and preview + fixed update
        conn.execute("DELETE FROM Product;")
        conn.executemany(
            "INSERT INTO Product VALUES (:ProductID, :ProductName, :Price)",
            e12["initialProducts"],
        )
        preview = [list(r) for r in conn.execute(e12["previewRun"]["sql"]).fetchall()]
        assert preview == e12["previewRun"]["rows"] == [["P1", 2]]
        cur2 = conn.execute(e12["fixedRun"]["sql"])
        assert cur2.rowcount == e12["fixedRun"]["affected"] == 1
        after_fixed = [r[0] for r in conn.execute("SELECT Price FROM Product ORDER BY ProductID").fetchall()]
        assert after_fixed == e12["fixedRun"]["afterPrices"] == [1, 3, 4]
    finally:
        conn.close()

    # E14 seven-table schema and lossless join
    e14 = s4["e13_e14_seven_table_normalization"]
    conn = sqlite3.connect(":memory:")
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.executescript(
            """
            CREATE TABLE Cooperative (CoopID TEXT PRIMARY KEY, CoopName TEXT NOT NULL, County TEXT NOT NULL, ContactPhone TEXT NOT NULL);
            CREATE TABLE Category (CategoryID TEXT PRIMARY KEY, CategoryName TEXT NOT NULL UNIQUE);
            CREATE TABLE Product (
                ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL,
                CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID),
                CategoryID TEXT NOT NULL REFERENCES Category(CategoryID),
                Origin TEXT, Price REAL NOT NULL CHECK (Price > 0), Stock INTEGER NOT NULL CHECK (Stock >= 0)
            );
            CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY, Name TEXT NOT NULL, Phone TEXT NOT NULL, Address TEXT NOT NULL, City TEXT NOT NULL);
            CREATE TABLE Orders (OrderID TEXT PRIMARY KEY, CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID), OrderTime TEXT NOT NULL, Status TEXT NOT NULL);
            CREATE TABLE OrderItem (
                OrderID TEXT NOT NULL REFERENCES Orders(OrderID),
                ProductID TEXT NOT NULL REFERENCES Product(ProductID),
                Quantity INTEGER NOT NULL CHECK (Quantity > 0),
                UnitPrice REAL NOT NULL CHECK (UnitPrice > 0),
                PRIMARY KEY (OrderID, ProductID)
            );
            CREATE TABLE SettlementLog (
                LogID INTEGER PRIMARY KEY,
                OrderID TEXT NOT NULL REFERENCES Orders(OrderID),
                CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID),
                LogType TEXT NOT NULL,
                Amount REAL NOT NULL,
                LoggedAt TEXT NOT NULL,
                UNIQUE (OrderID, CoopID, LogType)
            );
            """
        )
        conn.executemany("INSERT INTO Cooperative VALUES (:CoopID,:CoopName,:County,:ContactPhone)", e14["Cooperative"])
        conn.executemany("INSERT INTO Category VALUES (:CategoryID,:CategoryName)", e14["Category"])
        conn.executemany("INSERT INTO Product VALUES (:ProductID,:ProductName,:CoopID,:CategoryID,:Origin,:Price,:Stock)", e14["Product"])
        conn.executemany("INSERT INTO Customer VALUES (:CustomerID,:Name,:Phone,:Address,:City)", e14["Customer"])
        conn.executemany("INSERT INTO Orders VALUES (:OrderID,:CustomerID,:OrderTime,:Status)", e14["Orders"])
        conn.executemany("INSERT INTO OrderItem VALUES (:OrderID,:ProductID,:Quantity,:UnitPrice)", e14["OrderItem"])
        conn.executemany("INSERT INTO SettlementLog VALUES (:LogID,:OrderID,:CoopID,:LogType,:Amount,:LoggedAt)", e14["SettlementLog"])

        rejoined = conn.execute(
            """
            SELECT COUNT(*), SUM(i.Quantity * i.UnitPrice), SUM(i.Quantity * p.Price)
            FROM Orders o
            JOIN OrderItem i ON o.OrderID = i.OrderID
            JOIN Product p ON p.ProductID = i.ProductID
            WHERE o.OrderID = 'O1401'
            """
        ).fetchone()
        settle_sum = conn.execute("SELECT SUM(Amount) FROM SettlementLog WHERE OrderID='O1401'").fetchone()[0]
        lj = e14["losslessJoinCheck"]
        assert rejoined[0] == lj["expectedItemRows"] == 2
        assert Decimal(str(rejoined[1])) == Decimal(str(lj["expectedHistoricalOrderTotal"])) == Decimal("149")
        assert Decimal(str(rejoined[2])) == Decimal(str(lj["wrongCurrentPriceTotal"])) == Decimal("157")
        assert Decimal(str(settle_sum)) == Decimal(str(lj["settlementLogSumForO1401"])) == Decimal("149")
    finally:
        conn.close()

    return {
        "checkId": "stage4_e11_e14",
        "verificationLabel": "沙盒实算",
        "status": "PASS",
        "details": {
            "e11CoopARows": len(coop_a_rows),
            "e11CoopADistinctPhones": len(coop_a_phones),
            "e12MistakePrices": after_mistake,
            "e12FixedPrices": after_fixed,
            "e14SevenTableLosslessO1401Total": 149.0,
            "e14SettlementMatch": True,
        },
    }


def check_e15_e23(ds: dict[str, Any]) -> dict[str, Any]:
    s5 = ds["stage5_e15_e23"]

    # E17 primary + alternate + NULL NOT IN check
    e17 = s5["e15_e17_monthly_report"]

    def run_monthly(orders_list: list[dict[str, Any]]) -> tuple[list[tuple[str, int]], list[tuple[str, int]]]:
        conn = sqlite3.connect(":memory:")
        try:
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.executescript(
                """
                CREATE TABLE Coop (ID TEXT PRIMARY KEY);
                CREATE TABLE MonthOrders (
                    OrderID INTEGER PRIMARY KEY,
                    CoopID TEXT NOT NULL REFERENCES Coop(ID),
                    OrderDate TEXT NOT NULL,
                    Amount INTEGER NOT NULL,
                    Status TEXT NOT NULL
                );
                """
            )
            conn.executemany("INSERT INTO Coop VALUES (?)", [(c,) for c in e17["primaryDataset"]["coops"]])
            conn.executemany(
                "INSERT INTO MonthOrders VALUES (:OrderID,:CoopID,:OrderDate,:Amount,:Status)",
                orders_list,
            )
            buggy = conn.execute(
                """
                SELECT c.ID, SUM(o.Amount) AS Total
                FROM Coop c LEFT JOIN MonthOrders o ON c.ID = o.CoopID
                WHERE o.Status = '已支付'
                GROUP BY c.ID ORDER BY c.ID
                """
            ).fetchall()
            fixed = conn.execute(
                """
                SELECT c.ID, COALESCE(SUM(o.Amount), 0) AS Total
                FROM Coop c LEFT JOIN MonthOrders o
                  ON c.ID = o.CoopID AND o.Status = '已支付'
                GROUP BY c.ID ORDER BY c.ID
                """
            ).fetchall()
            return buggy, fixed
        finally:
            conn.close()

    buggy_p, fixed_p = run_monthly(e17["primaryDataset"]["orders"])
    assert buggy_p == [("A", 100), ("B", 200)]
    assert fixed_p == [("A", 100), ("B", 200), ("C", 0)]
    total_p = sum(v for _, v in fixed_p)
    paid_cnt = sum(1 for _, v in fixed_p if v > 0)
    all_cnt = len(fixed_p)
    zero_list = [k for k, v in fixed_p if v == 0]
    assert total_p == 300
    assert total_p / paid_cnt == 150.0
    assert total_p / all_cnt == 100.0
    assert zero_list == ["C"]

    _, fixed_alt = run_monthly(e17["alternateCrossCheckDataset"]["orders"])
    assert fixed_alt == [("A", 122), ("B", 0), ("C", 207)]
    assert sum(v for _, v in fixed_alt) == 329
    assert sum(v for _, v in fixed_alt) / 2 == 164.5

    # NULL three-valued logic check (AP-03)
    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(
            """
            CREATE TABLE T1 (ID TEXT); INSERT INTO T1 VALUES ('A'),('B'),('C');
            CREATE TABLE T2 (ID TEXT); INSERT INTO T2 VALUES ('A'),(NULL);
            """
        )
        not_in_res = conn.execute("SELECT ID FROM T1 WHERE ID NOT IN (SELECT ID FROM T2)").fetchall()
        not_exists_res = conn.execute(
            "SELECT t1.ID FROM T1 t1 WHERE NOT EXISTS (SELECT 1 FROM T2 t2 WHERE t2.ID = t1.ID) ORDER BY t1.ID"
        ).fetchall()
        assert not_in_res == []
        assert [r[0] for r in not_exists_res] == ["B", "C"]
    finally:
        conn.close()

    # E19 cross-coop refund
    e19 = s5["e19_cross_coop_refund"]["order"]
    gross_by_coop: dict[str, Decimal] = {}
    for item in e19["items"]:
        line_amt = Decimal(str(item["Quantity"])) * Decimal(str(item["UnitPrice"]))
        assert line_amt == Decimal(str(item["LineAmount"]))
        gross_by_coop[item["CoopID"]] = gross_by_coop.get(item["CoopID"], Decimal("0")) + line_amt
    assert sum(gross_by_coop.values()) == Decimal("157")
    rf = e19["refundEvent"]
    net_by_coop = dict(gross_by_coop)
    net_by_coop[rf["CoopID"]] -= Decimal(str(rf["RefundAmount"]))
    assert net_by_coop == {"COOP_A": Decimal("118"), "COOP_B": Decimal("0")}
    assert sum(net_by_coop.values()) == Decimal("118")

    # E20 integer division & 10.00 / 3 penny remainder
    e20 = s5["e20_tsql_precision_and_rounding"]
    assert 60 // 100 == e20["integerDivisionTrap"]["intDivResult"] == 0
    assert 1 // 3 == e20["integerDivisionTrap"]["secondCase"]["intDivResult"] == 0
    coupon_total = Decimal(e20["couponSplitTrap"]["couponTotal"])
    shares = e20["couponSplitTrap"]["shares"]
    each_share = (coupon_total / Decimal(shares)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    sum_rounded = each_share * shares
    remainder = coupon_total - sum_rounded
    assert each_share == Decimal("3.33")
    assert sum_rounded == Decimal("9.99")
    assert remainder == Decimal("0.01")

    # E21 refund branch boundaries
    e21 = s5["e21_batch_go_and_refund_branches"]
    paid_amt = Decimal(e21["orderPaidAmount"])

    def classify_refund(refund_amt: Decimal) -> str:
        if refund_amt <= 0:
            return "无效退款"
        if refund_amt < paid_amt:
            return "部分退款"
        if refund_amt == paid_amt:
            return "整单退款"
        return "超额拒绝"

    for case in e21["refundBoundaryCases"]:
        assert classify_refund(Decimal(case["refundAmount"])) == case["expectedBranch"]

    # E22 multi-row order deduction
    e22 = s5["e22_proc_trigger_multi_row"]
    init_s = e22["initialStock"]
    buy = {i["ProductID"]: i["Quantity"] for i in e22["multiRowOrder"]["items"]}
    order_total_e22 = sum(
        Decimal(str(i["Quantity"])) * Decimal(str(i["UnitPrice"]))
        for i in e22["multiRowOrder"]["items"]
    )
    assert init_s["P1"] - buy["P1"] == e22["expectedResults"]["correctSingleDeduction"]["P1"] == 38
    assert init_s["P2"] - buy["P2"] == e22["expectedResults"]["correctSingleDeduction"]["P2"] == 57
    assert order_total_e22 == Decimal("235")
    assert init_s["P1"] - 2 * buy["P1"] == e22["expectedResults"]["doubleDeductionBug"]["P1"] == 36
    assert init_s["P2"] - 2 * buy["P2"] == e22["expectedResults"]["doubleDeductionBug"]["P2"] == 54

    # E23 C-coop new-period first valid order + atomic last-box deduction in SQLite
    e23 = s5["e23_last_box_concurrency"]
    c_order = e23["coopCFirstValidOrderInLivePeriod"]
    assert not c_order["OrderDate"].startswith("2026-10")
    assert Decimal(str(c_order["Quantity"])) * Decimal(str(c_order["UnitPrice"])) == Decimal("88")

    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(
            """
            CREATE TABLE Product (ProductID TEXT PRIMARY KEY, Stock INTEGER NOT NULL CHECK (Stock >= 0));
            CREATE TABLE Orders (OrderID INTEGER PRIMARY KEY, CustomerID TEXT NOT NULL, ProductID TEXT NOT NULL);
            INSERT INTO Product VALUES ('P1', 1);
            """
        )
        outcomes = []
        for idx, req in enumerate(e23["lastBoxRace"]["requests"], start=1):
            cur = conn.execute(
                "UPDATE Product SET Stock = Stock - 1 WHERE ProductID = 'P1' AND Stock >= 1;"
            )
            if cur.rowcount == 1:
                conn.execute("INSERT INTO Orders VALUES (?, ?, 'P1')", (idx, req["CustomerID"]))
                outcomes.append((req["session"], "SUCCESS"))
            else:
                outcomes.append((req["session"], "SOLD_OUT"))
        final_stock = conn.execute("SELECT Stock FROM Product WHERE ProductID='P1'").fetchone()[0]
        success_orders = conn.execute("SELECT COUNT(*) FROM Orders").fetchone()[0]
        assert final_stock == 0
        assert success_orders == 1
        assert outcomes == [("SessionA", "SUCCESS"), ("SessionB", "SOLD_OUT")]
    finally:
        conn.close()

    return {
        "checkId": "stage5_e15_e23",
        "verificationLabel": "沙盒实算/离线算术复核",
        "status": "PASS",
        "details": {
            "e17Primary": {"A": 100, "B": 200, "C": 0, "total": 300, "soldAvg": 150, "allAvg": 100},
            "e17AlternateTotal": 329,
            "ap03NullNotInTrapConfirmed": True,
            "e19NetSettlement": {"COOP_A": 118, "COOP_B": 0, "netTotal": 118},
            "e20CouponSplit": {"each": "3.33", "sum": "9.99", "remainder": "0.01"},
            "e21BoundaryCasesPassed": 4,
            "e22SingleDeductStocks": {"P1": 38, "P2": 57, "orderTotal": 235},
            "e23LastBoxAtomicResult": {"successOrders": success_orders, "finalStock": final_stock},
        },
    }


def check_e24_four_table_sandbox(ds: dict[str, Any]) -> dict[str, Any]:
    e24 = ds["stage6_e24_xiangnong_lab"]
    conn = sqlite3.connect(":memory:")
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.executescript(
            """
            CREATE TABLE Product (
                ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL,
                Price REAL NOT NULL, Stock INTEGER NOT NULL CHECK (Stock >= 0)
            );
            CREATE TABLE Customer (
                CustomerID TEXT PRIMARY KEY, Name TEXT NOT NULL, Phone TEXT, City TEXT
            );
            CREATE TABLE Orders (
                OrderID TEXT PRIMARY KEY,
                CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID),
                OrderTime TEXT NOT NULL, Status TEXT NOT NULL
            );
            CREATE TABLE OrderItem (
                OrderID TEXT NOT NULL REFERENCES Orders(OrderID),
                ProductID TEXT NOT NULL REFERENCES Product(ProductID),
                Quantity INTEGER NOT NULL CHECK (Quantity > 0),
                UnitPrice REAL NOT NULL,
                PRIMARY KEY (OrderID, ProductID)
            );
            """
        )
        conn.executemany("INSERT INTO Product VALUES (:ProductID,:ProductName,:Price,:Stock)", e24["initialProducts"])
        conn.executemany("INSERT INTO Customer VALUES (:CustomerID,:Name,:Phone,:City)", e24["customers"])
        conn.executemany("INSERT INTO Orders VALUES (:OrderID,:CustomerID,:OrderTime,:Status)", e24["initialOrders"])
        conn.executemany("INSERT INTO OrderItem VALUES (:OrderID,:ProductID,:Quantity,:UnitPrice)", e24["initialOrderItems"])

        def snapshot() -> tuple[int, int, int, dict[str, float], dict[str, int]]:
            o_cnt = conn.execute("SELECT COUNT(*) FROM Orders").fetchone()[0]
            i_cnt = conn.execute("SELECT COUNT(*) FROM OrderItem").fetchone()[0]
            s_sum = conn.execute("SELECT SUM(Stock) FROM Product").fetchone()[0]
            prices = {r[0]: float(r[1]) for r in conn.execute("SELECT ProductID, Price FROM Product").fetchall()}
            stocks = {r[0]: int(r[1]) for r in conn.execute("SELECT ProductID, Stock FROM Product").fetchall()}
            return o_cnt, i_cnt, s_sum, prices, stocks

        cmp = e24["fourDatabaseComparison"]
        full_snap = snapshot()
        assert full_snap[:3] == (cmp["XiangNong_Lab_Full"]["ordersCount"], cmp["XiangNong_Lab_Full"]["itemsCount"], cmp["XiangNong_Lab_Full"]["totalStock"]) == (3, 4, 155)

        # Step 02: Lisi O24051
        lisi = e24["step02_lisiOrder"]
        conn.execute("INSERT INTO Orders VALUES (?, ?, '2026-12-15T10:00:00', ?)", (lisi["OrderID"], lisi["CustomerID"], lisi["Status"]))
        for it in lisi["items"]:
            conn.execute("INSERT INTO OrderItem VALUES (?, ?, ?, ?)", (lisi["OrderID"], it["ProductID"], it["Quantity"], it["UnitPrice"]))
            conn.execute("UPDATE Product SET Stock = Stock - ? WHERE ProductID = ?", (it["Quantity"], it["ProductID"]))
        lisi_amt = conn.execute("SELECT SUM(Quantity * UnitPrice) FROM OrderItem WHERE OrderID = ?", (lisi["OrderID"],)).fetchone()[0]
        assert float(lisi_amt) == lisi["expectedOrderAmount"] == 206.0
        diff_snap = snapshot()
        assert diff_snap[:3] == (4, 6, 152)
        assert diff_snap[4] == cmp["XiangNong_Lab_Diff"]["stocks"]

        # Step 05: Wangwu O24052
        ww = e24["step05_wangwuOrder"]
        conn.execute("INSERT INTO Orders VALUES (?, ?, '2026-12-15T10:10:00', ?)", (ww["OrderID"], ww["CustomerID"], ww["Status"]))
        for it in ww["items"]:
            conn.execute("INSERT INTO OrderItem VALUES (?, ?, ?, ?)", (ww["OrderID"], it["ProductID"], it["Quantity"], it["UnitPrice"]))
            conn.execute("UPDATE Product SET Stock = Stock - ? WHERE ProductID = ?", (it["Quantity"], it["ProductID"]))
        ww_amt = conn.execute("SELECT SUM(Quantity * UnitPrice) FROM OrderItem WHERE OrderID = ?", (ww["OrderID"],)).fetchone()[0]
        assert float(ww_amt) == ww["expectedOrderAmount"] == 185.0
        time_snap = snapshot()
        assert time_snap[:3] == (5, 8, 148)
        assert time_snap[4] == cmp["XiangNong_Lab_Time"]["stocks"]
        assert time_snap[3] == cmp["XiangNong_Lab_Time"]["prices"]

        # Step 06: Price accident
        cur = conn.execute("UPDATE Product SET Price = 1.00")
        assert cur.rowcount == e24["step06_priceAccident"]["affectedRows"] == 4
        acc_snap = snapshot()
        assert acc_snap[:3] == (5, 8, 148)
        assert acc_snap[3] == cmp["XiangNong_Lab_AfterAccident"]["prices"]

        # Step 08: Masked phone format check
        c2_phone = conn.execute("SELECT Phone FROM Customer WHERE CustomerID='C2'").fetchone()[0]
        masked = c2_phone[:3] + "****" + c2_phone[-4:]
        assert masked == e24["step08_permissionMatrix"][0]["maskedPhone"] == "000****0002"
    finally:
        conn.close()

    return {
        "checkId": "stage6_e24_xiangnong_lab_sandbox",
        "verificationLabel": "沙盒实算/离线算术复核",
        "note": "仅核对四表算术与表结构闭合；真实备份链/STOPAT/229权限须参照 SQL Server 实测报告或机房验证，绝不以本沙盒冒充 SQL Server 实测。",
        "status": "PASS",
        "details": {
            "full": [3, 4, 155],
            "diff": [4, 6, 152],
            "time": [5, 8, 148],
            "lisiAmount": 206.0,
            "wangwuAmount": 185.0,
            "accidentAffected": 4,
            "maskedPhone": masked,
        },
    }


def check_schema_and_hygiene(schema: dict[str, Any], ds: dict[str, Any], anti_patterns: dict[str, Any]) -> dict[str, Any]:
    # 1. Verify 6 stages and 24 lessons E01..E24
    assert len(schema["stages"]) == 6
    lesson_ids = [item["lessonId"] for item in schema["lessonMatrix"]]
    assert lesson_ids == [f"E{i:02d}" for i in range(1, 25)]

    # 2. Cross-check all 175 K-codes against official course mapping
    mapping_path = REPO_ROOT / "docs" / "星火数科_启动评审" / "课程与工单映射.json"
    mapping = load_json(mapping_path)
    official_k = {
        pt["id"]
        for mod in mapping["modules"]
        for sec in mod["sections"]
        for pt in sec["points"]
    }
    schema_k = {k for item in schema["lessonMatrix"] for k in item["knowledgePoints"]}
    missing_k = sorted(official_k - schema_k)
    extra_k = sorted(schema_k - official_k)
    assert not missing_k and not extra_k, f"K-code mismatch: missing={missing_k}, extra={extra_k}"

    # 2b. Verify all ProductID / CustomerID values in synthetic-datasets.json follow COMMON_IDS regex
    pid_re = re.compile(r"^P[1-9]\d*$")
    cid_re = re.compile(r"^C([1-9]\d*|999)$")
    checked_pids: set[str] = set()
    checked_cids: set[str] = set()

    def walk_ids(obj: Any) -> None:
        if isinstance(obj, dict):
            for k, v in obj.items():
                if k == "ProductID" and isinstance(v, str):
                    assert pid_re.match(v), f"Invalid ProductID '{v}'"
                    checked_pids.add(v)
                elif k == "CustomerID" and isinstance(v, str):
                    assert cid_re.match(v), f"Invalid CustomerID '{v}'"
                    checked_cids.add(v)
                else:
                    walk_ids(v)
        elif isinstance(obj, list):
            for it in obj:
                walk_ids(it)

    walk_ids(ds)

    # 3. Verify anti-pattern references in lessonMatrix exist
    ap_ids = {ap["id"] for ap in anti_patterns["antiPatterns"]}
    assert len(ap_ids) >= 13
    for item in schema["lessonMatrix"]:
        for ref in item["antiPatternIds"]:
            assert ref in ap_ids, f"Unknown antiPatternId {ref} in {item['lessonId']}"

    # 4. Hygiene scan across database/ files (excluding self script regex literals)
    forbidden_placeholders = ["TODO", "TBD", "待补充", "后续补充", "此处填写", "占位内容"]
    abs_path_re = re.compile(r"[A-Za-z]:\\")
    real_phone_re = re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")
    id_card_re = re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)")
    scanned_files = []
    for fpath in sorted(BASE_DIR.iterdir()):
        if fpath.name in {"verify_math.py", "math-check-report.json"} or not fpath.is_file():
            continue
        text = fpath.read_text(encoding="utf-8")
        scanned_files.append(fpath.name)
        for token in forbidden_placeholders:
            assert token not in text, f"Forbidden placeholder '{token}' found in {fpath.name}"
        assert not abs_path_re.search(text), f"Absolute Windows path found in {fpath.name}"
        assert not real_phone_re.search(text), f"Possible real mobile phone found in {fpath.name}"
        assert not id_card_re.search(text), f"Possible ID card number found in {fpath.name}"

    return {
        "checkId": "schema_kcode_and_hygiene",
        "verificationLabel": "静态语法核对/离线算术复核",
        "status": "PASS",
        "details": {
            "stageCount": len(schema["stages"]),
            "lessonCount": len(lesson_ids),
            "officialKCodeCount": len(official_k),
            "coveredKCodeCount": len(schema_k),
            "antiPatternCount": len(ap_ids),
            "hygieneScannedFiles": scanned_files,
            "placeholdersFound": 0,
            "absolutePathsFound": 0,
            "privacyViolationsFound": 0,
        },
    }


def main() -> int:
    schema = load_json(BASE_DIR / "schema-evolution.json")
    ds = load_json(BASE_DIR / "synthetic-datasets.json")
    anti_patterns = load_json(BASE_DIR / "sql-anti-patterns.json")

    results = [
        check_e01_e05(ds),
        check_e06_e07_sqlite(ds),
        check_e09_e10_sqlite(ds),
        check_e11_e14_sqlite(ds),
        check_e15_e23(ds),
        check_e24_four_table_sandbox(ds),
        check_schema_and_hygiene(schema, ds, anti_patterns),
    ]

    report = {
        "reportVersion": "1.0.0",
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "verificationScope": "沙盒实算/离线算术复核",
        "sqlServerTouched": False,
        "protectedDatabasesTouched": [],
        "pythonVersion": sys.version.split()[0],
        "sqliteVersion": sqlite3.sqlite_version,
        "summary": {
            "totalChecks": len(results),
            "passed": sum(1 for r in results if r["status"] == "PASS"),
            "failed": sum(1 for r in results if r["status"] != "PASS"),
        },
        "checks": results,
    }

    report_path = BASE_DIR / "math-check-report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[PASS] {report['summary']['passed']}/{report['summary']['totalChecks']} offline checks passed -> {report_path.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
