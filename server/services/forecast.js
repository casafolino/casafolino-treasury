import db from '../db/database.js';

// Helper date functions
const todayStr = new Date().toISOString().split('T')[0];

const addDays = (dateStr, days) => {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

// Return collection probability based on DSO
const getProbabilityFactor = (dso) => {
  if (dso === null) return 0.80; // No history
  if (dso < 30) return 0.95;
  if (dso <= 60) return 0.75;
  return 0.50; // > 60
};

// Forecast logic
export const generateForecast = (horizonDays) => {
  const today = new Date().toISOString().split('T')[0];
  const endDate = addDays(today, horizonDays);

  // 1. Current balance
  const balanceRow = db.prepare('SELECT SUM(amount) as saldo FROM bank_movements').get();
  let currentBalance = balanceRow.saldo || 0;

  // 2. Fetch expected IN (out_invoice, out_refund) with partner DSO
  const inInvoices = db.prepare(`
    SELECT i.id, i.due_date, i.amount_residual, i.type, i.partner_id, i.partner_name, i.origin,
           (SELECT AVG(julianday(due_date) - julianday(date)) FROM invoices WHERE partner_id = i.partner_id AND type = 'out_invoice') as partner_dso
    FROM invoices i
    WHERE i.type IN ('out_invoice', 'out_refund')
    AND i.payment_state NOT IN ('paid', 'reversed')
    AND i.amount_residual > 0
    AND i.due_date >= ? AND i.due_date <= ?
  `).all(today, endDate);

  // 3. Fetch expected OUT (in_invoice, in_refund)
  const outInvoices = db.prepare(`
    SELECT id, due_date, amount_residual, type, partner_name, origin
    FROM invoices
    WHERE type IN ('in_invoice', 'in_refund')
    AND payment_state NOT IN ('paid', 'reversed')
    AND amount_residual > 0
    AND due_date >= ? AND due_date <= ?
  `).all(today, endDate);

  // 4. Fetch recurring costs
  const recurringCosts = db.prepare(`
    SELECT * FROM recurring_costs
  `).all();

  // Initialize daily map
  const dailyMap = new Map();
  for (let d = 0; d <= horizonDays; d++) {
    const dStr = addDays(today, d);
    dailyMap.set(dStr, { 
      date: dStr, 
      inTotal: 0, 
      outTotal: 0,
      invoicesIn: [],
      invoicesOut: []
    });
  }

  // Populate map with IN
  inInvoices.forEach(inv => {
    let dDate = inv.due_date < today ? today : inv.due_date; // Scadute messe a oggi
    if (dailyMap.has(dDate)) {
      const dayData = dailyMap.get(dDate);
      const prob = getProbabilityFactor(inv.partner_dso);
      const probableAmount = inv.amount_residual * prob; // Applico la probabilità
      
      dayData.inTotal += probableAmount;
      dayData.invoicesIn.push({
        ...inv,
        probableAmount,
        probability: prob
      });
    }
  });

  // Populate map with OUT
  outInvoices.forEach(inv => {
    let dDate = inv.due_date < today ? today : inv.due_date; // Scadute messe a oggi
    if (dailyMap.has(dDate)) {
      const dayData = dailyMap.get(dDate);
      dayData.outTotal += inv.amount_residual;
      dayData.invoicesOut.push(inv);
    }
  });

  // Distribute recurring costs (simplified: daily prorata based on frequency)
  // For 'monthly', add cost/30 each day.
  recurringCosts.forEach(rc => {
    let dailyCost = 0;
    if (rc.frequency === 'monthly') dailyCost = rc.amount / 30;
    else if (rc.frequency === 'yearly') dailyCost = rc.amount / 365;
    else if (rc.frequency === 'weekly') dailyCost = rc.amount / 7;
    
    for (let d = 0; d <= horizonDays; d++) {
      const dStr = addDays(today, d);
      if (dailyMap.has(dStr)) {
        dailyMap.get(dStr).outTotal += dailyCost;
        dailyMap.get(dStr).invoicesOut.push({ id: `rc-${rc.id}`, origin: rc.name, amount_residual: dailyCost, isRecurring: true });
      }
    }
  });

  // Calculate moving balance
  let runBalance = currentBalance;
  let runningData = [];
  
  Array.from(dailyMap.keys()).sort().forEach(date => {
    const day = dailyMap.get(date);
    const startBalance = runBalance;
    runBalance = runBalance + day.inTotal - day.outTotal;
    
    runningData.push({
      date: day.date,
      startBalance,
      inTotal: day.inTotal,
      outTotal: day.outTotal,
      endBalance: runBalance,
      inDetails: day.invoicesIn,
      outDetails: day.invoicesOut
    });
  });

  return {
    currentBalance,
    forecast: runningData
  };
};

export const getIndicators = () => {
    const today = new Date().toISOString().split('T')[0];
    const past90 = addDays(today, -90);

    // Current balance
    const balanceRow = db.prepare('SELECT SUM(amount) as saldo FROM bank_movements').get();
    let currentBalance = balanceRow.saldo || 0;

    // Burn rate: uscite medie mensili ultimi 3 mesi
    const burnRow = db.prepare(`
      SELECT SUM(amount) as total_out
      FROM bank_movements
      WHERE amount < 0 AND date >= ?
    `).get(past90);

    let burnRateMensile = 0;
    if (burnRow.total_out) {
        burnRateMensile = Math.abs(burnRow.total_out) / 3;
    }

    // Runway
    let runwayDays = 0;
    if (burnRateMensile > 0 && currentBalance > 0) {
        runwayDays = Math.round((currentBalance / burnRateMensile) * 30);
    }

    // Cash Conversion Cycle: DSO - DPO
    const dsoRow = db.prepare(`
      SELECT AVG(julianday(due_date) - julianday(date)) as avg_terms
      FROM invoices 
      WHERE type IN ('out_invoice')
    `).get();
    const dso = dsoRow.avg_terms !== null ? Math.round(dsoRow.avg_terms) : 45;

    const dpoRow = db.prepare(`
      SELECT AVG(julianday(due_date) - julianday(date)) as avg_terms
      FROM invoices 
      WHERE type IN ('in_invoice')
    `).get();
    const dpo = dpoRow.avg_terms !== null ? Math.round(dpoRow.avg_terms) : 30;

    const ccc = dso - dpo;

    return {
        currentBalance,
        burnRateMensile,
        runwayDays,
        ccc,
        dso,
        dpo
    };
};
