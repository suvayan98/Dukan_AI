def test_voice_parse_text_demo_mode_hinglish(client):
    demo = client.post("/api/auth/demo-login").json()
    headers = {"Authorization": f"Bearer {demo['access_token']}"}

    resp = client.post(
        "/api/voice/parse-text",
        json={
            "text": "Ramesh ne 2 kilo chawal 120 rupaye ka aur ek litre tel 150 rupaye ka liya udhaar mein",
            "language": "hi-IN",
        },
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["demo_mode"] is True
    assert data["voice_record_id"] > 0

    ext = data["extracted"]
    assert ext["customer_name"] == "Ramesh Kumar"
    assert ext["customer_id"] is not None
    assert len(ext["items"]) == 2
    assert ext["total"] == 270.0
    assert ext["payment_status"] == "unpaid"
    assert ext["amount_paid"] == 0.0
    assert ext["amount_due"] == 270.0
    assert ext["needs_clarification"] is False


def test_voice_parse_text_missing_price_triggers_clarification(client):
    demo = client.post("/api/auth/demo-login").json()
    headers = {"Authorization": f"Bearer {demo['access_token']}"}

    resp = client.post(
        "/api/voice/parse-text",
        json={"text": "Priya ne 2 kg special saffron liya", "language": "hi-IN"},
        headers=headers,
    )
    assert resp.status_code == 200
    ext = resp.json()["extracted"]
    assert ext["needs_clarification"] is True
    assert "Price missing" in (ext["clarification_message"] or "")
    assert ext["items"][0]["unit_price"] is None


def test_voice_process_audio_upload_and_history(client):
    demo = client.post("/api/auth/demo-login").json()
    headers = {"Authorization": f"Bearer {demo['access_token']}"}

    resp = client.post(
        "/api/voice/process",
        files={"file": ("sample.webm", b"fake-webm-audio-bytes", "audio/webm")},
        data={"language": "hi-IN"},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["demo_mode"] is True
    assert data["voice_record_id"] > 0

    hist = client.get("/api/voice/history", headers=headers)
    assert hist.status_code == 200
    records = hist.json()
    assert len(records) >= 1
    assert records[0]["audio_deleted"] is True
