import statistics
import requests
from backend import connect_ebay

LOW_PRICE_CONDITIONS = {"broken", "acceptable", "for parts"}

# Only the top N results by relevance position are used for pricing.
# eBay best match puts the actual item first — accessories drift to the bottom.
PRICING_TOP_N = 15

# eBay condition IDs for filtering search results by condition
CONDITION_EBAY_FILTER = {
    "new":        "conditionIds:{1000|1500}",
    "like new":   "conditionIds:{1500}",
    "very good":  "conditionIds:{4000}",
    "good":       "conditionIds:{3000|5000}",
    "acceptable": "conditionIds:{6000}",
    "for parts":  "conditionIds:{7000}",
}


def _do_search(query, headers, limit, condition=None):
    base_filter      = "buyingOptions:{FIXED_PRICE},itemLocationCountry:US"
    condition_filter = CONDITION_EBAY_FILTER.get((condition or "").lower())
    ebay_filter      = base_filter + "," + condition_filter if condition_filter else base_filter

    response = requests.get(
        "https://api.ebay.com/buy/browse/v1/item_summary/search",
        headers=headers,
        params={
            "q":      query,
            "filter": ebay_filter,
            "sort":   "bestMatch",
            "limit":  limit,
        },
    )
    response.raise_for_status()
    return response.json().get("itemSummaries", [])


def _fallback_queries(query):
    words   = query.split()
    shorter = []
    for n in range(len(words) - 1, 1, -1):
        shorter.append(" ".join(words[:n]))
    return shorter


def _pick_price_cluster(sorted_prices, condition):
    condition_lower = (condition or "").lower()
    want_cheap      = condition_lower in LOW_PRICE_CONDITIONS

    best_count   = 0
    best_cluster = sorted_prices
    best_median  = statistics.median(sorted_prices)

    for i, base_price in enumerate(sorted_prices):
        ceiling       = base_price * 1.5
        window        = [p for p in sorted_prices[i:] if p <= ceiling]
        count         = len(window)
        window_median = statistics.median(window)

        is_denser              = count > best_count
        is_same_prefer_higher  = count == best_count and not want_cheap and window_median > best_median
        is_same_prefer_lower   = count == best_count and want_cheap     and window_median < best_median

        if is_denser or is_same_prefer_higher or is_same_prefer_lower:
            best_count   = count
            best_cluster = window
            best_median  = window_median

    return best_cluster


def _confidence_label(sample_size):
    if sample_size >= 12: return "high"
    if sample_size >= 5:  return "medium"
    return "low"


def search_sold_listings(item_name, condition=None, limit=30):
    token   = connect_ebay.connect()
    headers = {
        "Authorization":           f"Bearer {token}",
        "Content-Type":            "application/json",
        "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
    }

    all_items  = []
    used_query = item_name

    for query in [item_name] + _fallback_queries(item_name):
        result = _do_search(query, headers, limit, condition=condition)
        if result:
            all_items  = result
            used_query = query
            break

    if not all_items:
        return {
            "item_name":         item_name,
            "search_query_used": item_name,
            "avg_sold_price":    None,
            "min_sold_price":    None,
            "max_sold_price":    None,
            "sample_size":       0,
            "price_confidence":  "low",
            "currency":          "USD",
            "listings":          [],
            "error":             "No listings found.",
        }

    listings = []
    for item in all_items:
        try:
            price = float(item["price"]["value"])
            listings.append({
                "title":     item.get("title"),
                "price":     price,
                "currency":  item["price"].get("currency", "USD"),
                "condition": item.get("condition"),
                "url":       item.get("itemWebUrl"),
            })
        except (KeyError, ValueError):
            continue

    if not listings:
        return {
            "item_name":         item_name,
            "search_query_used": used_query,
            "avg_sold_price":    None,
            "min_sold_price":    None,
            "max_sold_price":    None,
            "sample_size":       0,
            "price_confidence":  "low",
            "currency":          "USD",
            "listings":          [],
            "error":             "Could not parse prices from results.",
        }

    top_listings = listings[:PRICING_TOP_N]
    top_prices   = sorted(l["price"] for l in top_listings)
    cluster      = _pick_price_cluster(top_prices, condition)

    sample_size      = len(cluster)
    estimated_price  = round(statistics.median(cluster), 2)
    all_prices       = [l["price"] for l in listings]

    return {
        "item_name":         item_name,
        "search_query_used": used_query,
        "avg_sold_price":    estimated_price,
        "min_sold_price":    round(min(cluster), 2),
        "max_sold_price":    round(max(cluster), 2),
        "sample_size":       sample_size,
        "price_confidence":  _confidence_label(sample_size),
        "currency":          listings[0]["currency"],
        "listings":          listings,
        "all_prices":        all_prices,
        "cluster_min":       round(min(cluster), 2),
        "cluster_max":       round(max(cluster), 2),
    }
