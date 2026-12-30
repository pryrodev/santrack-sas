export const MODULE_FEATURE_OVERVIEWS: Record<string, readonly { name: string; description: string }[]> = {
  sales_management: [
    { name: "Quotes and orders", description: "Prepare and track customer sales." },
    { name: "Point of sale", description: "Process checkout and record completed sales." },
    { name: "Returns", description: "Record customer returns and refunds." },
    { name: "Sales reporting", description: "Review sales activity and performance." },
  ],
  customer_management: [
    { name: "Customer profiles", description: "Maintain customer contact and account details." },
    { name: "Customer activity", description: "Review customer interactions and history." },
    { name: "Customer reporting", description: "Review customer activity and segments." },
  ],
  purchasing: [
    { name: "Suppliers", description: "Maintain supplier records and contacts." },
    { name: "Purchase orders", description: "Create and track orders with suppliers." },
    { name: "Receiving and returns", description: "Record incoming stock and supplier returns." },
    { name: "Purchasing reports", description: "Review purchases and supplier activity." },
  ],
  finance: [
    { name: "Accounts", description: "Track cash, bank, and payment accounts." },
    { name: "Income and expenses", description: "Record and categorize business transactions." },
    { name: "Financial reporting", description: "Review balances and financial activity." },
  ],
  workforce: [
    { name: "Staff operations", description: "Support workspace staff workflows." },
    { name: "Timesheets", description: "Record and review hours worked." },
  ],
  loyalty: [
    { name: "Loyalty programs", description: "Configure customer rewards programs." },
    { name: "Points and rewards", description: "Track earned points and customer rewards." },
  ],
  ai_intelligence: [
    { name: "AI assistance", description: "Ask questions about permitted workspace workflows." },
    { name: "Business insights", description: "Surface insights from authorized business data." },
  ],
  business_reporting: [
    { name: "Cross-domain dashboards", description: "Review data across enabled business modules." },
    { name: "Scheduled reports", description: "Prepare recurring business reports." },
    { name: "Analytics", description: "Explore business activity and performance." },
  ],
};
