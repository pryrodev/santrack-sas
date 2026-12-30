import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StatCards, type StatCardData } from "@/components/StatCards";
import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { DeleteButton } from "@/components/DeleteButton";
import { getActiveOrg } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { getWarehousesWithStats, money, compactMoney } from "@/lib/data";
import { createWarehouse, deleteWarehouse } from "@/lib/warehouses/actions";

export const metadata = { title: "Locations — SANTRACK" };

export default async function LocationsPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  const locations = org ? await getWarehousesWithStats(org.orgId) : [];
  const currency = org?.currency ?? "USD";
  const totalValue = locations.reduce((sum, location) => sum + location.value, 0);
  const totalUnits = locations.reduce((sum, location) => sum + location.items, 0);
  const statCards: StatCardData[] = [
    { id: "locations", label: "Locations", value: locations.length.toLocaleString(), icon: <Icon name="warehouse" size={18} />, tone: "neutral" },
    { id: "total-units", label: "Units on Hand", value: totalUnits.toLocaleString(), icon: <Icon name="inventory_2" size={18} />, tone: "neutral" },
    { id: "stock-value", label: "Stock Value", value: compactMoney(totalValue, currency), icon: <Icon name="savings" size={18} />, tone: "positive" },
  ];

  return (
    <main className="flex-1 p-md pb-xl md:p-lg">
      <div className="mx-auto flex w-full max-w-container-max flex-col gap-lg">
        <header className="flex flex-col gap-md sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-xs flex items-center gap-sm text-label-md text-on-surface-variant">
              <Icon name="warehouse" size={16} />
              <span>Inventory</span>
            </div>
            <h1 className="font-headline-xl text-headline-xl text-on-surface">Locations</h1>
            <p className="mt-xs max-w-2xl font-body-md text-body-md text-on-surface-variant">
              Manage warehouses and see how stock is distributed across your business.
            </p>
          </div>
          <div className="flex flex-wrap gap-sm">
            <Link href="/warehouse" className="inline-flex items-center justify-center gap-sm rounded-lg border border-outline-variant px-md py-sm font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container">
              <Icon name="warehouse" size={18} /> Warehouse overview
            </Link>
            <NewLocationDialog />
          </div>
        </header>

        <StatCards items={statCards} orientation="horizontal" />

        <section aria-labelledby="locations-heading">
          <div className="mb-md">
            <h2 id="locations-heading" className="font-headline-lg text-headline-lg text-on-surface">Your locations</h2>
            <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
              {locations.length} location{locations.length === 1 ? "" : "s"} in this workspace
            </p>
          </div>

          {locations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest px-lg py-xl text-center">
              <div className="mx-auto mb-md flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon name="warehouse" size={24} />
              </div>
              <h3 className="font-headline-lg text-headline-lg text-on-surface">
                {org ? "No locations yet" : "Sign in to view locations"}
              </h3>
              <p className="mx-auto mt-xs max-w-md font-body-sm text-body-sm text-on-surface-variant">
                {org ? "Add a warehouse to start organizing inventory by location." : "Your workspace locations will appear here."}
              </p>
              {org && <div className="mt-md flex justify-center"><NewLocationDialog /></div>}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-md md:grid-cols-2 xl:grid-cols-3">
              {locations.map((location) => (
                <article key={location.id} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md shadow-xs transition-shadow hover:shadow-md">
                  <div className="flex items-start gap-md">
                    <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${location.isPrimary ? "bg-primary/10 text-primary" : "bg-surface-container text-on-surface-variant"}`}>
                      <Icon name={location.isPrimary ? "apartment" : "warehouse"} size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-sm">
                        <div className="min-w-0">
                          <h3 className="truncate font-headline-lg text-headline-lg text-on-surface">{location.name}</h3>
                          <p className="mt-1 flex items-center gap-1.5 text-sm text-on-surface-variant">
                            <Icon name="location_on" size={15} />
                            <span className="truncate">{location.location || "No address added"}</span>
                          </p>
                        </div>
                        {location.items === 0 ? (
                          <DeleteButton
                            id={location.id}
                            action={deleteWarehouse}
                            confirmLabel={`Delete empty location "${location.name}"? This cannot be undone.`}
                            title="Delete this empty location"
                            size={16}
                          />
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-container px-2.5 py-1 text-xs font-medium text-on-surface-variant" title={`Move or sell its ${location.items} units before deleting.`}>
                            <Icon name="lock" size={13} /> Stock held
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-md flex items-center justify-between border-y border-outline-variant/60 py-sm">
                    <span className="text-sm text-on-surface-variant">{location.isPrimary ? "Primary location" : "Active location"}</span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${location.isPrimary ? "bg-primary/10 text-primary" : "bg-surface-container text-on-surface-variant"}`}>
                      <span className={`size-1.5 rounded-full ${location.isPrimary ? "bg-primary" : "bg-outline"}`} />
                      {location.isPrimary ? "Primary" : "Active"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-md pt-md">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-on-surface-variant">Units on hand</p>
                      <p className="mt-1 font-headline-lg text-headline-lg tabular-nums text-on-surface">{location.items.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-on-surface-variant">Stock value</p>
                      <p className="mt-1 font-headline-lg text-headline-lg tabular-nums text-on-surface">{money(location.value, currency)}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function NewLocationDialog() {
  return (
    <CrudDialog
      triggerLabel="Add Location"
      title="New Location"
      submitLabel="Add Location"
      action={createWarehouse}
      triggerClassName="inline-flex items-center justify-center gap-sm rounded-lg bg-primary px-md py-sm font-label-md text-label-md text-on-primary shadow-xs transition-opacity hover:opacity-90"
    >
      <div>
        <label className={labelCls}>Name <span className="text-error">*</span></label>
        <input name="name" required className={fieldCls} placeholder="Main Warehouse" type="text" />
      </div>
      <div>
        <label className={labelCls}>Location / Address</label>
        <input name="location" className={fieldCls} placeholder="City, Country" type="text" />
      </div>
      <label className="flex cursor-pointer items-center gap-2 font-body-sm text-body-sm text-on-surface">
        <input name="is_primary" type="checkbox" className="rounded-sm border-outline-variant text-primary focus:ring-primary" />
        Set as primary location
      </label>
    </CrudDialog>
  );
}
