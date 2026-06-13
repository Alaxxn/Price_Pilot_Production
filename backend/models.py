from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from backend.database import Base


class User(Base):
    __tablename__ = "users"

    id              = Column(Integer, primary_key=True, index=True)
    email           = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    created_at      = Column(DateTime, default=datetime.utcnow)

    listings = relationship("Listing", back_populates="owner")


class Listing(Base):
    __tablename__ = "listings"

    id      = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    item_name  = Column(String, nullable=False)
    category   = Column(String, nullable=True)
    condition  = Column(String, nullable=False)
    notes      = Column(Text, nullable=True)

    purchase_price   = Column(Float, nullable=True)
    avg_sold_price   = Column(Float, nullable=True)
    net_payout       = Column(Float, nullable=True)
    estimated_profit = Column(Float, nullable=True)
    actual_sale_price = Column(Float, nullable=True)

    gpt_response     = Column(Text, nullable=True)
    pricing_response = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)

    owner = relationship("User", back_populates="listings")
