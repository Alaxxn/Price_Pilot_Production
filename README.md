# Price Pilot

I built this as my senior project at Cal Poly. It's a profit calculator for eBay resellers. You take a photo of something, and it tells you what it's worth on eBay and how much you'd actually make after fees.

## What it does

Upload a photo of an item and it will:
- Identify what it is using GPT-4o vision
- Search eBay for current listings and find the real price range
- Break down your estimated profit after eBay fees and shipping

You can save items to your inventory and mark them as sold to track actual profits over time.

## How the pricing works

The pricing isn't just an average. I built a clustering algorithm that finds the densest price range in the search results. This filters out accessories, bundles, and random outliers that eBay returns when you search a generic item name. It takes the median of that cluster as the estimated price.

Shipping is estimated using USPS Priority Mail Zone 8 rates, which is worst case domestic (CA to NY), based on the item type.

## Stack

- FastAPI + PostgreSQL (Supabase)
- GPT-4o for image analysis
- eBay Browse API for live pricing
- React + Vite frontend
- JWT auth

## Running it locally

You'll need a Supabase project, an OpenAI API key, and an eBay developer account.

Create `backend/.env`:
```
GPT_KEY=your_openai_key
CLIENT_ID=your_ebay_client_id
CLIENT_SECRET=your_ebay_client_secret
SUPABASE_DB_URL=your_supabase_url
SECRET_KEY=any_random_string
```

Install and run:
```bash
npm install
npm run python-install

npm run server   # backend on port 8000
npm run dev      # frontend on port 5173
```

Open `http://localhost:5173`, register an account, and start scanning items.
# Price_Pilot_Production
# Price_Pilot_Production
