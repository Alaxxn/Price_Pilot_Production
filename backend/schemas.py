from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: int
    email: str


class ListingOut(BaseModel):
    id: int
    item_name: str
    category: Optional[str]
    condition: str
    notes: Optional[str]
    purchase_price: Optional[float]
    avg_sold_price: Optional[float]
    net_payout: Optional[float]
    estimated_profit: Optional[float]
    actual_sale_price: Optional[float]
    created_at: datetime

    class Config:
        from_attributes = True
