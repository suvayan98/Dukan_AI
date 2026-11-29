import csv
import io
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.database import get_db
from app.models import Customer, Payment, Product, Transaction, TransactionItem, User

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/analytics")
def reports_analytics(
    period: str = Query(default="daily", pattern="^(daily|weekly|monthly)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop_id = current_user.shop_id
    now = datetime.now(timezone.utc)
    today = now.date()

    txs = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(Transaction.shop_id == shop_id, Transaction.status != "reversed")
        .all()
    )
    payments = db.query(Payment).filter(Payment.shop_id == shop_id).all()
    customers = db.query(Customer).filter(Customer.shop_id == shop_id).all()

    total_sales = sum((tx.total_amount for tx in txs), Decimal("0.00"))
    total_credit = sum((c.outstanding_balance for c in customers), Decimal("0.00"))
    total_collected = sum((p.amount for p in payments), Decimal("0.00"))

    # Top customers by total purchases
    top_customers = [
        {
            "id": c.id,
            "name": c.name,
            "total_purchases": float(c.total_purchases),
            "total_paid": float(c.total_paid),
            "outstanding_balance": float(c.outstanding_balance),
        }
        for c in sorted(customers, key=lambda x: x.total_purchases, reverse=True)[:5]
    ]

    # Top products by revenue
    prod_agg: dict[str, dict] = {}
    for tx in txs:
        for item in tx.items:
            key = item.product_name
            if key not in prod_agg:
                prod_agg[key] = {
                    "product_name": key,
                    "total_quantity": Decimal("0.00"),
                    "total_revenue": Decimal("0.00"),
                    "unit": item.unit,
                }
            prod_agg[key]["total_quantity"] += item.quantity
            prod_agg[key]["total_revenue"] += item.subtotal

    top_products = [
        {
            "product_name": v["product_name"],
            "total_quantity": float(v["total_quantity"]),
            "total_revenue": float(v["total_revenue"]),
            "unit": v["unit"],
        }
        for v in sorted(prod_agg.values(), key=lambda x: x["total_revenue"], reverse=True)[:5]
    ]

    # Trends
    sales_trends = []
    payment_trends = []

    if period == "daily":
        for i in range(13, -1, -1):
            d = today - timedelta(days=i)
            s = sum((tx.total_amount for tx in txs if tx.created_at.date() == d), Decimal("0.00"))
            cr = sum((tx.amount_due for tx in txs if tx.created_at.date() == d), Decimal("0.00"))
            col = sum((p.amount for p in payments if p.created_at.date() == d), Decimal("0.00"))
            label = d.strftime("%d %b")
            sales_trends.append({"label": label, "sales": float(s), "credit": float(cr)})
            payment_trends.append({"label": label, "collected": float(col), "credit": float(cr)})
    elif period == "weekly":
        for w in range(7, -1, -1):
            end_d = today - timedelta(days=w * 7)
            start_d = end_d - timedelta(days=6)
            s = sum(
                (tx.total_amount for tx in txs if start_d <= tx.created_at.date() <= end_d),
                Decimal("0.00"),
            )
            cr = sum(
                (tx.amount_due for tx in txs if start_d <= tx.created_at.date() <= end_d),
                Decimal("0.00"),
            )
            col = sum(
                (p.amount for p in payments if start_d <= p.created_at.date() <= end_d),
                Decimal("0.00"),
            )
            label = f"{start_d.strftime('%d %b')}"
            sales_trends.append({"label": label, "sales": float(s), "credit": float(cr)})
            payment_trends.append({"label": label, "collected": float(col), "credit": float(cr)})
    else:  # monthly
        month_sales = defaultdict(lambda: Decimal("0.00"))
        month_credit = defaultdict(lambda: Decimal("0.00"))
        month_col = defaultdict(lambda: Decimal("0.00"))
        for tx in txs:
            k = tx.created_at.strftime("%Y-%m")
            month_sales[k] += tx.total_amount
            month_credit[k] += tx.amount_due
        for p in payments:
            k = p.created_at.strftime("%Y-%m")
            month_col[k] += p.amount

        # Build last 6 months keys
        keys = []
        y, m = today.year, today.month
        for _ in range(6):
            keys.append(f"{y:04d}-{m:02d}")
            m -= 1
            if m == 0:
                m = 12
                y -= 1
        for k in reversed(keys):
            sales_trends.append(
                {"label": k, "sales": float(month_sales[k]), "credit": float(month_credit[k])}
            )
            payment_trends.append({"label": k, "collected": float(month_col[k]), "credit": float(month_credit[k])})

    return {
        "period": period,
        "total_sales": float(total_sales),
        "total_credit": float(total_credit),
        "total_collected": float(total_collected),
        "transaction_count": len(txs),
        "top_customers": top_customers,
        "top_products": top_products,
        "sales_trends": sales_trends,
        "payment_trends": payment_trends,
    }


@router.get("/export")
def export_csv(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    txs = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(Transaction.shop_id == current_user.shop_id)
        .order_by(Transaction.created_at.desc())
        .all()
    )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Transaction ID",
            "Date",
            "Customer Name",
            "Items",
            "Total Amount",
            "Amount Paid",
            "Amount Due",
            "Payment Status",
            "Status",
            "Notes",
        ]
    )
    for tx in txs:
        items_str = "; ".join(
            f"{i.product_name} ({i.quantity} {i.unit} @ {i.unit_price})" for i in tx.items
        )
        writer.writerow(
            [
                tx.id,
                tx.created_at.isoformat(),
                tx.customer_name,
                items_str,
                str(tx.total_amount),
                str(tx.amount_paid),
                str(tx.amount_due),
                tx.payment_status,
                tx.status,
                tx.notes or "",
            ]
        )

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="dukaanvoice_transactions.csv"'},
    )


@router.get("/insights")
def reports_insights(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop_id = current_user.shop_id
    now = datetime.now(timezone.utc)
    today = now.date()
    month_start = today.replace(day=1)
    thirty_days_ago = now - timedelta(days=30)

    txs = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(Transaction.shop_id == shop_id, Transaction.status != "reversed")
        .all()
    )
    products = db.query(Product).filter(Product.shop_id == shop_id, Product.is_active.is_(True)).all()
    prod_by_id = {p.id: p for p in products}
    customers = db.query(Customer).filter(Customer.shop_id == shop_id).all()

    today_txs = [tx for tx in txs if tx.created_at.date() == today]
    month_txs = [tx for tx in txs if tx.created_at.date() >= month_start]

    today_sales = sum((tx.total_amount for tx in today_txs), Decimal("0.00"))
    month_sales = sum((tx.total_amount for tx in month_txs), Decimal("0.00"))

    # Product sales velocity & estimated profit
    prod_stats: dict[str, dict] = {}
    qty_30d_by_pid: dict[int, Decimal] = defaultdict(lambda: Decimal("0.00"))
    total_revenue_costed = Decimal("0.00")
    total_cost = Decimal("0.00")

    for tx in txs:
        for item in tx.items:
            key = item.product_name
            if key not in prod_stats:
                prod_stats[key] = {
                    "product_id": item.product_id,
                    "product_name": key,
                    "unit": item.unit,
                    "total_quantity": Decimal("0.00"),
                    "total_revenue": Decimal("0.00"),
                }
            prod_stats[key]["total_quantity"] += item.quantity
            prod_stats[key]["total_revenue"] += item.subtotal

            if item.product_id and item.product_id in prod_by_id:
                p = prod_by_id[item.product_id]
                if tx.created_at.date() >= thirty_days_ago.date():
                    qty_30d_by_pid[p.id] += Decimal(str(item.quantity))
                if p.cost_price is not None:
                    total_revenue_costed += item.subtotal
                    total_cost += (p.cost_price * Decimal(str(item.quantity))).quantize(Decimal("0.01"))

    estimated_profit_val = total_revenue_costed - total_cost
    margin_pct = (
        float((estimated_profit_val / total_revenue_costed * Decimal("100")).quantize(Decimal("0.1")))
        if total_revenue_costed > Decimal("0.00")
        else 0.0
    )

    best_selling = [
        {
            "product_id": v["product_id"],
            "product_name": v["product_name"],
            "unit": v["unit"],
            "total_quantity": float(v["total_quantity"]),
            "total_revenue": float(v["total_revenue"]),
        }
        for v in sorted(prod_stats.values(), key=lambda x: x["total_revenue"], reverse=True)[:5]
    ]

    highest_outstanding = [
        {
            "id": c.id,
            "name": c.name,
            "phone": c.phone,
            "outstanding_balance": float(c.outstanding_balance),
            "loyalty_points": c.loyalty_points,
        }
        for c in sorted(
            [c for c in customers if c.outstanding_balance > Decimal("0.00")],
            key=lambda x: x.outstanding_balance,
            reverse=True,
        )[:5]
    ]

    restocking_suggestions = []
    for p in products:
        if p.stock_quantity is None:
            continue
        sold_30d = qty_30d_by_pid.get(p.id, Decimal("0.00"))
        daily_velocity = (sold_30d / Decimal("30")).quantize(Decimal("0.01"))
        days_remaining = (
            float((p.stock_quantity / daily_velocity).quantize(Decimal("0.1")))
            if daily_velocity > Decimal("0.00")
            else None
        )
        is_low = p.stock_quantity <= p.low_stock_threshold
        running_out_soon = days_remaining is not None and days_remaining <= 7.0
        if is_low or running_out_soon:
            suggested_order = max(
                p.low_stock_threshold * Decimal("2") - p.stock_quantity,
                sold_30d - p.stock_quantity,
                Decimal("5.00"),
            )
            restocking_suggestions.append(
                {
                    "product_id": p.id,
                    "product_name": p.name,
                    "unit": p.unit,
                    "current_stock": float(p.stock_quantity),
                    "low_stock_threshold": float(p.low_stock_threshold),
                    "daily_velocity": float(daily_velocity),
                    "days_remaining": days_remaining,
                    "suggested_restock_qty": float(suggested_order.quantize(Decimal("0.01"))),
                    "reason": "Below low-stock threshold" if is_low else "High sales velocity",
                }
            )

    return {
        "best_selling_products": best_selling,
        "highest_outstanding_customers": highest_outstanding,
        "daily_vs_monthly": {
            "today_sales": float(today_sales),
            "today_transactions": len(today_txs),
            "month_sales": float(month_sales),
            "month_transactions": len(month_txs),
        },
        "estimated_profit": {
            "total_revenue": float(total_revenue_costed),
            "total_cost": float(total_cost),
            "estimated_profit": float(estimated_profit_val),
            "margin_percent": margin_pct,
        },
        "restocking_suggestions": restocking_suggestions,
    }
