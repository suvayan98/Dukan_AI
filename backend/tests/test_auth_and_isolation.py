from tests.conftest import register_shop


def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["demo_mode"] is True


def test_register_login_and_me(client):
    reg = register_shop(client, "anita@anitamart.in", "Anita Mart", name="Anita")
    assert reg["token_type"] == "bearer"
    assert reg["user"]["email"] == "anita@anitamart.in"
    assert reg["user"]["role"] == "owner"
    assert reg["user"]["shop_name"] == "Anita Mart"

    login_resp = client.post(
        "/api/auth/login",
        json={"email": "anita@anitamart.in", "password": "password123"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    me_resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "anita@anitamart.in"


def test_demo_login_seeds_sharma_kirana(client):
    resp = client.post("/api/auth/demo-login")
    assert resp.status_code == 200
    data = resp.json()
    assert data["user"]["email"] == "ramesh@sharmakirana.in"
    assert data["user"]["shop_name"] == "Sharma Kirana Store"

    token = data["access_token"]
    cust_resp = client.get("/api/customers", headers={"Authorization": f"Bearer {token}"})
    assert cust_resp.status_code == 200
    names = [c["name"] for c in cust_resp.json()]
    assert "Ramesh Kumar" in names
    assert "Priya Sharma" in names


def test_multi_tenant_shop_isolation(client):
    shop_a = register_shop(client, "shopa@test.in", "Shop A")
    shop_b = register_shop(client, "shopb@test.in", "Shop B")
    headers_a = {"Authorization": f"Bearer {shop_a['access_token']}"}
    headers_b = {"Authorization": f"Bearer {shop_b['access_token']}"}

    # Shop A creates customer and product
    cust_a = client.post("/api/customers", json={"name": "Secret Customer A"}, headers=headers_a)
    assert cust_a.status_code == 201
    cust_a_id = cust_a.json()["id"]

    prod_a = client.post(
        "/api/products",
        json={"name": "Secret Masala", "unit": "packet", "price": 50},
        headers=headers_a,
    )
    assert prod_a.status_code == 201
    prod_a_id = prod_a.json()["id"]

    # Shop B must NOT see Shop A's customer or product
    assert client.get("/api/customers", headers=headers_b).json() == []
    assert client.get(f"/api/customers/{cust_a_id}", headers=headers_b).status_code == 404
    assert client.put(f"/api/customers/{cust_a_id}", json={"name": "Hacked"}, headers=headers_b).status_code == 404
    assert client.delete(f"/api/customers/{cust_a_id}", headers=headers_b).status_code == 404

    assert client.get("/api/products", headers=headers_b).json() == []
    assert client.put(f"/api/products/{prod_a_id}", json={"price": 1}, headers=headers_b).status_code == 404
    assert client.delete(f"/api/products/{prod_a_id}", headers=headers_b).status_code == 404
