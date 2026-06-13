import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ValidRoutes } from "./ValidRoutes";
import "./css/history.css";

const API = "http://localhost:8000";

export function HistoryPage({ authToken }) {
  const token = authToken;
  const [inventory, setInventory]           = useState([]);
  const [stats, setStats]                   = useState(null);
  const [activeTab, setActiveTab]           = useState("inventory");
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [loading, setLoading]               = useState(true);
  const [error, setError]                   = useState(null);

  useEffect(() => {
    fetchInventory().finally(() => setLoading(false));
  }, []);

  async function fetchInventory() {
    try {
      const res = await fetch(`${API}/api/listing/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to load inventory");
      const data = await res.json();
      setInventory(data.listings || []);
      setStats(data.stats);
    } catch (err) {
      setError(err.message);
    }
  }

  function handleSaleRecorded(updated) {
    setInventory(prev => prev.map(l => l.id === updated.id ? updated : l));
  }

  function handleDelete(id) {
    setInventory(prev => prev.filter(l => l.id !== id));
  }

  const allCategories = [...new Set(inventory.map(l => l.category).filter(Boolean))].sort();

  const filteredInventory = categoryFilter
    ? inventory.filter(l => l.category === categoryFilter)
    : inventory;

  const localSales   = filteredInventory.filter(l => l.actual_sale_price != null);
  const localRevenue = inventory
    .filter(l => l.actual_sale_price != null)
    .reduce((sum, l) => sum + l.actual_sale_price, 0);
  const totalRevenue = Math.round(localRevenue * 100) / 100;

  if (loading) return <div className="history-page"><p className="loading-text">Loading…</p></div>;
  if (error)   return <div className="history-page"><p className="error-text">{error}</p></div>;

  return (
    <div className="history-page">

      <div className="history-header">
        <h2 className="history-heading">Sales Dashboard</h2>
      </div>

      <div className="stats-bar">
        <div className="stat-card">
          <p className="stat-card-label">Items Analyzed</p>
          <p className="stat-card-value neutral">{inventory.length}</p>
        </div>
        <div className="stat-card">
          <p className="stat-card-label">Sales</p>
          <p className="stat-card-value neutral">{localSales.length}</p>
        </div>
        <div className="stat-card">
          <p className="stat-card-label">Revenue</p>
          <p className="stat-card-value positive">
            {totalRevenue > 0 ? `$${totalRevenue}` : "—"}
          </p>
        </div>
        <div className="stat-card">
          <p className="stat-card-label">Best Flip</p>
          <p className="stat-card-value positive">
            {stats?.best_flip != null ? `$${stats.best_flip}` : "—"}
          </p>
        </div>
      </div>

      {allCategories.length > 0 && (
        <div className="category-filter">
          <button
            className={`category-pill${categoryFilter == null ? " active" : ""}`}
            onClick={() => setCategoryFilter(null)}
          >
            All
          </button>
          {allCategories.map(cat => (
            <button
              key={cat}
              className={`category-pill${categoryFilter === cat ? " active" : ""}`}
              onClick={() => setCategoryFilter(categoryFilter === cat ? null : cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      <div className="tab-bar">
        <button
          className={`tab-btn${activeTab === "inventory" ? " active" : ""}`}
          onClick={() => setActiveTab("inventory")}
        >
          Inventory
          <span className="tab-count">{filteredInventory.length}</span>
        </button>
        <button
          className={`tab-btn${activeTab === "sales" ? " active" : ""}`}
          onClick={() => setActiveTab("sales")}
        >
          Sales
          <span className="tab-count">{localSales.length}</span>
        </button>
      </div>

      {activeTab === "inventory" && (
        <>
          {filteredInventory.length === 0 ? (
            <div className="history-empty">
              <p>No items saved yet.</p>
              <Link to={ValidRoutes.UPLOAD}>Analyze your first item →</Link>
            </div>
          ) : (
            filteredInventory.map(l => (
              <InventoryRow
                key={l.id}
                listing={l}
                token={token}
                onDelete={() => handleDelete(l.id)}
                onSaleRecorded={handleSaleRecorded}
              />
            ))
          )}
        </>
      )}

      {activeTab === "sales" && (
        <div className="sales-tab">
          {localSales.length > 0 ? (
            <div className="sales-section">
              <p className="sales-section-label">Recorded Sales</p>
              {localSales.map(l => (
                <LocalSaleRow key={l.id} listing={l} />
              ))}
            </div>
          ) : (
            <div className="history-empty">
              <p>No sales recorded yet.</p>
              <p>Mark an inventory item as sold to track it here.</p>
            </div>
          )}
        </div>
      )}

    </div>
  );
}

function InventoryRow({ listing, token, onDelete, onSaleRecorded }) {
  const [showSoldInput, setShowSoldInput] = useState(false);
  const [soldPrice, setSoldPrice]         = useState("");
  const [saving, setSaving]               = useState(false);
  const [saveError, setSaveError]         = useState(null);

  const l = listing;
  const alreadySold = l.actual_sale_price != null;

  let priceDelta = null;
  if (alreadySold && l.avg_sold_price != null) {
    priceDelta = Math.round((l.actual_sale_price - l.avg_sold_price) * 100) / 100;
  }

  async function submitSoldPrice() {
    const price = parseFloat(soldPrice);
    if (!price || price <= 0) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(
        `${API}/api/listing/${l.id}/sale?actual_price=${price}`,
        { method: "PATCH", headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.detail || "Failed to save");
      }
      onSaleRecorded(await res.json());
      setShowSoldInput(false);
      setSoldPrice("");
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="listing-row">
      <div className="listing-row-top">
        <div className="listing-row-info">
          {l.category && <span className="listing-category-badge">{l.category}</span>}
          <p className="listing-row-name">{l.item_name}</p>
          <p className="listing-row-meta">
            {l.condition} · {new Date(l.created_at).toLocaleDateString()}
            {l.purchase_price != null && ` · Paid $${l.purchase_price}`}
          </p>
          {alreadySold && (
            <p className="listing-row-sold">
              Est. ${l.avg_sold_price} · Sold ${l.actual_sale_price}
              {priceDelta != null && (
                <span className={priceDelta >= 0 ? "sale-delta-positive" : "sale-delta-negative"}>
                  {" "}· {priceDelta >= 0 ? "+" : ""}${priceDelta}
                </span>
              )}
            </p>
          )}
        </div>

        <div className="listing-row-right">
          <div className="listing-row-numbers">
            {l.net_payout != null && (
              <span className="listing-row-payout">${l.net_payout} payout</span>
            )}
            {l.estimated_profit != null && (
              <span className={`listing-row-profit ${l.estimated_profit >= 0 ? "positive" : "negative"}`}>
                {l.estimated_profit >= 0 ? "+" : ""}${l.estimated_profit}
              </span>
            )}
          </div>
          <div className="listing-row-actions">
            {!alreadySold && !showSoldInput && (
              <button className="sold-btn" onClick={() => setShowSoldInput(true)}>Mark Sold</button>
            )}
            {alreadySold && <span className="sold-badge">Sold</span>}
            <button className="delete-btn" onClick={() => onDelete(l.id)}>Delete</button>
          </div>
        </div>
      </div>

      {showSoldInput && (
        <div className="sold-input-row">
          <span className="sold-input-label">What did it sell for?</span>
          <div className="sold-input-wrap">
            <span className="price-input-dollar">$</span>
            <input
              className="form-input sold-price-input"
              type="number" min="0" step="0.01" placeholder="0.00"
              value={soldPrice}
              onChange={e => setSoldPrice(e.target.value)}
              autoFocus
            />
          </div>
          {saveError && <p className="form-error">{saveError}</p>}
          <div className="sold-input-buttons">
            <button className="submit-btn sold-submit-btn" onClick={submitSoldPrice} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
            <button className="reset-btn" onClick={() => { setShowSoldInput(false); setSaveError(null); }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LocalSaleRow({ listing }) {
  const l = listing;
  const profit = l.purchase_price != null
    ? Math.round((l.actual_sale_price - l.purchase_price) * 100) / 100
    : null;

  return (
    <div className="sale-row">
      <div className="sale-row-info">
        {l.category && <span className="listing-category-badge">{l.category}</span>}
        <p className="sale-row-title">{l.item_name}</p>
        <p className="sale-row-meta">
          {l.condition} · {new Date(l.created_at).toLocaleDateString()}
          {l.purchase_price != null && ` · Paid $${l.purchase_price}`}
        </p>
      </div>
      <div className="sale-row-price">
        <span className="sale-price">${l.actual_sale_price}</span>
        {profit != null && (
          <span className={`sale-profit ${profit >= 0 ? "positive" : "negative"}`}>
            {profit >= 0 ? "+" : ""}${profit} profit
          </span>
        )}
      </div>
    </div>
  );
}
