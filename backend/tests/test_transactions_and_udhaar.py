from tests.conftest import register_shop


def test_transaction_lifecycle_idempotency_and_reversal(client):
    shop = register_shop(client, "kirana@test.in", "Test Kirana")
    headers = {"Authorization": f"Bearer {shop['access_token']}"}

    tx_payload = {
        "idempotency_key": "tx-idem-001",
        "customer_name": "Mohan Lal",
        "items": [
            {
                "product_name": "Atta",
                "quantity": 5,
                "unit": "kg",
                "unit_price": 40,
                "subtotal": 200,
            },
            {
                "product_name": "Dal",
                "quantity": 1,
                "unit": "kg",
                "unit_price": 140,
                "subtotal": 140,
            },
        ],
        "total": 340,
        "amount_paid": 100,
        "payment_status": "partial",
        "notes": "Test partial credit",
    }

    r1 = client.post("/api/transactions", json=tx_payload, headers=headers)
    assert r1.status_code == 201, r1.text
    tx1 = r1.json()
    assert tx1["total_amount"] == 340.0
    assert tx1["amount_paid"] == 100.0
    assert tx1["amount_due"] == 240.0
    assert tx1["payment_status"] == "partial"
    cust_id = tx1["customer_id"]

    # Idempotency check: same key returns same transaction without duplicating balance
    r2 = client.post("/api/transactions", json=tx_payload, headers=headers)
    assert r2.status_code == 201
    assert r2.json()["id"] == tx1["id"]

    cust_detail = client.get(f"/api/customers/{cust_id}", headers=headers).json()
    assert cust_detail["total_purchases"] == 340.0
    assert cust_detail["total_paid"] == 100.0
    assert cust_detail["outstanding_balance"] == 240.0

    # Record udhaar payment
    pay_resp = client.post(
        "/api/payments",
        json={"customer_id": cust_id, "amount": 140, "payment_method": "upi", "notes": "Settled part"},
        headers=headers,
    )
    assert pay_resp.status_code == 201

    cust_after_pay = client.get(f"/api/customers/{cust_id}", headers=headers).json()
    assert cust_after_pay["total_paid"] == 240.0
    assert cust_after_pay["outstanding_balance"] == 100.0

    # Udhaar summary
    udhaar = client.get("/api/udhaar/summary", headers=headers).json()
    assert udhaar["total_outstanding"] == 100.0
    assert udhaar["customers_with_udhaar"] == 1

    # Reverse transaction
    rev_resp = client.post(f"/api/transactions/{tx1['id']}/reverse", headers=headers)
    assert rev_resp.status_code == 200
    assert rev_resp.json()["status"] == "reversed"

    # Reversing again should fail
    rev_again = client.post(f"/api/transactions/{tx1['id']}/reverse", headers=headers)
    assert rev_again.status_code == 400

    # Audit logs must contain created, payment_recorded, reversed
    logs = client.get("/api/audit-logs", headers=headers).json()
    actions = [l["action"] for l in logs]
    assert "transaction_created" in actions
    assert "payment_recorded" in actions
    assert "transaction_reversed" in actions
