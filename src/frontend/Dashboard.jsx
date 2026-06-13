import { useState, useEffect, useRef } from "react";
import "./css/dashboard.css";

const CONDITIONS = ["new", "like new", "very good", "good", "acceptable", "for parts"];

const CATEGORIES = [
  "Electronics", "Video Games & Consoles", "Clothing & Accessories",
  "Collectibles", "Tools & Hardware", "Sports & Outdoors",
  "Home & Garden", "Toys & Hobbies", "Automotive", "Other",
];

// Maps our condition labels to eBay's condition IDs for pre-filling listings
const EBAY_CONDITION_IDS = {
  "new":        "1000",
  "like new":   "1500",
  "very good":  "4000",
  "good":       "5000",
  "acceptable": "6000",
  "for parts":  "7000",
};

const MAX_IMAGES = 6;
const API = "http://localhost:8000";

export function Dashboard({ authToken }) {
  const [images, setImages]         = useState([]);
  const [condition, setCondition]   = useState("good");
  const [conditionNotes, setCondNotes] = useState("");
  const [category, setCategory]     = useState("");
  const [hint, setHint]             = useState("");
  const [loading, setLoading]       = useState(false);
  const [result, setResult]         = useState(null);
  const [error, setError]           = useState(null);
  const fileRef = useRef();

  function addImages(files) {
    const allowed = { "image/jpeg": 1, "image/png": 1, "image/webp": 1, "image/gif": 1 };
    const incoming = Array.from(files).filter(f => allowed[f.type]);
    setImages(prev => {
      const slots = MAX_IMAGES - prev.length;
      const added = incoming.slice(0, slots).map(f => ({
        file: f,
        preview: URL.createObjectURL(f),
      }));
      return [...prev, ...added];
    });
    setResult(null);
    setError(null);
  }

  function removeImage(i) {
    setImages(prev => prev.filter((_, idx) => idx !== i));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (images.length === 0) { setError("Add at least one image."); return; }
    setLoading(true);
    setError(null);
    setResult(null);

    const notes = [conditionNotes, hint].filter(Boolean).join(" | ");
    const form = new FormData();
    images.forEach(img => form.append("images", img.file));
    form.append("condition", condition);
    if (notes) form.append("notes", notes);

    try {
      const res = await fetch(`${API}/api/listing/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Request failed");
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setImages([]);
    setCondition("good");
    setCondNotes("");
    setCategory("");
    setHint("");
    setResult(null);
    setError(null);
  }

  return (
    <div className="dashboard-page">
      <h2 className="dashboard-heading">Analyze Item</h2>

      {!result ? (
        <form onSubmit={handleSubmit} className="dashboard-form">

          {/* Image upload */}
          <label className="form-label">
            Photos <span className="form-label-optional">(up to {MAX_IMAGES})</span>
          </label>
          {images.length === 0 ? (
            <div
              className="upload-zone"
              onClick={() => fileRef.current.click()}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); addImages(e.dataTransfer.files); }}
            >
              <span className="upload-zone-plus">+</span>
              <p>Drop photos here or tap to browse</p>
            </div>
          ) : (
            <div className="image-grid">
              {images.map((img, i) => (
                <div key={i} className="image-slot filled">
                  <img src={img.preview} alt={`item ${i + 1}`} />
                  <button
                    type="button"
                    className="remove-image"
                    onClick={() => removeImage(i)}
                  >×</button>
                </div>
              ))}
              {images.length < MAX_IMAGES && (
                <div
                  className="image-slot empty"
                  onClick={() => fileRef.current.click()}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); addImages(e.dataTransfer.files); }}
                >
                  <span>+</span>
                </div>
              )}
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            style={{ display: "none" }}
            onChange={e => addImages(e.target.files)}
          />

          {/* Condition — 6-level eBay scale */}
          <label className="form-label">Your condition estimate</label>
          <p className="form-hint">The AI will also assess condition from your photos</p>
          <div className="condition-pills">
            {CONDITIONS.map(c => (
              <button
                key={c}
                type="button"
                className={`condition-pill${condition === c ? " active" : ""}`}
                onClick={() => setCondition(c)}
              >
                {c}
              </button>
            ))}
          </div>

          <label className="form-label">Describe the condition</label>
          <textarea
            className="form-textarea"
            rows={2}
            placeholder="e.g. Minor scratches on top, all ports working, includes original box"
            value={conditionNotes}
            onChange={e => setCondNotes(e.target.value)}
          />

          <label className="form-label">
            Category <span className="form-label-optional">(optional)</span>
          </label>
          <select className="form-select" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">— Select a category —</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>

          <label className="form-label">
            Known name or detail <span className="form-label-optional">(optional)</span>
          </label>
          <input
            className="form-input"
            type="text"
            placeholder='e.g. "Garmin Fenix 6 Pro" or "silver, size M"'
            value={hint}
            onChange={e => setHint(e.target.value)}
          />

          {error && <p className="form-error">{error}</p>}

          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? "Analyzing…" : "Analyze Item"}
          </button>
        </form>
      ) : (
        <Results
          result={result}
          condition={condition}
          onReset={reset}
          authToken={authToken}
        />
      )}
    </div>
  );
}

// ─── Results ──────────────────────────────────────────────────────────────────

function Results({ result, condition, onReset, authToken }) {
  const { item, pricing, fees } = result;
  const [action, setAction]         = useState("idle");
  const [purchasePrice, setPurchase] = useState("");
  const [saveError, setSaveError]   = useState(null);
  const [saved, setSaved]           = useState(false);

  // Check if GPT's visual condition assessment matches what the user selected
  const aiGrade       = item.condition_grade;
  const gradeMatches  = !aiGrade || aiGrade === condition;

  async function handleSave() {
    setSaveError(null);
    const price = purchasePrice ? parseFloat(purchasePrice) : null;
    const estimated_profit = (price != null && fees?.net_payout != null)
      ? Math.round((fees.net_payout - price) * 100) / 100
      : null;

    const res = await fetch(`${API}/api/listing/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        item_name: item.item_name,
        category: item.category,
        condition,
        purchase_price: price,
        avg_sold_price: pricing.avg_sold_price ?? null,
        net_payout: fees?.net_payout ?? null,
        estimated_profit,
        gpt_response: item,
        pricing_response: pricing,
      }),
    });
    if (res.ok) {
      setSaved(true);
    } else {
      const d = await res.json();
      setSaveError(d.detail || "Failed to save.");
    }
  }

  const ebayConditionId = EBAY_CONDITION_IDS[condition] || "3000";
  const ebayParams = new URLSearchParams({ title: item.item_name, condition: ebayConditionId });
  if (pricing.avg_sold_price) ebayParams.set("price", pricing.avg_sold_price);
  const ebayListingUrl = `https://www.ebay.com/sl/sell?${ebayParams.toString()}`;

  return (
    <div className="results">

      {/* Item card — includes AI condition grade */}
      <div className="result-card">
        <p className="result-card-label">Identified Item</p>
        <p className="item-name">{item.item_name}</p>
        <div className="item-tags">
          {item.brand    && <span className="item-tag">{item.brand}</span>}
          {item.category && <span className="item-tag">{item.category}</span>}
          <span className={`item-tag confidence-${item.confidence}`}>
            {item.confidence} confidence
          </span>
        </div>

        {/* AI vs user condition comparison */}
        {aiGrade && (
          <div className="ai-condition-row">
            <span className="ai-condition-label">AI assessed:</span>
            <span className="ai-condition-value">{aiGrade}</span>
            {!gradeMatches && (
              <span className="ai-condition-note">· you selected {condition}</span>
            )}
          </div>
        )}

        {item.condition_notes && (
          <p className="condition-notes">{item.condition_notes}</p>
        )}
      </div>

      {/* Pricing card */}
      <div className="result-card">
        <p className="result-card-label">
          eBay Pricing &nbsp;·&nbsp; {pricing.sample_size} listings &nbsp;·&nbsp;
          <span className={`confidence-badge confidence-${pricing.price_confidence || "low"}`}>
            {pricing.price_confidence || "low"} confidence
          </span>
        </p>
        {pricing.avg_sold_price ? (
          <div className="price-row">
            <div className="stat">
              <span className="stat-label">Avg</span>
              <span className="stat-value big">${pricing.avg_sold_price}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Low</span>
              <span className="stat-value">${pricing.min_sold_price}</span>
            </div>
            <div className="stat">
              <span className="stat-label">High</span>
              <span className="stat-value">${pricing.max_sold_price}</span>
            </div>
          </div>
        ) : (
          <p className="no-data">{pricing.error || "No listings found."}</p>
        )}
      </div>

      {/* Price distribution — feature 4 */}
      {pricing.all_prices?.length > 0 && (
        <PriceDistribution
          allPrices={pricing.all_prices}
          clusterMin={pricing.cluster_min}
          clusterMax={pricing.cluster_max}
          median={pricing.avg_sold_price}
        />
      )}

      {/* Fee breakdown */}
      {fees && (
        <div className="result-card">
          <p className="result-card-label">Fee Breakdown (at avg price)</p>
          <div className="fee-list">
            <div className="fee-row">
              <span className="label">Sale price</span>
              <span className="value">${fees.sale_price}</span>
            </div>
            <div className="fee-row">
              <span className="label">eBay final value fee</span>
              <span className="value">-${fees.ebay_final_value_fee}</span>
            </div>
            <div className="fee-row">
              <span className="label">Payment processing</span>
              <span className="value">-${fees.payment_processing_fee}</span>
            </div>
            <div className="fee-row">
              <span className="label">Shipping estimate</span>
              <span className="value">-${fees.shipping_estimate}</span>
            </div>
            <div className="fee-row">
              <span className="label bold">Net payout</span>
              <span className="value bold">${fees.net_payout}</span>
            </div>
          </div>
        </div>
      )}

      {/* Sample listings */}
      {pricing.listings?.length > 0 && (
        <div className="result-card">
          <p className="result-card-label">Sample Listings</p>
          <div className="listing-list">
            {pricing.listings.slice(0, 5).map((l, i) => (
              <a key={i} href={l.url} target="_blank" rel="noreferrer" className="listing-link">
                <span className="listing-title">{l.title}</span>
                <span className="listing-price">${l.price}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Action panel */}
      {action === "idle" && (
        <div className="action-panel">
          <div className="action-buttons">
            <button className="action-btn pick-up" onClick={() => setAction("saving")}>
              I'm picking this up
            </button>
            <button className="action-btn list-ebay" onClick={() => setAction("listing")}>
              List on eBay
            </button>
          </div>
        </div>
      )}

      {/* Save to history */}
      {action === "saving" && !saved && (
        <div className="result-card action-card">
          <p className="result-card-label">Save to Inventory</p>
          <label className="form-label">What did you pay?</label>
          <div className="price-input-wrap">
            <span className="price-input-dollar">$</span>
            <input
              className="form-input price-input"
              type="number" min="0" step="0.01" placeholder="0.00"
              value={purchasePrice}
              onChange={e => setPurchase(e.target.value)}
            />
          </div>
          {purchasePrice && fees && (
            <div className="profit-preview">
              Estimated profit:{" "}
              <strong className={fees.net_payout - parseFloat(purchasePrice) >= 0 ? "profit-positive" : "profit-negative"}>
                ${Math.round((fees.net_payout - parseFloat(purchasePrice)) * 100) / 100}
              </strong>
            </div>
          )}
          {saveError && <p className="form-error">{saveError}</p>}
          <div className="action-buttons">
            <button className="submit-btn" onClick={handleSave}>Save to History</button>
            <button className="reset-btn" onClick={() => setAction("idle")}>Back</button>
          </div>
        </div>
      )}

      {saved && (
        <div className="result-card action-card saved-confirm">
          <p>✓ Saved to your inventory!</p>
          <button className="action-btn list-ebay" onClick={() => setAction("listing")}>
            List it on eBay too →
          </button>
        </div>
      )}

      {/* eBay listing draft */}
      {action === "listing" && (
        <div className="result-card action-card">
          <p className="result-card-label">eBay Listing Draft</p>
          <div className="listing-draft">
            <div className="draft-field">
              <span className="draft-label">Title</span>
              <span className="draft-value">{item.item_name}</span>
            </div>
            <div className="draft-field">
              <span className="draft-label">Condition</span>
              <span className="draft-value" style={{ textTransform: "capitalize" }}>{condition}</span>
            </div>
            {pricing.avg_sold_price && (
              <div className="draft-field">
                <span className="draft-label">Suggested price</span>
                <span className="draft-value">${pricing.avg_sold_price}</span>
              </div>
            )}
            {item.suggested_description && (
              <div className="draft-field column">
                <span className="draft-label">Description</span>
                <span className="draft-value description">{item.suggested_description}</span>
              </div>
            )}
          </div>
          <div className="action-buttons" style={{ marginTop: "1rem" }}>
            <a
              href={ebayListingUrl}
              target="_blank"
              rel="noreferrer"
              className="action-btn list-ebay"
              style={{ textDecoration: "none", textAlign: "center" }}
            >
              Open eBay to List →
            </a>
            <button className="reset-btn" onClick={() => setAction("idle")}>Back</button>
          </div>
        </div>
      )}

      <button className="reset-btn" style={{ marginTop: "0.5rem" }} onClick={onReset}>
        Analyze Another Item
      </button>
    </div>
  );
}

// ─── Feature 4: Price distribution dot plot ───────────────────────────────────

function PriceDistribution({ allPrices, clusterMin, clusterMax, median }) {
  const minPrice = Math.min(...allPrices);
  const maxPrice = Math.max(...allPrices);
  const priceRange = maxPrice - minPrice;

  function getLeftPercent(price) {
    if (priceRange === 0) return 50;
    return ((price - minPrice) / priceRange) * 100;
  }

  function isInCluster(price) {
    return price >= clusterMin && price <= clusterMax;
  }

  return (
    <div className="result-card">
      <p className="result-card-label">Price Distribution</p>
      <div className="distribution-track">
        <div
          className="cluster-highlight"
          style={{
            left:  `${getLeftPercent(clusterMin)}%`,
            width: `${getLeftPercent(clusterMax) - getLeftPercent(clusterMin)}%`,
          }}
        />
        {allPrices.map((price, i) => (
          <div
            key={i}
            className={`price-dot ${isInCluster(price) ? "dot-in" : "dot-out"}`}
            style={{ left: `${getLeftPercent(price)}%` }}
            title={`$${price}`}
          />
        ))}
        {median && (
          <div
            className="median-line"
            style={{ left: `${getLeftPercent(median)}%` }}
            title={`Median $${median}`}
          />
        )}
      </div>
      <div className="distribution-labels">
        <span>${minPrice.toFixed(0)}</span>
        {median && <span className="median-label">median ${median}</span>}
        <span>${maxPrice.toFixed(0)}</span>
      </div>
    </div>
  );
}

