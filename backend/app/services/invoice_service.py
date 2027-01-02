import os
import logging
from decimal import Decimal
from pathlib import Path
from typing import Any

from jinja2 import Environment, select_autoescape

from app.core.config import get_settings
from app.models import ParentOrder, SubOrderStatus

logger = logging.getLogger(__name__)

INVOICE_HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  body { font-family: 'Liberation Sans', Arial, sans-serif; color: #1F1A18; margin: 24px; font-size: 11px; }
  .header { border-bottom: 2px solid #5B1422; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; }
  .brand { font-size: 20px; font-weight: bold; color: #5B1422; }
  .meta { text-align: right; }
  .grid { display: flex; justify-content: space-between; margin-bottom: 18px; }
  .box { width: 48%; background: #FAF6F0; border: 1px solid #C59B27; padding: 10px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th { background: #5B1422; color: #FAF6F0; padding: 7px 6px; text-align: left; white-space: nowrap; font-size: 11px; }
  td { border-bottom: 1px solid #E2D8C8; padding: 7px 6px; font-size: 11px; }
  .num { text-align: right; white-space: nowrap; }
  .pct { font-size: 9.5px; color: #5B1422; font-weight: 600; }
  .cancelled-banner { background: #FDF2F2; border: 2px solid #991B1B; color: #991B1B; padding: 10px 14px; margin-bottom: 16px; font-weight: bold; text-align: center; letter-spacing: 0.5px; }
  .partial-banner { background: #FFFBEB; border: 1px solid #C59B27; color: #5B1422; padding: 8px 12px; margin-bottom: 16px; font-weight: 600; text-align: center; }
  .row-cancelled { color: #777; text-decoration: line-through; background: #FAF7F5; }
  .badge-cancelled { display: inline-block; background: #991B1B; color: #fff; font-size: 9px; padding: 2px 5px; border-radius: 3px; text-decoration: none; margin-left: 4px; font-weight: bold; }
  .watermark { position: fixed; top: 45%; left: 50%; transform: translate(-50%, -50%) rotate(-28deg); font-size: 80px; color: rgba(153, 27, 27, 0.22); font-weight: bold; letter-spacing: 8px; z-index: 999; pointer-events: none; }
  .totals { margin-top: 16px; width: 44%; margin-left: auto; }
  .totals td { border: none; padding: 4px 8px; }
  .grand { font-weight: bold; font-size: 14px; border-top: 2px solid #5B1422 !important; color: #5B1422; }
  .footer { margin-top: 30px; font-size: 10px; color: #555; border-top: 1px solid #C59B27; padding-top: 8px; }
</style>
</head>
<body>
  {% if all_cancelled %}
  <div class="watermark">CANCELLED</div>
  <div class="cancelled-banner">
    ORDER CANCELLED / CREDIT NOTE &mdash; This Tax Invoice is voided and refunded.
  </div>
  {% elif any_cancelled %}
  <div class="partial-banner">
    REVISED TAX INVOICE &mdash; Includes cancelled shipment(s) excluded from Net Active Payable.
  </div>
  {% endif %}
  <div class="header">
    <div>
      <div class="brand">{{ seller_name }}</div>
      <div>GSTIN: {{ seller_gstin }} | State: {{ seller_state }}</div>
      <div>{{ seller_address }}</div>
    </div>
    <div class="meta">
      <div><strong>{% if all_cancelled %}CREDIT NOTE / CANCELLED INVOICE{% elif any_cancelled %}REVISED TAX INVOICE{% else %}TAX INVOICE{% endif %}</strong></div>
      <div>Invoice No: {{ invoice_number }}</div>
      <div>Order No: {{ order_number }}</div>
      <div>Date: {{ created_at }}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <strong>Billed &amp; Shipped To:</strong><br/>
      {{ ship.full_name }}<br/>
      {{ ship.line1 }}{% if ship.line2 %}, {{ ship.line2 }}{% endif %}<br/>
      {{ ship.city }}, {{ ship.state_code }} - {{ ship.pincode }}<br/>
      Phone: {{ ship.phone }}
    </div>
    <div class="box">
      <strong>Supply &amp; Tax Details:</strong><br/>
      Place of Supply: {{ ship.state_code }}<br/>
      HSN Code: 5007 (Handloom Silk Sarees)<br/>
      Payment Mode: {{ payment_mode }} ({{ payment_status }})
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Sub-Order</th>
        <th>Description</th>
        <th class="num">Qty</th>
        <th class="num">Taxable (INR)</th>
        <th class="num">CGST (INR)</th>
        <th class="num">SGST (INR)</th>
        <th class="num">IGST (INR)</th>
        <th class="num">Total (INR)</th>
      </tr>
    </thead>
    <tbody>
      {% for sub in sub_orders %}
      <tr class="{% if sub.is_cancelled %}row-cancelled{% endif %}">
        <td>
          {{ sub.sub_order_number }}
          {% if sub.is_cancelled %}<span class="badge-cancelled">CANCELLED</span>{% endif %}
        </td>
        <td>Handwoven Saree Lot ({{ sub.items_count }} pc)</td>
        <td class="num">{{ sub.qty }}</td>
        <td class="num">{{ "%.2f"|format(sub.taxable) }}</td>
        <td class="num">
          {{ "%.2f"|format(sub.cgst) }}
          {% if sub.cgst > 0 %}<br/><span class="pct">({{ "%.2f"|format(sub.cgst_pct) }}%)</span>{% endif %}
        </td>
        <td class="num">
          {{ "%.2f"|format(sub.sgst) }}
          {% if sub.sgst > 0 %}<br/><span class="pct">({{ "%.2f"|format(sub.sgst_pct) }}%)</span>{% endif %}
        </td>
        <td class="num">
          {{ "%.2f"|format(sub.igst) }}
          {% if sub.igst > 0 %}<br/><span class="pct">({{ "%.2f"|format(sub.igst_pct) }}%)</span>{% endif %}
        </td>
        <td class="num">{{ "%.2f"|format(sub.net_payable) }}</td>
      </tr>
      {% endfor %}
    </tbody>
  </table>

  <table class="totals">
    <tr><td>Subtotal:</td><td class="num">INR {{ "%.2f"|format(active_subtotal) }}</td></tr>
    <tr><td>Coupon Discount:</td><td class="num">-INR {{ "%.2f"|format(active_discount) }}</td></tr>
    <tr><td>Total GST ({{ "%.2f"|format(overall_gst_pct) }}%):</td><td class="num">INR {{ "%.2f"|format(active_tax_total) }}</td></tr>
    {% if any_cancelled %}
    <tr><td>Cancelled / Refunded:</td><td class="num">-INR {{ "%.2f"|format(refunded_total) }}</td></tr>
    {% endif %}
    <tr class="grand"><td>{% if all_cancelled %}Net Payable (Void):{% else %}Grand Total:{% endif %}</td><td class="num">INR {{ "%.2f"|format(active_grand_total) }}</td></tr>
  </table>

  <div class="footer">
    This is a computer-generated GST Tax Invoice under HSN 5007. No signature is required.
  </div>
</body>
</html>
"""


def generate_gst_invoice_pdf(parent_order: ParentOrder) -> str:
    settings = get_settings()
    out_dir = Path(settings.INVOICE_STORAGE_DIR)
    out_dir.mkdir(parents=True, exist_ok=True)

    invoice_num = parent_order.billing_invoice_number or f"INV-{parent_order.order_number}"
    enriched_subs = []
    active_taxable = 0.0
    active_subtotal = 0.0
    active_discount = 0.0
    active_tax_total = 0.0
    active_grand_total = 0.0
    refunded_total = 0.0
    cancelled_count = 0

    for sub in parent_order.sub_orders:
        is_cancelled = sub.status in (SubOrderStatus.CANCELLED, SubOrderStatus.REFUNDED)
        sub_item_sub = float(sub.item_subtotal)
        sub_disc = float(sub.allocated_discount)
        taxable = sub_item_sub - sub_disc
        cgst = float(sub.cgst)
        sgst = float(sub.sgst)
        igst = float(sub.igst)
        net = float(sub.net_payable)

        if is_cancelled:
            cancelled_count += 1
            refunded_total += net
        else:
            active_taxable += taxable
            active_subtotal += sub_item_sub
            active_discount += sub_disc
            active_tax_total += cgst + sgst + igst
            active_grand_total += net

        enriched_subs.append(
            {
                "sub_order_number": sub.sub_order_number,
                "is_cancelled": is_cancelled,
                "items_count": len(sub.items),
                "qty": sum(i.quantity for i in sub.items),
                "taxable": taxable,
                "cgst": cgst,
                "sgst": sgst,
                "igst": igst,
                "cgst_pct": (cgst / taxable * 100.0) if taxable > 0 and cgst > 0 else 0.0,
                "sgst_pct": (sgst / taxable * 100.0) if taxable > 0 and sgst > 0 else 0.0,
                "igst_pct": (igst / taxable * 100.0) if taxable > 0 and igst > 0 else 0.0,
                "net_payable": net,
            }
        )

    all_cancelled = len(enriched_subs) > 0 and cancelled_count == len(enriched_subs)
    any_cancelled = cancelled_count > 0
    overall_gst_pct = (active_tax_total / active_taxable * 100.0) if active_taxable > 0 else 5.0

    jinja_env = Environment(autoescape=select_autoescape(default=True, default_for_string=True))
    html = jinja_env.from_string(INVOICE_HTML_TEMPLATE).render(
        seller_name=settings.SELLER_LEGAL_NAME,
        seller_gstin=settings.SELLER_GSTIN,
        seller_state=settings.SELLER_STATE_CODE,
        seller_address=settings.SELLER_ADDRESS,
        invoice_number=invoice_num,
        order_number=parent_order.order_number,
        created_at=parent_order.created_at.strftime("%d-%b-%Y"),
        ship=parent_order.shipping_address_snapshot,
        payment_mode=parent_order.payment_mode,
        payment_status=parent_order.payment_status.value,
        sub_orders=enriched_subs,
        all_cancelled=all_cancelled,
        any_cancelled=any_cancelled,
        active_subtotal=active_subtotal,
        active_discount=active_discount,
        active_tax_total=active_tax_total,
        active_grand_total=active_grand_total,
        refunded_total=refunded_total,
        overall_gst_pct=overall_gst_pct,
    )

    pdf_path = out_dir / f"{invoice_num}.pdf"
    try:
        from weasyprint import HTML  # type: ignore

        HTML(string=html).write_pdf(str(pdf_path))
        return f"/api/v1/orders/{parent_order.id}/invoice"
    except Exception as exc:
        logger.warning("WeasyPrint PDF generation unavailable (%s); saving HTML fallback", exc)
        html_path = out_dir / f"{invoice_num}.html"
        html_path.write_text(html, encoding="utf-8")
        return f"/api/v1/orders/{parent_order.id}/invoice"
