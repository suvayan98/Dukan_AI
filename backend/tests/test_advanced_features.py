def test_multi_customer_voice_and_hindi_fractions(client):
    demo = client.post("/api/auth/demo-login").json()
    headers = {"Authorization": f"Bearer {demo['access_token']}"}

    # Multi-customer utterance + Hindi fractions (dedh = 1.5, aadha = 0.5)
    resp = client.post(
        "/api/voice/parse-text",
        json={
            "text": "Ramesh ne dedh kilo chawal liya aur Suresh ne aadha litre tel udhaar liya",
            "language": "hi-IN",
        },
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert len(data["extracted_customers"]) == 2

    c1, c2 = data["extracted_customers"]
    assert c1["customer_name"] == "Ramesh Kumar"
    assert len(c1["customer_matches"]) >= 1
    assert c1["items"][0]["quantity"] == 1.5
    assert c1["total"] == 90.0  # 1.5 * 60

    assert c2["customer_name"] == "Suresh Verma"
    assert c2["items"][0]["quantity"] == 0.5
    assert c2["payment_status"] == "unpaid"
    assert c2["total"] == 75.0  # 0.5 * 150


def test_smart_voice_commands_require_confirmation_for_mutations(client):
    demo = client.post("/api/auth/demo-login").json()
    headers = {"Authorization": f"Bearer {demo['access_token']}"}

    # 1. Customer balance query
    bal = client.post(
        "/api/voice/command",
        json={"text": "Show Ramesh's outstanding balance"},
        headers=headers,
    )
    assert bal.status_code == 200
    assert bal.json()["recognized"] is True
    assert bal.json()["command_result"]["command_type"] == "customer_balance"
    assert bal.json()["command_result"]["customer_name"] == "Ramesh Kumar"

    # 2. Record payment command MUST require confirmation (never auto-execute)
    pay_cmd = client.post(
        "/api/voice/parse-text",
        json={"text": "Suresh paid 100 rupees"},
        headers=headers,
    )
    assert pay_cmd.status_code == 200
    cmd = pay_cmd.json()["command_result"]
    assert cmd["command_type"] == "record_payment"
    assert cmd["requires_confirmation"] is True
    assert cmd["amount"] == 100.0

    # 3. Undo last transaction MUST require confirmation
    undo_cmd = client.post(
        "/api/voice/command",
        json={"text": "Undo my last transaction"},
        headers=headers,
    )
    assert undo_cmd.status_code == 200
    assert undo_cmd.json()["command_result"]["command_type"] == "undo_last"
    assert undo_cmd.json()["command_result"]["requires_confirmation"] is True

    # 4. Today's sales & pending customers
    sales_cmd = client.post(
        "/api/voice/command",
        json={"text": "Show today's sales"},
        headers=headers,
    )
    assert sales_cmd.json()["command_result"]["command_type"] == "today_sales"

    pend_cmd = client.post(
        "/api/voice/command",
        json={"text": "Show customers with pending payments"},
        headers=headers,
    )
    assert pend_cmd.json()["command_result"]["command_type"] == "pending_customers"
    assert len(pend_cmd.json()["command_result"]["customers"]) >= 1


def test_inventory_stock_movements_and_loyalty(client):
    demo = client.post("/api/auth/demo-login").json()
    headers = {"Authorization": f"Bearer {demo['access_token']}"}

    # Create product with stock 10 and threshold 5
    prod = client.post(
        "/api/products",
        json={
            "name": "Ghee",
            "unit": "litre",
            "price": 600,
            "cost_price": 500,
            "stock_quantity": 10,
            "low_stock_threshold": 5,
        },
        headers=headers,
    ).json()

    # Adjust stock +5
    adj = client.post(
        f"/api/products/{prod['id']}/stock",
        json={"movement_type": "in", "quantity": 5, "notes": "New batch"},
        headers=headers,
    )
    assert adj.status_code == 200
    assert adj.json()["stock_quantity"] == 15.0

    # Create transaction buying 11 litres (leaves 4 <= threshold 5 -> low stock!)
    tx = client.post(
        "/api/transactions",
        json={
            "customer_name": "Loyalty Buyer",
            "items": [
                {
                    "product_id": prod["id"],
                    "product_name": "Ghee",
                    "quantity": 11,
                    "unit": "litre",
                    "unit_price": 600,
                    "subtotal": 6600,
                }
            ],
            "total": 6600,
            "amount_paid": 6600,
            "payment_status": "paid",
        },
        headers=headers,
    ).json()
    assert tx["recorded_by_name"] == "Ramesh Sharma"

    # Check loyalty points (6600 // 100 = 66) and purchase_count = 1
    cust = client.get(f"/api/customers/{tx['customer_id']}", headers=headers).json()
    assert cust["loyalty_points"] == 66
    assert cust["purchase_count"] == 1

    # Check low stock endpoint
    low_stock = client.get("/api/products/low-stock", headers=headers).json()
    assert any(p["id"] == prod["id"] and p["stock_quantity"] == 4.0 for p in low_stock)

    # Reverse transaction -> restores stock to 15 and reverses loyalty
    rev = client.post(f"/api/transactions/{tx['id']}/reverse", headers=headers)
    assert rev.status_code == 200
    cust_after = client.get(f"/api/customers/{tx['customer_id']}", headers=headers).json()
    assert cust_after["loyalty_points"] == 0
    assert cust_after["purchase_count"] == 0

    movements = client.get(f"/api/products/stock-movements?product_id={prod['id']}", headers=headers).json()
    mtypes = [m["movement_type"] for m in movements]
    assert "sale" in mtypes
    assert "reversal" in mtypes


def test_whatsapp_and_insights_and_employee_rbac(client):
    demo = client.post("/api/auth/demo-login").json()
    owner_headers = {"Authorization": f"Bearer {demo['access_token']}"}

    # WhatsApp status & unconfigured send
    wa_status = client.get("/api/whatsapp/status", headers=owner_headers).json()
    assert wa_status["configured"] is False

    customers = client.get("/api/customers", headers=owner_headers).json()
    cid = customers[0]["id"]
    wa_rem = client.post(
        "/api/whatsapp/send-reminder",
        json={"customer_id": cid},
        headers=owner_headers,
    )
    assert wa_rem.status_code == 200
    assert wa_rem.json()["status"] == "not_configured"
    assert len(client.get("/api/whatsapp/logs", headers=owner_headers).json()) >= 1

    # Insights
    insights = client.get("/api/reports/insights", headers=owner_headers)
    assert insights.status_code == 200
    ins = insights.json()
    assert "best_selling_products" in ins
    assert "estimated_profit" in ins
    assert ins["estimated_profit"]["estimated_profit"] > 0
    assert "restocking_suggestions" in ins

    # Employee management & RBAC
    emp_resp = client.post(
        "/api/employees",
        json={
            "name": "Raju Cashier",
            "email": "raju@sharmakirana.in",
            "password": "password123",
            "role": "cashier",
        },
        headers=owner_headers,
    )
    assert emp_resp.status_code == 201
    emp_id = emp_resp.json()["id"]

    # Login as cashier
    cashier_login = client.post(
        "/api/auth/login",
        json={"email": "raju@sharmakirana.in", "password": "password123"},
    ).json()
    cashier_headers = {"Authorization": f"Bearer {cashier_login['access_token']}"}

    # Cashier CANNOT reverse transactions, delete customers/products, restore backup, or manage employees
    txs = client.get("/api/transactions", headers=cashier_headers).json()
    assert client.post(f"/api/transactions/{txs[0]['id']}/reverse", headers=cashier_headers).status_code == 403
    assert client.delete(f"/api/customers/{cid}", headers=cashier_headers).status_code == 403
    assert client.post("/api/settings/restore", json={"customers": []}, headers=cashier_headers).status_code == 403
    assert client.get("/api/employees", headers=cashier_headers).status_code == 403

    # Owner can update & delete employee
    patch = client.patch(f"/api/employees/{emp_id}", json={"role": "manager"}, headers=owner_headers)
    assert patch.status_code == 200
    assert patch.json()["role"] == "manager"

    delete_emp = client.delete(f"/api/employees/{emp_id}", headers=owner_headers)
    assert delete_emp.status_code == 200
