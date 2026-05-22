import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import db from '@/lib/db';
import { withPermission } from '@/lib/middleware';
import { safeParseJSON } from '@/lib/utils';
import { getEventTypeConfig } from '@/lib/event-types';

export const dynamic = 'force-dynamic';

function fmtDate(d) {
  if (!d) return '';
  const s = (d instanceof Date) ? d.toISOString() : String(d);
  return s.slice(0, 10);
}

// Prefix a single quote in front of any cell value that Excel would try to
// interpret as a formula. Without this a member named `=cmd|'/c calc'!A1`
// would execute when the admin opens the xlsx.
function safeCell(v) {
  if (v == null) return '';
  const s = String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

async function loadRows({ eventId, paymentStatus, status, groupIds }) {
  let query = `
    SELECT r.id, r.event_id, r.created_at, r.payment_status, r.status,
           r.receipt_number, r.receipt_title AS reg_receipt_title, r.notes,
           m.name AS member_name, m.phone AS member_phone, m.address AS member_address,
           COALESCE(NULLIF(m.receipt_title, ''), m.name) AS member_receipt_title,
           l.name AS location_name,
           e.name AS event_name, e.event_type
    FROM registrations r
    JOIN members m ON m.id = r.member_id
    JOIN events e ON e.id = r.event_id
    LEFT JOIN locations l ON l.id = m.location_id
    WHERE 1=1
  `;
  const params = [];
  if (eventId) { query += ' AND r.event_id = ?'; params.push(eventId); }
  if (paymentStatus) { query += ' AND r.payment_status = ?'; params.push(paymentStatus); }
  if (status) { query += ' AND r.status = ?'; params.push(status); }
  if (Array.isArray(groupIds) && groupIds.length > 0) {
    const placeholders = groupIds.map(() => '?').join(',');
    query += ` AND EXISTS (SELECT 1 FROM member_group_assignments mga
                            WHERE mga.member_id = m.id AND mga.group_id IN (${placeholders}))`;
    params.push(...groupIds);
  }
  query += ' ORDER BY e.name, r.created_at, m.name, r.id';

  const regs = await db.prepare(query).all(...params);

  const out = [];
  for (const r of regs) {
    const typeConfig = getEventTypeConfig(r.event_type);
    const items = await db.prepare(`
      SELECT ri.quantity, ri.names, ri.contents, ri.receipt_title AS item_receipt_title,
             ri.receipt_number AS item_receipt_number,
             ri.subtotal, ri.is_gift, ei.name AS item_name
      FROM registration_items ri
      JOIN event_items ei ON ei.id = ri.event_item_id
      WHERE ri.registration_id = ?
      ORDER BY ri.is_gift, ri.id
    `).all(r.id);

    let giftCounter = 0;
    for (const it of items) {
      const namesArr = safeParseJSON(it.names);
      const contentsArr = safeParseJSON(it.contents);
      const qty = it.quantity || 1;
      const unit = qty > 0 ? Math.round((it.subtotal || 0) / qty) : (it.subtotal || 0);
      // Per-item receipt_title is the source of truth; fall back to the
      // registration-level value (admin payment form) or the member default.
      const rowTitle =
        (it.item_receipt_title && String(it.item_receipt_title).trim()) ||
        (r.reg_receipt_title && String(r.reg_receipt_title).trim()) ||
        r.member_receipt_title ||
        '';
      const rowNumber =
        (it.item_receipt_number && String(it.item_receipt_number).trim()) ||
        (r.receipt_number && String(r.receipt_number).trim()) ||
        '';
      for (let i = 0; i < qty; i++) {
        const isGift = !!it.is_gift;
        if (isGift) giftCounter += 1;
        out.push({
          報名日期: fmtDate(r.created_at),
          participant: safeCell(namesArr[i] || ''),
          content: safeCell(contentsArr[i] || ''),
          amount: isGift ? `贈${giftCounter}` : unit,
          item: safeCell(it.item_name),
          收據編號: safeCell(rowNumber),
          收據抬頭: safeCell(rowTitle),
          連絡人: safeCell(r.member_name),
          電話: safeCell(r.member_phone || ''),
          地址: safeCell(r.member_address || ''),
          道場: safeCell(r.location_name || ''),
          event_type: r.event_type || 'puja',
          _showContent: !!typeConfig.contentHeader,
          _showReceiptTitle: typeConfig.showReceiptTitle,
        });
      }
    }
  }
  return out;
}

async function buildXlsx(rows, typeConfig) {
  const wb = new ExcelJS.Workbook();
  wb.creator = '大自在山活動報名系統';
  wb.created = new Date();

  const ws = wb.addWorksheet('報名明細', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const columns = [
    { header: '報名日期', key: '報名日期', width: 12 },
    { header: typeConfig.participantLabel, key: 'participant', width: 18 },
  ];
  if (typeConfig.contentHeader) columns.push({ header: typeConfig.contentHeader, key: 'content', width: 30 });
  columns.push(
    { header: typeConfig.amountHeader, key: 'amount', width: 10 },
    { header: typeConfig.itemHeader, key: 'item', width: 12 },
    { header: '收據編號', key: '收據編號', width: 20 }
  );
  if (typeConfig.showReceiptTitle) columns.push({ header: typeConfig.receiptTitleLabel, key: '收據抬頭', width: 18 });
  columns.push(
    { header: '連絡人', key: '連絡人', width: 12 },
    { header: '電話', key: '電話', width: 14 },
    { header: '地址', key: '地址', width: 30 },
    { header: '道場', key: '道場', width: 18 }
  );
  ws.columns = columns;

  ws.getRow(1).font = { bold: true };
  ws.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

  for (const r of rows) ws.addRow(r);

  ws.getColumn('amount').alignment = { horizontal: 'right' };
  ws.getColumn('amount').numFmt = '#,##0';

  return await wb.xlsx.writeBuffer();
}

export const GET = withPermission('reports:view', async (request) => {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get('eventId');
  const paymentStatus = searchParams.get('payment_status');
  const status = searchParams.get('status');
  const groupIds = (searchParams.get('group_ids') || '')
    .split(',').map((s) => parseInt(s)).filter((n) => Number.isInteger(n) && n > 0);

  let typeConfig = getEventTypeConfig('puja');
  if (eventId) {
    const ev = await db.prepare('SELECT event_type FROM events WHERE id = ?').get(eventId);
    typeConfig = getEventTypeConfig(ev?.event_type);
  }
  const rows = await loadRows({ eventId, paymentStatus, status, groupIds });
  const buf = await buildXlsx(rows, typeConfig);
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="report-${ts}.xlsx"`,
    },
  });
});
