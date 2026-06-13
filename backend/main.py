from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Query, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from sqlalchemy.orm import Session
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
import json
import os

from backend import ebay_endpoints, gpt, models, schemas
from backend.database import engine, get_db
from backend.auth import (
    hash_password, verify_password, create_access_token, get_current_user
)

limiter = Limiter(key_func=get_remote_address)
app = FastAPI()
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

CATEGORY_WEIGHT_LBS = {
    "video games & consoles": 0.4,
    "electronics":            2.0,
    "clothing & accessories": 0.75,
    "collectibles":           1.0,
    "tools & hardware":       3.5,
    "sports & outdoors":      2.5,
    "home & garden":          3.0,
    "toys & hobbies":         1.5,
    "automotive":             5.0,
    "other":                  2.0,
}

ITEM_NAME_WEIGHT_KEYWORDS = [
    ("television",     25.0),
    ("tv ",            25.0),
    ("monitor",        12.0),
    ("macbook",         4.5),
    ("laptop",          5.5),
    ("ipad",            1.5),
    ("tablet",          1.5),
    ("iphone",          0.4),
    ("phone",           0.4),
    ("playstation",     5.0),
    ("xbox",            5.0),
    ("nintendo switch", 1.0),
    ("console",         5.0),
    ("camera",          1.5),
    ("keyboard",        2.0),
    ("headphones",      1.0),
    ("airpods",         0.3),
    ("watch",           0.3),
    ("textbook",        3.0),
    ("book",            1.5),
]

EBAY_FINAL_VALUE_FEE_RATE   = 0.1325
PAYMENT_PROCESSING_FEE_RATE = 0.03
PAYMENT_PROCESSING_FLAT     = 0.30

def estimate_weight_lbs(item_name, category):
    item_lower = (item_name or "").lower()
    for keyword, weight in ITEM_NAME_WEIGHT_KEYWORDS:
        if keyword in item_lower:
            return weight

    category_lower = (category or "").lower()
    for cat_key, weight in CATEGORY_WEIGHT_LBS.items():
        if cat_key in category_lower:
            return weight

    return 2.0


def estimate_shipping_cost(weight_lbs):
    # USPS Priority Mail Zone 8 (CA to NY) — worst case domestic
    if weight_lbs <= 0.5:  return 9.50
    if weight_lbs <= 1.0:  return 12.00
    if weight_lbs <= 2.0:  return 14.50
    if weight_lbs <= 3.0:  return 17.00
    if weight_lbs <= 5.0:  return 22.50
    if weight_lbs <= 10.0: return 35.00
    if weight_lbs <= 20.0: return 55.00
    return 75.00


def calculate_fees(sale_price, shipping_cost):
    ebay_fee     = round(sale_price * EBAY_FINAL_VALUE_FEE_RATE, 2)
    payment_fee  = round((sale_price * PAYMENT_PROCESSING_FEE_RATE) + PAYMENT_PROCESSING_FLAT, 2)
    total_fees   = round(ebay_fee + payment_fee + shipping_cost, 2)
    net_payout   = round(sale_price - total_fees, 2)
    return {
        "sale_price":             round(sale_price, 2),
        "ebay_final_value_fee":   ebay_fee,
        "payment_processing_fee": payment_fee,
        "shipping_estimate":      round(shipping_cost, 2),
        "total_fees":             total_fees,
        "net_payout":             net_payout,
    }


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/auth/register", response_model=schemas.TokenResponse)
def register(body: schemas.RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(models.User.email == body.email).first()
    if existing:
        raise HTTPException(status_code=409, detail="Email already registered")
    user = models.User(
        email=body.email,
        hashed_password=hash_password(body.password)
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email)
    return {"access_token": token, "token_type": "bearer", "user_id": user.id, "email": user.email}


@app.post("/api/auth/login", response_model=schemas.TokenResponse)
def login(body: schemas.LoginRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == body.email).first()
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user.id, user.email)
    return {"access_token": token, "token_type": "bearer", "user_id": user.id, "email": user.email}


@app.get("/api/auth/me")
def me(current_user: models.User = Depends(get_current_user)):
    return {"user_id": current_user.id, "email": current_user.email}


@app.post("/api/listing/analyze")
@limiter.limit("10/minute")
async def analyze_listing(
    request: Request,
    images: List[UploadFile] = File(...),
    condition: str = Form(...),
    purchase_price: Optional[float] = Form(default=None),
    notes: Optional[str] = Form(default=None),
    current_user: models.User = Depends(get_current_user),
):
    allowed_types = {"image/jpeg", "image/png", "image/webp", "image/gif"}

    if len(images) > 6:
        raise HTTPException(status_code=400, detail="Maximum 6 images allowed.")

    image_data = []
    for img in images:
        if img.content_type not in allowed_types:
            raise HTTPException(status_code=400, detail=f"Unsupported image type: {img.content_type}")
        image_data.append((await img.read(), img.content_type))

    try:
        item_data = gpt.analyze_item(images=image_data, notes=notes or "")
    except ValueError as e:
        raise HTTPException(status_code=422, detail=f"Image analysis failed: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"GPT service error: {str(e)}")

    search_term = item_data.get("search_query") or item_data["item_name"]
    try:
        pricing_data = ebay_endpoints.search_sold_listings(item_name=search_term, condition=condition)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"eBay search failed: {str(e)}")

    avg_price = pricing_data.get("avg_sold_price")

    if avg_price:
        item_weight  = estimate_weight_lbs(item_data.get("item_name", ""), item_data.get("category", ""))
        shipping     = estimate_shipping_cost(item_weight)
        fees         = calculate_fees(avg_price, shipping)
        fees["estimated_weight_lbs"] = item_weight
        estimated_profit = round(fees["net_payout"] - purchase_price, 2) if purchase_price is not None else None
    else:
        fees             = None
        estimated_profit = None

    return {
        "item":             item_data,
        "pricing":          pricing_data,
        "fees":             fees,
        "purchase_price":   purchase_price,
        "estimated_profit": estimated_profit,
    }


@app.get("/api/listing/fees")
def listing_fees(
    sale_price: float = Query(..., gt=0),
    item_name:  str   = Query(default=""),
    category:   str   = Query(default=""),
):
    item_weight = estimate_weight_lbs(item_name, category)
    shipping    = estimate_shipping_cost(item_weight)
    result      = calculate_fees(sale_price, shipping)
    result["estimated_weight_lbs"] = item_weight
    return result


class SaveListingRequest(BaseModel):
    item_name:        str
    category:         Optional[str]   = None
    condition:        str
    notes:            Optional[str]   = None
    purchase_price:   Optional[float] = Field(default=None, ge=0)
    avg_sold_price:   Optional[float] = None
    net_payout:       Optional[float] = None
    estimated_profit: Optional[float] = None
    gpt_response:     Optional[dict]  = None
    pricing_response: Optional[dict]  = None


@app.post("/api/listing/save", response_model=schemas.ListingOut)
def save_listing(
    body: SaveListingRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    listing = models.Listing(
        user_id          = current_user.id,
        item_name        = body.item_name,
        category         = body.category,
        condition        = body.condition,
        notes            = body.notes,
        purchase_price   = body.purchase_price,
        avg_sold_price   = body.avg_sold_price,
        net_payout       = body.net_payout,
        estimated_profit = body.estimated_profit,
        gpt_response     = json.dumps(body.gpt_response)     if body.gpt_response     else None,
        pricing_response = json.dumps(body.pricing_response) if body.pricing_response else None,
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)
    return listing


@app.get("/api/listing/history")
def listing_history(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    listings = (
        db.query(models.Listing)
        .filter(models.Listing.user_id == current_user.id)
        .order_by(models.Listing.created_at.desc())
        .all()
    )

    profits    = [l.estimated_profit for l in listings if l.estimated_profit is not None]
    avg_profit = round(sum(profits) / len(profits), 2) if profits else None
    best_flip  = max(profits) if profits else None

    return {
        "stats": {
            "total_analyzed": len(listings),
            "avg_profit":     avg_profit,
            "best_flip":      best_flip,
        },
        "listings": [schemas.ListingOut.model_validate(l) for l in listings]
    }


@app.patch("/api/listing/{listing_id}/sale")
def mark_sold(
    listing_id:   int,
    actual_price: float = Query(..., gt=0),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    listing = db.query(models.Listing).filter(
        models.Listing.id      == listing_id,
        models.Listing.user_id == current_user.id,
    ).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    listing.actual_sale_price = actual_price
    db.commit()
    db.refresh(listing)
    return schemas.ListingOut.model_validate(listing)


@app.delete("/api/listing/{listing_id}")
def delete_listing(
    listing_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    listing = db.query(models.Listing).filter(
        models.Listing.id      == listing_id,
        models.Listing.user_id == current_user.id,
    ).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    db.delete(listing)
    db.commit()
    return {"status": "deleted"}


