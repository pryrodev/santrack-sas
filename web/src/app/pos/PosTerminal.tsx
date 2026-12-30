"use client";

import { useMemo, useState, useTransition, type KeyboardEvent } from "react";
import { Icon } from "@/components/Icon";
import { checkout, type CheckoutItem } from "@/lib/pos/actions";
import { quickAddCustomer } from "@/lib/customers/actions";

export type CatalogItem = {
  id: string;
  productId: string;
  baseUnitsPerSale: number;
  name: string;
  sku: string;
  barcode: string | null;
  category: string;
  price: number;
  status: "in" | "low" | "out";
  imageUrl: string | null;
  available: number;
};

const POS_STATUS: Record<CatalogItem["status"], { pill: string; icon: string; label: string }> = {
  in: { pill: "bg-surface-container text-primary", icon: "check_circle", label: "In Stock" },
  low: { pill: "border border-warning/20 bg-warning/10 text-warning-foreground", icon: "warning", label: "Low Stock" },
  out: { pill: "bg-surface-variant text-on-surface-variant", icon: "block", label: "Out of Stock" },
};

export type PosAccount = { id: string; name: string; kind: "bank" | "mobile" | "cash" };
export type PosCustomer = { id: string; name: string };
const kindIcon = (kind: PosAccount["kind"]) =>
  kind === "mobile" ? "smartphone" : kind === "cash" ? "payments" : "account_balance";

export function PosTerminal({
  catalog,
  currency,
  taxRate,
  accounts,
  customers,
  canPay,
}: {
  catalog: CatalogItem[];
  currency: string;
  taxRate: number;
  accounts: PosAccount[];
  customers: PosCustomer[];
  canPay: boolean;
}) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All Items");
  // Selected account id, or null = "Due" (unpaid). Staff can only place due orders.
  const [account, setAccount] = useState<string | null>(canPay ? accounts[0]?.id ?? null : null);
  const [customer, setCustomer] = useState<PosCustomer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ orderNumber: string; total: number; due: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const isDue = account === null;

  const byId = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);
  const categories = useMemo(
    () => ["All Items", ...Array.from(new Set(catalog.map((item) => item.category).filter((category) => category && category !== "—"))).sort((a, b) => a.localeCompare(b))],
    [catalog],
  );
  const visibleCatalog = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return catalog.filter((item) => {
      const matchesCategory = activeCategory === "All Items" || item.category === activeCategory;
      const matchesQuery = !normalized || [item.name, item.sku, item.barcode ?? "", item.category].some((value) => value.toLowerCase().includes(normalized));
      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, catalog, query]);
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2 }).format(n);

  const lines = Object.entries(cart)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => ({ item: byId.get(id)!, qty }))
    .filter((l) => l.item);

  const subtotal = lines.reduce((s, l) => s + l.item.price * l.qty, 0);
  const tax = Math.round(subtotal * (taxRate / 100) * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  const count = lines.reduce((s, l) => s + l.qty, 0);

  function add(item: CatalogItem) {
    if (item.status === "out" || item.available <= 0) return;
    setReceipt(null);
    setError(null);
    setCart((c) => ({ ...c, [item.id]: Math.min((c[item.id] ?? 0) + 1, Math.max(item.available, 1)) }));
  }
  function setQty(id: string, qty: number) {
    setCart((c) => {
      const next = { ...c };
      if (qty <= 0) delete next[id];
      else next[id] = Math.min(qty, byId.get(id)?.available ?? qty);
      return next;
    });
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    const scanned = query.trim().toLowerCase();
    if (!scanned) return;
    const exactMatch = catalog.find((item) =>
      [item.barcode, item.sku, item.name].some((value) => value?.trim().toLowerCase() === scanned),
    );
    if (exactMatch && exactMatch.status !== "out") {
      add(exactMatch);
      setQuery("");
    }
  }

  function complete() {
    setError(null);
    const items: CheckoutItem[] = lines.map((l) => ({
      productId: l.item.productId,
      quantity: l.qty * l.item.baseUnitsPerSale,
      unitPrice: l.item.price,
    }));
    startTransition(async () => {
      const res = await checkout(items, isDue ? null : account, customer?.id ?? null);
      if (res.ok) {
        setReceipt({ orderNumber: res.orderNumber, total: res.total, due: res.due });
        setCart({});
        setCustomer(null);
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <main className="flex min-h-0 flex-1 w-full flex-col overflow-hidden lg:flex-row">
      {/* Left: catalog */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border-b border-outline-variant lg:border-b-0 lg:border-r">
        <div className="z-10 space-y-sm border-b border-outline-variant bg-surface px-md py-sm shadow-xs md:px-lg">
          <div className="relative">
            <Icon name="search" size={18} className="absolute left-md top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              aria-label="Search products or scan a barcode"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleSearchKeyDown}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest py-sm pl-xl pr-md font-body-md text-body-md text-on-surface shadow-xs transition-all placeholder:text-on-surface-variant focus:border-transparent focus:outline-hidden focus:ring-2 focus:ring-primary"
              placeholder="Search products, SKU, or scan barcode"
              type="text"
            />
          </div>
          <div className="flex gap-xs overflow-x-auto hide-scrollbar">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={activeCategory === category}
                onClick={() => setActiveCategory(category)}
                className={`whitespace-nowrap rounded-full px-md py-xs font-label-md text-label-md transition-colors ${activeCategory === category ? "bg-primary text-on-primary shadow-xs" : "border border-outline-variant bg-surface-container text-on-surface-variant hover:bg-surface-container-high"}`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-surface-container-lowest p-md md:p-lg">
          {catalog.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-on-surface-variant gap-sm">
              <Icon name="inventory_2" size={48} className="text-outline-variant" />
              <p className="font-body-md text-body-md">No products to sell yet.</p>
            </div>
          ) : visibleCatalog.length === 0 ? (
            <div className="flex h-full min-h-40 flex-col items-center justify-center gap-sm text-center text-on-surface-variant">
              <Icon name="search_off" size={40} className="text-outline-variant" />
              <p className="font-body-md text-body-md font-medium text-on-surface">No matching products</p>
              <p className="font-body-sm text-body-sm">Try another name, SKU, barcode, or category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-sm pb-lg sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
              {visibleCatalog.map((p) => {
                const meta = POS_STATUS[p.status];
                const isOut = p.status === "out";
                const label = p.status === "low" ? `Low Stock (${p.available})` : meta.label;
                return (
                  <button
                    key={p.id}
                    onClick={() => add(p)}
                    disabled={isOut}
                    className={`group relative bg-surface border border-outline-variant rounded-lg overflow-hidden transition-shadow text-left ${isOut ? "opacity-75 cursor-not-allowed" : "hover:shadow-md cursor-pointer"}`}
                  >
                    <div className={`aspect-square bg-surface-container-low relative ${isOut ? "grayscale" : ""}`}>
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="w-full h-full object-cover mix-blend-multiply p-md" src={p.imageUrl} alt={p.name} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-outline-variant">
                          <Icon name="inventory_2" size={48} />
                        </div>
                      )}
                      <span className={`absolute top-xs right-xs px-sm py-xs rounded-full font-label-md text-label-md flex items-center gap-xs shadow-xs ${meta.pill}`}>
                        <Icon name={meta.icon} size={14} /> {label}
                      </span>
                    </div>
                    <div className="p-sm">
                      <h3 className="font-body-sm text-body-sm text-on-surface font-semibold truncate">{p.name}</h3>
                      <div className="flex justify-between items-center mt-xs">
                        <span className="font-label-md text-label-md text-on-surface-variant">SKU: {p.sku}</span>
                        <span className={`font-body-md text-body-md font-semibold ${isOut ? "text-on-surface-variant line-through" : "text-primary"}`}>
                          {fmt(p.price)}
                        </span>
                      </div>
                    </div>
                    {!isOut && (
                      <div className="absolute inset-0 bg-surface/80 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px] pointer-events-none">
                        <span className="bg-primary text-on-primary font-label-md text-label-md px-md py-sm rounded-full shadow-xs flex items-center gap-xs">
                          <Icon name="add_shopping_cart" size={16} /> Add to Cart
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: cart */}
      <div className="z-20 flex h-[54%] min-h-[320px] w-full shrink-0 flex-col bg-surface shadow-[0_-4px_24px_rgba(0,0,0,0.04)] lg:h-auto lg:w-[420px] lg:shadow-[-4px_0_24px_rgba(0,0,0,0.03)]">
        <div className="p-md border-b border-outline-variant flex justify-between items-center bg-surface-container-lowest">
          <h2 className="font-headline-lg text-headline-lg text-on-surface flex items-center gap-sm">
            <Icon name="shopping_cart" /> Current Order
          </h2>
          <span className="bg-surface-container px-sm py-xs rounded-sm text-on-surface-variant font-label-md text-label-md">
            {count} {count === 1 ? "item" : "items"}
          </span>
        </div>

        {/* Customer */}
        <div className="px-md py-sm border-b border-outline-variant bg-surface">
          <CustomerPicker customers={customers} value={customer} onChange={setCustomer} />
        </div>

        <div className="flex-1 overflow-y-auto p-md space-y-sm bg-surface">
          {receipt ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-sm p-md">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <Icon name="check_circle" size={32} className="text-primary" filled />
              </div>
              <p className="font-headline-lg text-headline-lg text-on-surface">
                {receipt.due ? "Due order placed" : "Sale complete"}
              </p>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Order <span className="font-mono">{receipt.orderNumber}</span> · {fmt(receipt.total)}
              </p>
              {receipt.due ? (
                <p className="font-label-md text-label-md text-tertiary flex items-center gap-1">
                  <Icon name="schedule" size={16} /> Marked as unpaid — inventory updated, payment still owed.
                </p>
              ) : (
                <p className="font-label-md text-label-md text-on-surface-variant">
                  Inventory, sales &amp; finance updated. Tap a product to start the next order.
                </p>
              )}
            </div>
          ) : lines.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-sm p-md">
              <div className="w-16 h-16 rounded-full bg-surface-container-low flex items-center justify-center">
                <Icon name="add_shopping_cart" size={28} className="text-on-surface-variant" />
              </div>
              <p className="font-body-md text-body-md text-on-surface font-semibold">Cart is empty</p>
              <p className="font-body-sm text-body-sm text-on-surface-variant max-w-[220px]">
                Tap a product to add it to the order.
              </p>
            </div>
          ) : (
            lines.map(({ item, qty }) => (
              <div key={item.id} className="flex gap-md p-sm hover:bg-surface-container-low rounded-lg transition-colors group">
                <div className="w-16 h-16 bg-surface-container-lowest rounded-sm border border-outline-variant overflow-hidden shrink-0 flex items-center justify-center">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="w-full h-full object-cover mix-blend-multiply" src={item.imageUrl} alt={item.name} />
                  ) : (
                    <Icon name="inventory_2" size={24} className="text-outline-variant" />
                  )}
                </div>
                <div className="flex-1 flex flex-col justify-between">
                  <div className="flex justify-between items-start">
                    <span className="font-body-sm text-body-sm text-on-surface font-semibold line-clamp-2">{item.name}</span>
                      <button type="button" aria-label={`Remove ${item.name}`} onClick={() => setQty(item.id, 0)} className="text-on-surface-variant transition-colors hover:text-error">
                      <Icon name="delete" size={18} />
                    </button>
                  </div>
                  <div className="flex justify-between items-center mt-xs">
                    <span className="font-body-sm text-body-sm text-primary font-semibold">{fmt(item.price)}</span>
                    <div className="flex items-center gap-2 bg-surface-container-lowest border border-outline-variant rounded-sm">
                      <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => setQty(item.id, qty - 1)} className="px-2 py-1 text-on-surface-variant transition-colors hover:bg-surface-container-low">
                        <Icon name="remove" size={14} />
                      </button>
                      <span className="font-label-md text-label-md w-4 text-center">{qty}</span>
                      <button type="button" aria-label={`Increase ${item.name} quantity`} disabled={qty >= item.available} onClick={() => setQty(item.id, qty + 1)} className="px-2 py-1 text-on-surface-variant transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40">
                        <Icon name="add" size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-md bg-surface-container-lowest border-t border-outline-variant space-y-md shadow-[0_-4px_16px_rgba(0,0,0,0.02)]">
          {error && (
            <div className="rounded-lg border border-error/30 bg-error-container/40 px-sm py-xs font-body-sm text-body-sm text-on-error-container">
              {error}
            </div>
          )}
          <div className="space-y-sm pt-sm">
            <div className="flex justify-between font-body-sm text-body-sm text-on-surface-variant">
              <span>Subtotal</span>
              <span>{fmt(subtotal)}</span>
            </div>
            <div className="flex justify-between font-body-sm text-body-sm text-on-surface-variant">
              <span>Tax ({taxRate}%)</span>
              <span>{fmt(tax)}</span>
            </div>
            <div className="flex justify-between font-headline-lg text-headline-lg text-on-surface pt-sm border-t border-surface-container">
              <span>Total</span>
              <span className="text-primary">{fmt(total)}</span>
            </div>
          </div>
          <div className="pt-sm space-y-sm">
            <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wide">
              {canPay ? "Receive payment into" : "Payment"}
            </p>
            {canPay ? (
              <>
                <div className="grid grid-cols-2 gap-sm sm:grid-cols-3">
                  {accounts.map((a) => (
                    <PayOption
                      key={a.id}
                      icon={kindIcon(a.kind)}
                      label={a.name}
                      active={account === a.id}
                      onClick={() => setAccount(a.id)}
                    />
                  ))}
                  <PayOption icon="schedule" label="Due" active={isDue} onClick={() => setAccount(null)} />
                </div>
                {accounts.length === 0 && (
                  <p className="font-body-sm text-body-sm text-tertiary flex items-start gap-1 px-1">
                    <Icon name="info" size={16} className="mt-0.5 shrink-0" />
                    No payment accounts yet. Add banks / mobile money in{" "}
                    <span className="font-medium">Finance → Cash &amp; Bank</span>, or place a Due order.
                  </p>
                )}
                {isDue && accounts.length > 0 && (
                  <p className="font-body-sm text-body-sm text-tertiary flex items-center gap-1 px-1">
                    <Icon name="info" size={16} /> Unpaid (due) order — no money counted until it&apos;s settled.
                  </p>
                )}
              </>
            ) : (
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-sm flex items-start gap-2">
                <Icon name="schedule" size={18} className="text-tertiary mt-0.5 shrink-0" />
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  This order is placed as <span className="font-semibold text-on-surface">Due</span>. A cashier or
                  accountant records the payment into an account.
                </p>
              </div>
            )}
            <button
              onClick={complete}
              disabled={lines.length === 0 || pending}
              className="w-full bg-primary hover:bg-primary/90 disabled:bg-primary/40 disabled:cursor-not-allowed text-on-primary font-headline-lg text-[18px] py-md rounded-lg shadow-xs transition-all transform active:scale-[0.98] flex items-center justify-center gap-sm mt-md"
            >
              {pending ? "Processing…" : isDue ? "Place Due Order" : "Complete Order"}
              {!pending && <Icon name="arrow_forward" />}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

function PayOption({
  icon,
  label,
  active,
  onClick,
}: {
  icon: string;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={
        active
          ? "bg-primary/10 border-2 border-primary py-sm px-1 rounded-lg flex flex-col items-center justify-center gap-xs transition-colors min-w-0"
          : "bg-surface border border-outline-variant py-sm px-1 rounded-lg flex flex-col items-center justify-center gap-xs hover:border-primary hover:bg-primary/5 transition-colors group min-w-0"
      }
    >
      <Icon name={icon} className={active ? "text-primary" : "text-on-surface-variant group-hover:text-primary transition-colors"} />
      <span className={`font-label-md text-label-md truncate max-w-full ${active ? "text-primary font-semibold" : "text-on-surface"}`}>{label}</span>
    </button>
  );
}

function CustomerPicker({
  customers,
  value,
  onChange,
}: {
  customers: PosCustomer[];
  value: PosCustomer | null;
  onChange: (c: PosCustomer | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = customers.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()));

  function pick(c: PosCustomer | null) {
    onChange(c);
    setOpen(false);
    setQuery("");
    setAdding(false);
  }
  function add() {
    setError(null);
    startTransition(async () => {
      const res = await quickAddCustomer(name, phone);
      if (res.ok) {
        pick(res.customer);
        setName("");
        setPhone("");
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-xs">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-sm rounded-lg border border-outline-variant px-sm py-xs text-left transition-colors hover:border-primary hover:bg-primary/5"
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant">
            <Icon name="person" size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-body-sm text-body-sm font-medium text-on-surface">{value ? value.name : "Walk-in customer"}</p>
            <p className="font-label-md text-label-md text-on-surface-variant">{value ? "Tap to change" : "Tap to attach a customer"}</p>
          </div>
          <Icon name="expand_more" size={18} className={`shrink-0 text-on-surface-variant transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {value && (
          <button
            type="button"
            aria-label="Remove customer from order"
            onClick={() => pick(null)}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-error-container/30 hover:text-error"
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 right-0 mt-1 z-40 bg-surface border border-outline-variant rounded-xl shadow-lg overflow-hidden">
            {adding ? (
              <div className="p-md space-y-sm">
                <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wide">New customer</p>
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 font-body-sm text-body-sm text-on-surface focus:ring-2 focus:ring-primary focus:border-transparent"
                />
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 font-body-sm text-body-sm text-on-surface focus:ring-2 focus:ring-primary focus:border-transparent"
                />
                {error && <p className="font-body-sm text-body-sm text-error">{error}</p>}
                <div className="flex gap-sm">
                  <button
                    type="button"
                    onClick={add}
                    disabled={pending || !name.trim()}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-primary text-on-primary font-label-md text-label-md hover:bg-primary/90 disabled:opacity-60 transition-colors"
                  >
                    <Icon name={pending ? "hourglass_empty" : "check"} size={16} /> {pending ? "Adding…" : "Add & select"}
                  </button>
                  <button type="button" onClick={() => setAdding(false)} className="px-3 py-2 rounded-lg border border-outline-variant text-on-surface font-label-md text-label-md hover:bg-surface-container-high transition-colors">
                    Back
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="p-sm border-b border-outline-variant">
                  <div className="flex items-center gap-sm px-sm py-1 rounded-lg border border-outline-variant">
                    <Icon name="search" size={16} className="text-on-surface-variant" />
                    <input
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search customers…"
                      className="w-full bg-transparent border-none outline-hidden font-body-sm text-body-sm text-on-surface focus:ring-0 py-1"
                    />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto">
                  <button type="button" onClick={() => pick(null)} className="w-full flex items-center gap-sm px-md py-sm hover:bg-surface-container-low transition-colors text-left">
                    <Icon name="person_outline" size={18} className="text-on-surface-variant" />
                    <span className="font-body-sm text-body-sm text-on-surface">Walk-in customer</span>
                  </button>
                  {filtered.map((c) => (
                    <button key={c.id} type="button" onClick={() => pick(c)} className="w-full flex items-center gap-sm px-md py-sm hover:bg-surface-container-low transition-colors text-left">
                      <div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 text-[11px] font-semibold">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-body-sm text-body-sm text-on-surface truncate">{c.name}</span>
                      {value?.id === c.id && <Icon name="check" size={16} className="text-primary ml-auto shrink-0" />}
                    </button>
                  ))}
                  {filtered.length === 0 && (
                    <p className="px-md py-sm font-body-sm text-body-sm text-on-surface-variant">No matches.</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => { setAdding(true); setError(null); setName(query); }}
                  className="w-full flex items-center gap-sm px-md py-sm border-t border-outline-variant text-primary hover:bg-primary/5 transition-colors font-label-md text-label-md"
                >
                  <Icon name="add" size={18} /> Add new customer
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
