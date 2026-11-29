from datetime import datetime, timedelta, timezone
from decimal import Decimal
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.database import Base, SessionLocal, engine
from app.models import (
    AuditLog,
    Customer,
    Payment,
    Product,
    Shop,
    Transaction,
    TransactionItem,
    User,
    VoiceRecord,
)


def seed_demo_data(db: Session) -> User:
    existing_user = db.query(User).filter(User.email == "ramesh@sharmakirana.in").first()
    if existing_user:
        return existing_user

    now = datetime.now(timezone.utc)

    shop = Shop(
        name="Sharma Kirana Store",
        phone="+91 98102 45678",
        address="Shop 14, Main Market, Sector 12, Noida, UP",
        gst_number="09AABCS1429B1Z5",
        currency="INR",
        language="en",
    )
    db.add(shop)
    db.flush()

    owner = User(
        shop_id=shop.id,
        name="Ramesh Sharma",
        email="ramesh@sharmakirana.in",
        password_hash=hash_password("demo1234"),
        role="owner",
        is_active=True,
    )
    staff = User(
        shop_id=shop.id,
        name="Santu Staff",
        email="staff@sharmakirana.in",
        password_hash=hash_password("staff1234"),
        role="staff",
        is_active=True,
    )
    db.add_all([owner, staff])
    db.flush()

    products_data = [
        ("Rice / Chawal (Basmati)", "chawal,rice,basmati,चावल", "Grains", "kg", Decimal("60.00"), Decimal("48.00"), Decimal("120.00"), Decimal("15.00")),
        ("Mustard Oil / Tel", "tel,oil,mustard oil,sarso tel,तेल", "Oils", "litre", Decimal("150.00"), Decimal("128.00"), Decimal("45.00"), Decimal("10.00")),
        ("Toor Dal", "dal,toor dal,arhar dal,दाल", "Pulses", "kg", Decimal("140.00"), Decimal("118.00"), Decimal("60.00"), Decimal("10.00")),
        ("Wheat Flour / Atta", "atta,wheat flour,aata,आटा", "Grains", "kg", Decimal("42.00"), Decimal("35.00"), Decimal("150.00"), Decimal("20.00")),
        ("Sugar / Cheeni", "cheeni,sugar,shakkar,चीनी", "Essentials", "kg", Decimal("45.00"), Decimal("38.00"), Decimal("80.00"), Decimal("10.00")),
        ("Tea / Chai", "chai,tea,chai patti,चाय", "Beverages", "packet", Decimal("120.00"), Decimal("96.00"), Decimal("35.00"), Decimal("8.00")),
        ("Milk / Doodh", "doodh,milk,दूध", "Dairy", "litre", Decimal("64.00"), Decimal("56.00"), Decimal("4.00"), Decimal("10.00")),
        ("Salt / Namak", "namak,salt,tata salt,नमक", "Essentials", "packet", Decimal("28.00"), Decimal("22.00"), Decimal("90.00"), Decimal("10.00")),
        ("Biscuit / Parle-G", "biscuit,parle,parle-g,बिस्कुट", "Snacks", "packet", Decimal("10.00"), Decimal("8.00"), Decimal("200.00"), Decimal("20.00")),
        ("Soap / Sabun", "sabun,soap,dettol,साबुन", "Personal Care", "piece", Decimal("35.00"), Decimal("28.00"), Decimal("65.00"), Decimal("10.00")),
    ]
    products = {}
    for name, aliases, category, unit, price, cost_price, stock, threshold in products_data:
        p = Product(
            shop_id=shop.id,
            name=name,
            aliases=aliases,
            category=category,
            unit=unit,
            price=price,
            cost_price=cost_price,
            stock_quantity=stock,
            low_stock_threshold=threshold,
            is_active=True,
        )
        db.add(p)
        db.flush()
        products[name] = p

    customers_data = [
        ("Ramesh Kumar", "+91 98765 11101", "Block A-22, Sector 12"),
        ("Suresh Verma", "+91 98765 22202", "Gali No. 4, Main Market"),
        ("Priya Sharma", "+91 98765 33303", "C-108, Green Park"),
        ("Anita Devi", "+91 98765 44404", "House 9, Shastri Nagar"),
        ("Mohammed Iqbal", "+91 98765 55505", "B-45, Azad Nagar"),
        ("Vikram Patel", "+91 98765 66606", "Plot 17, Patel Chowk"),
    ]
    customers = {}
    for name, phone, address in customers_data:
        c = Customer(
            shop_id=shop.id,
            name=name,
            phone=phone,
            address=address,
            total_purchases=Decimal("0.00"),
            total_paid=Decimal("0.00"),
            outstanding_balance=Decimal("0.00"),
        )
        db.add(c)
        db.flush()
        customers[name] = c

    sample_txs = [
        (
            "Ramesh Kumar",
            now - timedelta(days=5),
            [
                ("Rice / Chawal (Basmati)", Decimal("2.000"), "kg", Decimal("60.00")),
                ("Mustard Oil / Tel", Decimal("1.000"), "litre", Decimal("150.00")),
            ],
            Decimal("0.00"),
            "unpaid",
            "Regular monthly udhaar",
        ),
        (
            "Suresh Verma",
            now - timedelta(days=4),
            [
                ("Wheat Flour / Atta", Decimal("5.000"), "kg", Decimal("42.00")),
                ("Toor Dal", Decimal("2.000"), "kg", Decimal("140.00")),
            ],
            Decimal("200.00"),
            "partial",
            "Paid 200 cash, rest udhaar",
        ),
        (
            "Priya Sharma",
            now - timedelta(days=3),
            [
                ("Tea / Chai", Decimal("2.000"), "packet", Decimal("120.00")),
                ("Sugar / Cheeni", Decimal("2.000"), "kg", Decimal("45.00")),
                ("Milk / Doodh", Decimal("2.000"), "litre", Decimal("64.00")),
            ],
            Decimal("458.00"),
            "paid",
            "UPI payment",
        ),
        (
            "Anita Devi",
            now - timedelta(days=2),
            [
                ("Toor Dal", Decimal("1.500"), "kg", Decimal("140.00")),
                ("Salt / Namak", Decimal("2.000"), "packet", Decimal("28.00")),
            ],
            Decimal("100.00"),
            "partial",
            "Partial payment",
        ),
        (
            "Mohammed Iqbal",
            now - timedelta(days=1),
            [
                ("Rice / Chawal (Basmati)", Decimal("5.000"), "kg", Decimal("60.00")),
                ("Mustard Oil / Tel", Decimal("2.000"), "litre", Decimal("150.00")),
            ],
            Decimal("600.00"),
            "paid",
            "Paid in full",
        ),
        (
            "Vikram Patel",
            now - timedelta(hours=3),
            [
                ("Wheat Flour / Atta", Decimal("10.000"), "kg", Decimal("42.00")),
                ("Sugar / Cheeni", Decimal("3.000"), "kg", Decimal("45.00")),
                ("Soap / Sabun", Decimal("4.000"), "piece", Decimal("35.00")),
            ],
            Decimal("300.00"),
            "partial",
            "Paid 300, balance udhaar",
        ),
        (
            "Priya Sharma",
            now - timedelta(hours=1),
            [
                ("Milk / Doodh", Decimal("2.000"), "litre", Decimal("64.00")),
                ("Biscuit / Parle-G", Decimal("4.000"), "packet", Decimal("10.00")),
            ],
            Decimal("168.00"),
            "paid",
            "Morning groceries",
        ),
    ]

    for cname, created_at, items_list, paid, pstatus, notes in sample_txs:
        cust = customers[cname]
        total = sum(qty * price for _, qty, _, price in items_list)
        due = max(Decimal("0.00"), total - paid)
        tx = Transaction(
            shop_id=shop.id,
            customer_id=cust.id,
            customer_name=cust.name,
            user_id=owner.id,
            total_amount=total,
            amount_paid=paid,
            amount_due=due,
            payment_status=pstatus,
            status="completed",
            notes=notes,
            created_at=created_at,
            updated_at=created_at,
        )
        db.add(tx)
        db.flush()

        for pname, qty, unit, uprice in items_list:
            prod = products[pname]
            sub = (qty * uprice).quantize(Decimal("0.01"))
            db.add(
                TransactionItem(
                    shop_id=shop.id,
                    transaction_id=tx.id,
                    product_id=prod.id,
                    product_name=prod.name,
                    quantity=qty,
                    unit=unit,
                    unit_price=uprice,
                    subtotal=sub,
                )
            )

        cust.total_purchases += total
        cust.total_paid += paid
        cust.outstanding_balance += due
        cust.purchase_count += 1
        cust.loyalty_points += int(total // 100)

        if paid > Decimal("0.00"):
            db.add(
                Payment(
                    shop_id=shop.id,
                    customer_id=cust.id,
                    transaction_id=tx.id,
                    user_id=owner.id,
                    amount=paid,
                    payment_method="upi" if "UPI" in notes else "cash",
                    notes=notes,
                    created_at=created_at,
                )
            )

    # Extra udhaar settlement payment from Suresh Verma
    suresh = customers["Suresh Verma"]
    settlement = Decimal("100.00")
    suresh.total_paid += settlement
    suresh.outstanding_balance -= settlement
    db.add(
        Payment(
            shop_id=shop.id,
            customer_id=suresh.id,
            user_id=owner.id,
            amount=settlement,
            payment_method="upi",
            notes="Udhaar partial repayment via UPI",
            created_at=now - timedelta(hours=6),
        )
    )

    db.add(
        VoiceRecord(
            shop_id=shop.id,
            user_id=owner.id,
            language="hi-IN",
            transcription="Ramesh Kumar ne 2 kilo chawal 60 rupaye kilo aur 1 litre tel 150 rupaye ka udhaar liya",
            demo_mode=True,
            audio_deleted=True,
            status="confirmed",
            created_at=now - timedelta(days=5),
        )
    )

    db.add(
        AuditLog(
            shop_id=shop.id,
            user_id=owner.id,
            action="seed_initialized",
            entity_type="shop",
            entity_id=shop.id,
            details='{"message": "Demo kirana store initialized"}',
        )
    )

    db.commit()
    return owner


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user = seed_demo_data(db)
        print(f"Seeded Sharma Kirana Store (owner: {user.email})")
    finally:
        db.close()
