def test_dashboard_reports_and_settings(client):
    demo = client.post("/api/auth/demo-login").json()
    headers = {"Authorization": f"Bearer {demo['access_token']}"}

    dash = client.get("/api/dashboard/summary", headers=headers)
    assert dash.status_code == 200
    d = dash.json()
    assert d["total_customers"] >= 6
    assert d["total_outstanding_udhaar"] > 0
    assert len(d["sales_chart"]) == 7

    analytics = client.get("/api/reports/analytics?period=daily", headers=headers)
    assert analytics.status_code == 200
    a = analytics.json()
    assert a["total_sales"] > 0
    assert len(a["top_customers"]) > 0
    assert len(a["top_products"]) > 0

    csv_resp = client.get("/api/reports/export", headers=headers)
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    assert "Transaction ID,Date,Customer Name" in csv_resp.text

    shop_resp = client.get("/api/settings/shop", headers=headers)
    assert shop_resp.status_code == 200
    assert shop_resp.json()["openai_configured"] is False
    assert "OPENAI_API_KEY" not in shop_resp.text

    upd = client.put("/api/settings/shop", json={"language": "hi"}, headers=headers)
    assert upd.status_code == 200
    assert upd.json()["language"] == "hi"

    backup = client.get("/api/settings/backup", headers=headers)
    assert backup.status_code == 200
    bdata = backup.json()
    assert len(bdata["customers"]) >= 6
    assert len(bdata["products"]) >= 10
