from datetime import datetime, timedelta, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.database import get_db
from app.models import Customer, Payment, Transaction, User
from app.schemas import CustomerOut, TransactionOut

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/summary")
def dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop_id = current_user.shop_id
    now = datetime.now(timezone.utc)
    today_date = now.date()

    all_txs = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(Transaction.shop_id == shop_id, Transaction.status != "reversed")
        .order_by(Transaction.created_at.desc())
        .all()
    )

    today_txs = [tx for tx in all_txs if tx.created_at.date() == today_date]
    today_sales = sum((tx.total_amount for tx in today_txs), Decimal("0.00"))

    customers = (
        db.query(Customer)
        .filter(Customer.shop_id == shop_id)
        .order_by(Customer.updated_at.desc())
        .all()
    )
    total_outstanding = sum((c.outstanding_balance for c in customers), Decimal("0.00"))

    all_payments = db.query(Payment).filter(Payment.shop_id == shop_id).all()

    # Last 7 days chart
    sales_chart = []
    for i in range(6, -1, -1):
        d = today_date - timedelta(days=i)
        day_sales = sum(
            (tx.total_amount for tx in all_txs if tx.created_at.date() == d),
            Decimal("0.00"),
        )
        day_collected = sum(
            (p.amount for p in all_payments if p.created_at.date() == d),
            Decimal("0.00"),
        )
        sales_chart.append(
            {
                "date": d.isoformat(),
                "label": d.strftime("%a"),
                "sales": float(day_sales),
                "collected": float(day_collected),
            }
        )

    debtors = sorted(
        [c for c in customers if c.outstanding_balance > Decimal("0.00")],
        key=lambda c: c.outstanding_balance,
        reverse=True,
    )

    total_collected = sum((p.amount for p in all_payments), Decimal("0.00"))
    paid_count = sum(1 for tx in all_txs if tx.payment_status == "paid")
    partial_count = sum(1 for tx in all_txs if tx.payment_status == "partial")
    unpaid_count = sum(1 for tx in all_txs if tx.payment_status == "unpaid")

    return {
        "today_sales": float(today_sales),
        "today_transactions": len(today_txs),
        "total_outstanding_udhaar": float(total_outstanding),
        "total_customers": len(customers),
        "recent_transactions": [TransactionOut.model_validate(tx) for tx in all_txs[:5]],
        "recent_customers": [CustomerOut.model_validate(c) for c in customers[:5]],
        "sales_chart": sales_chart,
        "credit_overview": {
            "total_outstanding": float(total_outstanding),
            "total_collected": float(total_collected),
            "paid_count": paid_count,
            "partial_count": partial_count,
            "unpaid_count": unpaid_count,
            "customers_with_credit": len(debtors),
            "top_debtors": [
                {
                    "id": c.id,
                    "name": c.name,
                    "phone": c.phone,
                    "outstanding_balance": float(c.outstanding_balance),
                }
                for c in debtors[:5]
            ],
        },
    }
