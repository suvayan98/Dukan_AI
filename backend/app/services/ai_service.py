import json
import re
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Customer, Product, Transaction
from app.schemas import CustomerMatchCandidate, ExtractedData, ExtractedItem

WORD_NUMBERS = {
    "ek": 1.0,
    "one": 1.0,
    "a": 1.0,
    "एक": 1.0,
    "do": 2.0,
    "two": 2.0,
    "दो": 2.0,
    "teen": 3.0,
    "three": 3.0,
    "तीन": 3.0,
    "char": 4.0,
    "chaar": 4.0,
    "four": 4.0,
    "चार": 4.0,
    "paanch": 5.0,
    "panch": 5.0,
    "five": 5.0,
    "पांच": 5.0,
    "पाँच": 5.0,
    "chhe": 6.0,
    "six": 6.0,
    "saat": 7.0,
    "seven": 7.0,
    "aath": 8.0,
    "eight": 8.0,
    "nau": 9.0,
    "nine": 9.0,
    "das": 10.0,
    "ten": 10.0,
    "pav": 0.25,
    "pao": 0.25,
    "पाव": 0.25,
    "aadha": 0.5,
    "adha": 0.5,
    "half": 0.5,
    "आधा": 0.5,
    "sava": 1.25,
    "सवा": 1.25,
    "dedh": 1.5,
    "डेढ़": 1.5,
    "dhai": 2.5,
    "ढाई": 2.5,
}

UNIT_ALIASES = {
    "kg": "kg",
    "kilo": "kg",
    "kilogram": "kg",
    "kgs": "kg",
    "किलो": "kg",
    "g": "gram",
    "gm": "gram",
    "gms": "gram",
    "gram": "gram",
    "grams": "gram",
    "ग्राम": "gram",
    "l": "litre",
    "ltr": "litre",
    "litre": "litre",
    "litres": "litre",
    "liter": "litre",
    "liters": "litre",
    "लीटर": "litre",
    "ml": "ml",
    "packet": "packet",
    "packets": "packet",
    "pack": "packet",
    "pkt": "packet",
    "पैकेट": "packet",
    "dozen": "dozen",
    "darjan": "dozen",
    "दर्जन": "dozen",
    "piece": "piece",
    "pieces": "piece",
    "pcs": "piece",
    "pc": "piece",
    "nag": "piece",
}


def _find_customer_matches(
    name_candidate: Optional[str],
    raw_text: str,
    customers: List[Customer],
) -> Tuple[Optional[int], Optional[str], List[CustomerMatchCandidate]]:
    matches: List[CustomerMatchCandidate] = []
    seen_ids = set()

    def _add(c: Customer, reason: str) -> None:
        if c.id not in seen_ids:
            seen_ids.add(c.id)
            matches.append(
                CustomerMatchCandidate(
                    id=c.id,
                    name=c.name,
                    phone=c.phone,
                    outstanding_balance=float(c.outstanding_balance),
                    match_reason=reason,
                )
            )

    # 1. Explicit #ID match
    m_id = re.search(r"#(\d+)", raw_text)
    if m_id:
        cid = int(m_id.group(1))
        for c in customers:
            if c.id == cid:
                _add(c, "customer_id")

    # 2. Phone number match (4+ consecutive digits)
    for digits in re.findall(r"\b\d{4,12}\b", raw_text):
        for c in customers:
            c_digits = re.sub(r"\D", "", c.phone or "")
            if c_digits and digits in c_digits:
                _add(c, "phone")

    # 3. Name matching
    if name_candidate:
        cand = name_candidate.strip()
        cand_lower = cand.lower()
        for c in customers:
            if c.name.lower() == cand_lower:
                _add(c, "exact_name")
        for c in customers:
            c_lower = c.name.lower()
            if c_lower.startswith(cand_lower) or cand_lower in c_lower.split():
                _add(c, "partial_name")
        for c in customers:
            if cand_lower in c.name.lower():
                _add(c, "fuzzy_name")

    if matches:
        best = matches[0]
        return best.id, best.name, matches[:5]

    return None, (name_candidate.strip().title() if name_candidate else None), []


def _match_product(item_text: str, products: List[Product]) -> Optional[Product]:
    text_lower = item_text.lower().strip()
    best_match: Optional[Product] = None
    best_score = 0
    for p in products:
        tokens = [p.name.lower()]
        if p.aliases:
            tokens.extend(a.strip().lower() for a in p.aliases.split(",") if a.strip())
        for part in re.split(r"[/(),]+", p.name.lower()):
            part = part.strip()
            if len(part) >= 2:
                tokens.append(part)
        for tok in tokens:
            if tok and re.search(rf"(?<!\w){re.escape(tok)}(?!\w)", text_lower):
                if len(tok) > best_score:
                    best_score = len(tok)
                    best_match = p
    return best_match


def _parse_number_token(tok: str) -> Optional[float]:
    tok_l = tok.lower().strip()
    if tok_l in WORD_NUMBERS:
        return WORD_NUMBERS[tok_l]
    try:
        return float(tok_l)
    except ValueError:
        return None


def detect_smart_command(text: str, db: Session, shop_id: int) -> Optional[Dict[str, Any]]:
    clean = text.strip()
    lower = clean.lower()
    customers = db.query(Customer).filter(Customer.shop_id == shop_id).all()

    # 1. Undo / Reverse last transaction
    if re.search(r"\b(undo|reverse)\b.*\b(last|previous|transaction)\b|\blast\s+transaction\s+reverse\b", lower):
        last_tx = (
            db.query(Transaction)
            .filter(Transaction.shop_id == shop_id, Transaction.status != "reversed")
            .order_by(Transaction.created_at.desc())
            .first()
        )
        if not last_tx:
            return {
                "command_type": "undo_last",
                "requires_confirmation": False,
                "message": "No active transaction found to reverse.",
            }
        return {
            "command_type": "undo_last",
            "requires_confirmation": True,
            "transaction_id": last_tx.id,
            "customer_name": last_tx.customer_name,
            "total_amount": float(last_tx.total_amount),
            "payment_status": last_tx.payment_status,
            "message": f"Confirm reversing Transaction #{last_tx.id} ({last_tx.customer_name}, Rs.{float(last_tx.total_amount):.2f})?",
        }

    # 2. Today's sales
    if re.search(r"\b(today'?s?\s+sales|aaj\s+ki\s+bikri|aaj\s+ka\s+hisab|today\s+total)\b", lower):
        today = datetime.now(timezone.utc).date()
        txs = (
            db.query(Transaction)
            .filter(Transaction.shop_id == shop_id, Transaction.status != "reversed")
            .all()
        )
        today_txs = [t for t in txs if t.created_at.date() == today]
        total_sales = sum((t.total_amount for t in today_txs), Decimal("0.00"))
        total_paid = sum((t.amount_paid for t in today_txs), Decimal("0.00"))
        return {
            "command_type": "today_sales",
            "requires_confirmation": False,
            "today_sales": float(total_sales),
            "today_collected": float(total_paid),
            "transaction_count": len(today_txs),
            "message": f"Today's sales: Rs.{float(total_sales):.2f} across {len(today_txs)} transactions.",
        }

    # 3. Pending customers
    if re.search(r"\b(pending\s+payments?|outstanding\s+customers?|udhaar\s+wale|pending\s+udhaar|kiska\s+udhaar|kis\s+kis\s+ka\s+baaki)\b", lower):
        debtors = (
            db.query(Customer)
            .filter(Customer.shop_id == shop_id, Customer.outstanding_balance > Decimal("0.00"))
            .order_by(Customer.outstanding_balance.desc())
            .all()
        )
        total_out = sum((c.outstanding_balance for c in debtors), Decimal("0.00"))
        return {
            "command_type": "pending_customers",
            "requires_confirmation": False,
            "total_outstanding": float(total_out),
            "customers": [
                {
                    "id": c.id,
                    "name": c.name,
                    "phone": c.phone,
                    "outstanding_balance": float(c.outstanding_balance),
                }
                for c in debtors[:10]
            ],
            "message": f"{len(debtors)} customers have pending udhaar totaling Rs.{float(total_out):.2f}.",
        }

    # 4. Record payment command: "Suresh paid 500 rupees" / "Suresh ne 500 rupaye jama kiye"
    m_pay = re.match(
        r"^(?:customer\s+)?([A-Za-z\u0900-\u097F]+(?:\s+[A-Za-z\u0900-\u097F]+)?)\s+(?:paid|ne\s+paid|ne)\s+(?:rs\.?\s*|₹\s*)?(\d+(?:\.\d+)?)\s*(?:rupaye|rupees|rs\.?|₹)?(?:\s+(?:jama|diye|diya|paid|udhaar|credit))?$",
        clean,
        flags=re.IGNORECASE,
    )
    if m_pay and not re.search(r"\b(kilo|kg|litre|liter|packet|gram|piece|chawal|tel|dal|atta|cheeni|chai|doodh|namak)\b", lower):
        cname_cand = m_pay.group(1).strip()
        amt = float(m_pay.group(2))
        cid, matched_name, matches = _find_customer_matches(cname_cand, clean, customers)
        cust_obj = next((c for c in customers if c.id == cid), None) if cid else None
        return {
            "command_type": "record_payment",
            "requires_confirmation": True,
            "customer_id": cid,
            "customer_name": matched_name,
            "customer_matches": [m.model_dump() for m in matches],
            "amount": amt,
            "current_balance": float(cust_obj.outstanding_balance) if cust_obj else 0.0,
            "message": f"Record payment of Rs.{amt:.2f} from {matched_name}?",
        }

    # 5. Customer balance query: "Show Ramesh's outstanding balance" / "Ramesh ka udhaar kitna hai"
    if not re.search(r"\b(liya|liye|li|kharida|bought|purchased|took|kilo|kg|litre|liter|packet|gram)\b", lower):
        m_bal = re.search(
            r"(?:show|check|get|tell\s+me)\s+([A-Za-z\u0900-\u097F]+(?:\s+[A-Za-z\u0900-\u097F]+)?)'?s?\s+(?:outstanding\s+balance|balance|udhaar|udhar|dues?)\b|"
            r"([A-Za-z\u0900-\u097F]+(?:\s+[A-Za-z\u0900-\u097F]+)?)'s\s+(?:outstanding\s+balance|balance|udhaar|udhar|dues?)\b|"
            r"([A-Za-z\u0900-\u097F]+(?:\s+[A-Za-z\u0900-\u097F]+)?)\s+(?:ka|ki)\s+(?:udhaar|udhar|balance|hisab)\b",
            clean,
            flags=re.IGNORECASE,
        )
    else:
        m_bal = None
    if m_bal:
        cname_cand = (m_bal.group(1) or m_bal.group(2) or m_bal.group(3) or "").strip()
        if cname_cand and cname_cand.lower() not in ("show", "check", "get", "my", "total", "all"):
            cid, matched_name, matches = _find_customer_matches(cname_cand, clean, customers)
            cust_obj = next((c for c in customers if c.id == cid), None) if cid else None
            if cust_obj:
                return {
                    "command_type": "customer_balance",
                    "requires_confirmation": False,
                    "customer_id": cust_obj.id,
                    "customer_name": cust_obj.name,
                    "outstanding_balance": float(cust_obj.outstanding_balance),
                    "total_purchases": float(cust_obj.total_purchases),
                    "total_paid": float(cust_obj.total_paid),
                    "customer_matches": [m.model_dump() for m in matches],
                    "message": f"{cust_obj.name} has an outstanding balance of Rs.{float(cust_obj.outstanding_balance):.2f}.",
                }
            return {
                "command_type": "customer_balance",
                "requires_confirmation": False,
                "customer_id": None,
                "customer_name": cname_cand,
                "message": f"No customer matching '{cname_cand}' found.",
            }

    return None


def _parse_single_customer_segment(
    segment: str,
    products: List[Product],
    customers: List[Customer],
) -> Tuple[ExtractedData, List[str]]:
    warnings: List[str] = []
    clean_text = segment.strip()
    lower_text = clean_text.lower()

    customer_candidate: Optional[str] = None
    m_cust = re.match(
        r"^(?:customer\s+)?([A-Za-z\u0900-\u097F]+(?:\s+[A-Za-z\u0900-\u097F]+)?(?:\s*#\d+)?)\s+(?:ne|ko|ka|ki|ke|bought|purchased|took|ordered|ने|को)\b",
        clean_text,
        flags=re.IGNORECASE,
    )
    if m_cust:
        customer_candidate = re.sub(r"#\d+", "", m_cust.group(1)).strip()
    else:
        for c in customers:
            first_word = c.name.split()[0].lower()
            if re.search(rf"\b{re.escape(c.name.lower())}\b", lower_text) or re.search(
                rf"\b{re.escape(first_word)}\b", lower_text
            ):
                customer_candidate = c.name
                break

    customer_id, customer_name, customer_matches = _find_customer_matches(
        customer_candidate, clean_text, customers
    )

    is_udhaar = bool(re.search(r"\b(udhaar|udhar|credit|baaki|baki|unpaid|उधार)\b", lower_text))
    explicit_paid: Optional[float] = None
    m_paid = re.search(
        r"(?:paid|diya|diye|de\s+diya|jama|cash|upi)\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:rupaye|rupees|rs\.?|₹)?\s*(?:paid|diya|diye|de\s+diya|jama)",
        lower_text,
    )
    if m_paid:
        val = m_paid.group(1) or m_paid.group(2)
        if val:
            explicit_paid = float(val)

    body = clean_text
    if m_cust:
        body = clean_text[m_cust.end() :].strip()
    body = re.sub(
        r"\b(liya|liye|li|kharida|bought|purchased|udhaar\s+mein|udhar\s+mein|udhaar|udhar|on\s+credit|in\s+cash)\b",
        " ",
        body,
        flags=re.IGNORECASE,
    )
    if m_paid:
        body = body.replace(m_paid.group(0), " ")

    clauses = [
        c.strip()
        for c in re.split(r"\b(?:aur|and|plus|,|;|\+|और)\b", body, flags=re.IGNORECASE)
        if c.strip()
    ]

    items: List[ExtractedItem] = []
    missing_prices: List[str] = []

    for clause in clauses:
        if len(clause) < 2:
            continue

        spoken_price: Optional[float] = None
        is_per_unit = False
        m_price = re.search(
            r"(?:@\s*|rs\.?\s*|₹\s*)(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:rupaye|rupees|rs\.?|₹)(?:\s*(?:per|ka|ki|ke|kilo|kg|litre|packet|piece))?",
            clause,
            flags=re.IGNORECASE,
        )
        clause_no_price = clause
        if m_price:
            p_str = m_price.group(1) or m_price.group(2)
            if p_str:
                spoken_price = float(p_str)
                if re.search(
                    r"(@|per\s+(?:kg|kilo|litre|packet|piece)|rupaye\s+(?:kilo|kg|litre))",
                    m_price.group(0),
                    re.IGNORECASE,
                ):
                    is_per_unit = True
                clause_no_price = (clause[: m_price.start()] + " " + clause[m_price.end() :]).strip()

        qty = 1.0
        unit = "piece"
        num_pattern = r"(\d+(?:\.\d+)?|" + "|".join(WORD_NUMBERS.keys()) + r")"
        unit_pattern = r"(" + "|".join(UNIT_ALIASES.keys()) + r")"
        m_qty_unit = re.search(
            rf"\b{num_pattern}\s*{unit_pattern}\b",
            clause_no_price,
            flags=re.IGNORECASE,
        )
        prod_text = clause_no_price
        if m_qty_unit:
            parsed_q = _parse_number_token(m_qty_unit.group(1))
            if parsed_q is not None:
                qty = parsed_q
            unit = UNIT_ALIASES.get(m_qty_unit.group(2).lower(), "piece")
            prod_text = (
                clause_no_price[: m_qty_unit.start()] + " " + clause_no_price[m_qty_unit.end() :]
            ).strip()
        else:
            m_qty_only = re.search(rf"\b{num_pattern}\b", clause_no_price, flags=re.IGNORECASE)
            if m_qty_only:
                parsed_q = _parse_number_token(m_qty_only.group(1))
                if parsed_q is not None:
                    qty = parsed_q
                prod_text = (
                    clause_no_price[: m_qty_only.start()] + " " + clause_no_price[m_qty_only.end() :]
                ).strip()

        prod_text = re.sub(
            r"\b(ka|ki|ke|of|for|mein|me|se)\b", " ", prod_text, flags=re.IGNORECASE
        ).strip()
        prod_text = re.sub(r"\s+", " ", prod_text).strip(" .,-")
        if not prod_text:
            continue

        matched_prod = _match_product(prod_text, products)
        if matched_prod:
            final_name = matched_prod.name
            final_id = matched_prod.id
            if not m_qty_unit:
                unit = matched_prod.unit
            if spoken_price is not None:
                if is_per_unit or qty == 1.0:
                    unit_price = round(spoken_price, 2)
                    subtotal = round(unit_price * qty, 2)
                else:
                    subtotal = round(spoken_price, 2)
                    unit_price = round(spoken_price / qty, 2)
            else:
                unit_price = float(matched_prod.price)
                subtotal = round(unit_price * qty, 2)
        else:
            final_name = prod_text.title()
            final_id = None
            if spoken_price is not None:
                if is_per_unit or qty == 1.0:
                    unit_price = round(spoken_price, 2)
                    subtotal = round(unit_price * qty, 2)
                else:
                    subtotal = round(spoken_price, 2)
                    unit_price = round(spoken_price / qty, 2)
            else:
                unit_price = None
                subtotal = None
                missing_prices.append(final_name)

        items.append(
            ExtractedItem(
                product_id=final_id,
                product_name=final_name,
                quantity=qty,
                unit=unit,
                unit_price=unit_price,
                subtotal=subtotal,
            )
        )

    total = round(sum((i.subtotal or 0.0) for i in items), 2)
    if explicit_paid is not None:
        amount_paid = min(explicit_paid, total) if total > 0 else explicit_paid
        amount_due = round(max(0.0, total - amount_paid), 2)
        if amount_due == 0 and total > 0:
            payment_status = "paid"
        elif amount_paid == 0:
            payment_status = "unpaid"
        else:
            payment_status = "partial"
    elif is_udhaar:
        amount_paid = 0.0
        amount_due = total
        payment_status = "unpaid"
    else:
        amount_paid = total
        amount_due = 0.0
        payment_status = "paid"

    needs_clarification = bool(missing_prices) or len(items) == 0 or not customer_name
    clarification_parts = []
    if not customer_name:
        clarification_parts.append("Customer name not detected.")
    if len(items) == 0:
        clarification_parts.append("No items could be extracted from the command.")
    if missing_prices:
        clarification_parts.append(
            f"Price missing for: {', '.join(missing_prices)}. Please enter unit price."
        )
        warnings.append("Some items had no saved price and were not guessed.")

    return (
        ExtractedData(
            customer_name=customer_name,
            customer_id=customer_id,
            customer_matches=customer_matches,
            items=items,
            total=total,
            amount_paid=amount_paid,
            amount_due=amount_due,
            payment_status=payment_status,
            needs_clarification=needs_clarification,
            clarification_message=" ".join(clarification_parts) if clarification_parts else None,
        ),
        warnings,
    )


def parse_text_rule_based(
    text: str,
    db: Session,
    shop_id: int,
) -> Tuple[List[ExtractedData], Optional[Dict[str, Any]], List[str]]:
    cmd = detect_smart_command(text, db, shop_id)
    if cmd is not None:
        return [ExtractedData()], cmd, []

    products = db.query(Product).filter(Product.shop_id == shop_id, Product.is_active.is_(True)).all()
    customers = db.query(Customer).filter(Customer.shop_id == shop_id).all()

    # Split multi-customer utterances like "Ramesh ne 2 kilo chawal liya aur Suresh ne 1 litre tel udhaar liya"
    segments = [
        s.strip()
        for s in re.split(
            r"\b(?:aur|and|;)\b(?=\s*(?:customer\s+)?[A-Za-z\u0900-\u097F]+(?:\s+[A-Za-z\u0900-\u097F]+)?(?:\s*#\d+)?\s+(?:ne|ko|bought|purchased|took|ordered|ने|को)\b)",
            text.strip(),
            flags=re.IGNORECASE,
        )
        if s.strip()
    ]
    if not segments:
        segments = [text.strip()]

    extracted_list: List[ExtractedData] = []
    all_warnings: List[str] = []
    for seg in segments:
        ext, warns = _parse_single_customer_segment(seg, products, customers)
        extracted_list.append(ext)
        all_warnings.extend(warns)

    return extracted_list, None, all_warnings


def extract_with_openai(
    text: str,
    db: Session,
    shop_id: int,
) -> Tuple[List[ExtractedData], Optional[Dict[str, Any]], List[str]]:
    cmd = detect_smart_command(text, db, shop_id)
    if cmd is not None:
        return [ExtractedData()], cmd, []

    settings = get_settings()
    from openai import OpenAI

    client = OpenAI(api_key=settings.OPENAI_API_KEY)
    products = db.query(Product).filter(Product.shop_id == shop_id, Product.is_active.is_(True)).all()
    customers = db.query(Customer).filter(Customer.shop_id == shop_id).all()

    catalog_str = "\n".join(
        f"- id={p.id}, name={p.name}, aliases={p.aliases or ''}, unit={p.unit}, price={float(p.price)}"
        for p in products
    )
    customers_str = ", ".join(f"{c.name} (#{c.id})" for c in customers[:50])

    system_prompt = (
        "You are an AI billing assistant for an Indian kirana store (DukaanVoice). "
        "Extract structured billing data from Hindi, English, or Hinglish text. "
        "Support Hindi fractions: aadha=0.5, pav/pao=0.25, sava=1.25, dedh=1.5, dhai=2.5.\n"
        "If multiple customers are mentioned in one utterance, return them in 'customers' array.\n"
        "Return ONLY valid JSON matching:\n"
        "{\n"
        '  "customers": [{\n'
        '    "customer_name": string or null,\n'
        '    "items": [{"product_name": string, "quantity": number, "unit": string, "unit_price": number or null, "subtotal": number or null}],\n'
        '    "total": number,\n'
        '    "amount_paid": number,\n'
        '    "amount_due": number,\n'
        '    "payment_status": "paid" | "unpaid" | "partial",\n'
        '    "needs_clarification": boolean,\n'
        '    "clarification_message": string or null\n'
        "  }]\n"
        "}\n"
        "RULES:\n"
        "1. NEVER invent or guess prices. Look up saved prices from the Shop Product Catalog below.\n"
        "2. If a product is not in the catalog and no price was spoken, set unit_price=null, subtotal=null, needs_clarification=true.\n"
        "3. Allowed units: kg, gram, litre, ml, piece, packet, dozen.\n"
        f"Shop Product Catalog:\n{catalog_str}\n"
        f"Known Customers: {customers_str}"
    )

    resp = client.chat.completions.create(
        model=settings.OPENAI_CHAT_MODEL,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": text},
        ],
        temperature=0.1,
    )
    raw = resp.choices[0].message.content or "{}"
    data: Dict[str, Any] = json.loads(raw)

    raw_customers = data.get("customers")
    if not raw_customers or not isinstance(raw_customers, list):
        raw_customers = [data]

    results: List[ExtractedData] = []
    warnings: List[str] = []

    for c_entry in raw_customers:
        cid, matched_cname, c_matches = _find_customer_matches(
            c_entry.get("customer_name"), text, customers
        )
        items: List[ExtractedItem] = []
        missing_prices: List[str] = []

        for raw_item in c_entry.get("items", []):
            pname = (raw_item.get("product_name") or "").strip()
            if not pname:
                continue
            matched_prod = _match_product(pname, products)
            qty = float(raw_item.get("quantity") or 1.0)
            unit = raw_item.get("unit") or (matched_prod.unit if matched_prod else "piece")
            uprice = raw_item.get("unit_price")
            sub = raw_item.get("subtotal")

            if uprice is None and matched_prod is not None:
                uprice = float(matched_prod.price)
            if uprice is not None and sub is None:
                sub = round(float(uprice) * qty, 2)
            if uprice is None:
                missing_prices.append(pname)

            items.append(
                ExtractedItem(
                    product_id=matched_prod.id if matched_prod else None,
                    product_name=matched_prod.name if matched_prod else pname,
                    quantity=qty,
                    unit=unit,
                    unit_price=float(uprice) if uprice is not None else None,
                    subtotal=float(sub) if sub is not None else None,
                )
            )

        total = round(sum((i.subtotal or 0.0) for i in items), 2)
        amount_paid = float(c_entry.get("amount_paid") or 0.0)
        payment_status = c_entry.get("payment_status") or "paid"
        if payment_status == "paid" and amount_paid == 0 and total > 0:
            amount_paid = total
        amount_due = round(max(0.0, total - amount_paid), 2)

        needs_clarification = bool(c_entry.get("needs_clarification")) or bool(missing_prices)
        clarification_msg = c_entry.get("clarification_message")
        if missing_prices:
            msg = f"Price missing for: {', '.join(missing_prices)}."
            clarification_msg = f"{clarification_msg} {msg}".strip() if clarification_msg else msg
            warnings.append("Missing product price detected; please confirm manually.")

        results.append(
            ExtractedData(
                customer_name=matched_cname,
                customer_id=cid,
                customer_matches=c_matches,
                items=items,
                total=total,
                amount_paid=amount_paid,
                amount_due=amount_due,
                payment_status=payment_status,
                needs_clarification=needs_clarification,
                clarification_message=clarification_msg,
            )
        )

    return results, None, warnings


def transcribe_audio_openai(file_path: str, language: Optional[str] = None) -> str:
    settings = get_settings()
    from openai import OpenAI

    client = OpenAI(api_key=settings.OPENAI_API_KEY)
    lang_hint = language.split("-")[0] if language else None

    with open(file_path, "rb") as audio_file:
        try:
            kwargs: Dict[str, Any] = {
                "model": settings.OPENAI_TRANSCRIBE_MODEL,
                "file": audio_file,
            }
            if lang_hint:
                kwargs["language"] = lang_hint
            transcript = client.audio.transcriptions.create(**kwargs)
            return transcript.text
        except Exception:
            audio_file.seek(0)
            kwargs_fb: Dict[str, Any] = {
                "model": settings.OPENAI_FALLBACK_TRANSCRIBE_MODEL,
                "file": audio_file,
            }
            if lang_hint:
                kwargs_fb["language"] = lang_hint
            transcript = client.audio.transcriptions.create(**kwargs_fb)
            return transcript.text
