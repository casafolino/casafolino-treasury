import express from 'express';
import db from '../db/database.js';
import PDFDocument from 'pdfkit';

const router = express.Router();

// GET /api/partners — ricerca partner
router.get('/', (req, res) => {
    try {
        const { search, type } = req.query;
        let queryParams = [];

        // Dobbiamo determinare il totale Dare e Avere.
        // Fattura Attiva (out_invoice) => Dare (+)
        // Fattura Passiva (in_invoice) => Avere (-)
        // Pagamento Incassato (inbound) => Avere (-)
        // Pagamento Effettuato (outbound) => Dare (+)
        // Tuttavia, nel nostro DB usiamo:
        // bank_movements.amount (positivo in entrata/incasso -> AVERE per il cliente)
        // bank_movements.amount (negativo in uscita/pagamento -> DARE per il fornitore)

        let baseQuery = `
            SELECT p.id, p.odoo_id, p.name, p.vat, p.category,
            COALESCE(
              (SELECT SUM(amount_total) FROM invoices WHERE partner_id = p.odoo_id AND type IN ('out_invoice', 'out_refund')), 0
            ) + COALESCE(
              (SELECT SUM(ABS(amount)) FROM bank_movements WHERE partner_name = p.name AND amount < 0), 0
            ) as totale_dare,
            
            COALESCE(
              (SELECT SUM(amount_total) FROM invoices WHERE partner_id = p.odoo_id AND type IN ('in_invoice', 'in_refund')), 0
            ) + COALESCE(
              (SELECT SUM(amount) FROM bank_movements WHERE partner_name = p.name AND amount > 0), 0
            ) as totale_avere
            
            FROM partners p WHERE 1=1
        `;

        if (search && search.length >= 3) {
            baseQuery += ` AND (p.name LIKE ? OR p.vat LIKE ?)`;
            queryParams.push(`%${search}%`, `%${search}%`);
        }

        // Tipo filtro
        if (type === 'customer') {
            baseQuery += ` AND p.category LIKE '%customer%'`;
        } else if (type === 'supplier') {
            baseQuery += ` AND p.category LIKE '%supplier%'`;
        }

        baseQuery += ` ORDER BY p.name ASC LIMIT 50`;

        const partners = db.prepare(baseQuery).all(...queryParams);
        
        // Calcola saldo finale e badge
        const enriched = partners.map(p => {
            const isCustomer = p.category?.includes('customer');
            const isSupplier = p.category?.includes('supplier');
            let tipoString = 'Sconosciuto';
            if (isCustomer && isSupplier) tipoString = 'Entrambi';
            else if (isCustomer) tipoString = 'Cliente';
            else if (isSupplier) tipoString = 'Fornitore';

            return {
                ...p,
                tipoString,
                saldo: p.totale_dare - p.totale_avere
            };
        });

        res.json({ data: enriched });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// GET /api/partners/:id/ledger — partitario completo
router.get('/:id/ledger', (req, res) => {
    try {
        const partner = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(req.params.id);
        if (!partner) return res.status(404).json({ error: 'Partner non trovato' });

        // Uniamo le fatture e i movimenti bancari
        // Fatture Clienti (Dare)
        const in_out_invoices = db.prepare(`
            SELECT date, origin as doc_ref, type as doc_type, 
                   IIF(type IN ('out_invoice', 'out_refund'), amount_total, 0) as dare, 
                   IIF(type IN ('in_invoice', 'in_refund'), amount_total, 0) as avere 
            FROM invoices WHERE partner_id = ?
        `).all(partner.odoo_id);

        // Movimenti Bancari (Incassi = Avere, Pagamenti a fornitori = Dare)
        const bank_movs = db.prepare(`
            SELECT date, ref as doc_ref, 'bank_movement' as doc_type, 
                   IIF(amount < 0, ABS(amount), 0) as dare, 
                   IIF(amount > 0, amount, 0) as avere 
            FROM bank_movements WHERE partner_name = ?
        `).all(partner.name);

        let ledger = [...in_out_invoices, ...bank_movs].map(r => ({
            ...r,
            doc_type_label: r.doc_type === 'out_invoice' ? 'Fattura Cliente' 
                          : r.doc_type === 'in_invoice' ? 'Fattura Fornitore' 
                          : r.doc_type === 'bank_movement' && r.dare > 0 ? 'Pagamento Emesso'
                          : r.doc_type === 'bank_movement' && r.avere > 0 ? 'Incasso Ricevuto'
                          : r.doc_type
        }));

        // Ordina temporalmente
        ledger.sort((a,b) => new Date(a.date) - new Date(b.date));

        // Progressive Balance
        let progressivo = 0;
        let total_dare = 0;
        let total_avere = 0;

        ledger = ledger.map(l => {
            progressivo += (l.dare - l.avere);
            total_dare += l.dare;
            total_avere += l.avere;
            return {
                ...l,
                saldo: progressivo
            };
        });

        res.json({
            partner,
            ledger,
            totali: { total_dare, total_avere, saldo_finale: progressivo }
        });

    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// GET /api/partners/:id/open-invoices
router.get('/:id/open-invoices', (req, res) => {
    try {
        const partner = db.prepare(`SELECT odoo_id FROM partners WHERE id = ?`).get(req.params.id);
        if(!partner) return res.status(404).json({error: 'Non trovato'});

        const invoices = db.prepare(`
            SELECT id, origin, date, due_date, amount_total, amount_residual, type, payment_state,
            CAST(julianday(date('now')) - julianday(due_date) AS INTEGER) as days_late
            FROM invoices
            WHERE partner_id = ? AND amount_residual > 0 AND payment_state IN ('not_paid', 'partial')
            ORDER BY due_date ASC
        `).all(partner.odoo_id);

        res.json({ data: invoices });
    } catch(e) { res.status(500).json({error: e.message}) }
});

// GET /api/partners/:id/payments
router.get('/:id/payments', (req, res) => {
    try {
        const partner = db.prepare(`SELECT name FROM partners WHERE id = ?`).get(req.params.id);
        if(!partner) return res.status(404).json({error: 'Non trovato'});

        const movs = db.prepare(`
            SELECT id, date, ref, amount, is_reconciled
            FROM bank_movements
            WHERE partner_name = ?
            ORDER BY date DESC
        `).all(partner.name);

        res.json({ data: movs.map(m => ({ ...m, type: m.amount > 0 ? 'Incasso' : 'Pagamento' })) });
    } catch(e) { res.status(500).json({error: e.message}) }
});

// GET /api/partners/:id/export-pdf
router.get('/:id/export-pdf', (req, res) => {
    try {
        // [To be implemented similar to reports.js]
        res.status(501).send("Implementazione PDF in arrivo");
    } catch(e) {}
});

// GET /api/partners/:id — KPI profilazione
router.get('/:id', (req, res) => {
    try {
        const p = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(req.params.id);
        if(!p) return res.status(404).json({error:'Not found'});

        // DSO
        const dsoQuery = db.prepare(`SELECT AVG(julianday(due_date) - julianday(date)) as val FROM invoices WHERE partner_id=? AND type='out_invoice'`).get(p.odoo_id);
        const dso = dsoQuery?.val ? Math.round(dsoQuery.val) : 0;
        
        // DPO
        const dpoQuery = db.prepare(`SELECT AVG(julianday(due_date) - julianday(date)) as val FROM invoices WHERE partner_id=? AND type='in_invoice'`).get(p.odoo_id);
        const dpo = dpoQuery?.val ? Math.round(dpoQuery.val) : 0;

        // Esposizione (attiva)
        const expQuery = db.prepare(`SELECT SUM(amount_residual) as val FROM invoices WHERE partner_id=? AND amount_residual>0 AND type IN ('out_invoice','out_refund') AND payment_state IN ('not_paid', 'partial')`).get(p.odoo_id);
        const exposure = expQuery?.val || 0;

        res.json({ ...p, kpi: { dso, dpo, exposure } });
    } catch(e) { res.status(500).json({error:e.message}) }
});

export default router;
