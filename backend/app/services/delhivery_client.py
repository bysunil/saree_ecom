import hashlib
import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import httpx

from app.core.config import get_settings
from app.models import ParentOrder, SubOrder, SubOrderStatus

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _dev_waybill(sub_order_number: str) -> str:
    digest = hashlib.sha1(sub_order_number.encode("utf-8")).hexdigest()[:10].upper()
    num = int(digest, 16) % 10**11
    return f"DLV{num:011d}"


class DelhiveryService:
    """Delhivery Express API client with deterministic dev-mode fallback."""

    def __init__(self) -> None:
        settings = get_settings()
        self.token = settings.DELHIVERY_API_TOKEN.strip()
        self.base_url = settings.DELHIVERY_BASE_URL.rstrip("/")
        self.pickup_location = settings.DELHIVERY_PICKUP_LOCATION
        self.seller_name = settings.SELLER_LEGAL_NAME
        self.seller_address = settings.SELLER_ADDRESS
        self.seller_pincode = settings.DELHIVERY_SELLER_PINCODE
        self.seller_gstin = settings.SELLER_GSTIN
        self.is_live = bool(self.token)

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Token {self.token}",
            "Accept": "application/json",
        }

    async def check_serviceability(self, pincode: str) -> dict[str, Any]:
        """Check whether a 6-digit Indian pincode is serviceable via Delhivery."""
        import re

        clean_pin = (pincode or "").strip()
        if not re.fullmatch(r"[1-9][0-9]{5}", clean_pin):
            return {
                "pincode": clean_pin,
                "serviceable": False,
                "cod_available": False,
                "prepaid_available": False,
                "city": None,
                "state_code": None,
                "estimated_days": None,
                "estimated_delivery_date": None,
                "message": "Please enter a valid 6-digit Indian pincode.",
                "mode": "validation",
            }

        if not self.is_live:
            # Deterministic dev-mode estimate from Bengaluru hub (560038)
            if clean_pin.startswith("560"):
                days_label = "2–3 business days"
                days_offset = 3
            elif clean_pin[0] in ("5", "6"):
                days_label = "3–5 business days"
                days_offset = 5
            else:
                days_label = "5–7 business days"
                days_offset = 7
            eta = (datetime.now(timezone.utc) + timedelta(days=days_offset)).strftime("%d %b %Y")
            return {
                "pincode": clean_pin,
                "serviceable": True,
                "cod_available": True,
                "prepaid_available": True,
                "city": None,
                "state_code": None,
                "estimated_days": days_label,
                "estimated_delivery_date": eta,
                "message": f"Deliverable to {clean_pin} in {days_label} (insured dispatch).",
                "mode": "sandbox",
            }

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    f"{self.base_url}/c/api/pin-codes/json/",
                    headers=self._headers(),
                    params={"filter_codes": clean_pin},
                )
                body = resp.json()
                delivery_codes = body.get("delivery_codes") or []
                if not delivery_codes:
                    return {
                        "pincode": clean_pin,
                        "serviceable": False,
                        "cod_available": False,
                        "prepaid_available": False,
                        "city": None,
                        "state_code": None,
                        "estimated_days": None,
                        "estimated_delivery_date": None,
                        "message": f"Sorry, delivery is currently unavailable to pincode {clean_pin}.",
                        "mode": "live",
                    }
                pc = delivery_codes[0].get("postal_code") or {}
                cod_ok = str(pc.get("cod", "N")).upper() == "Y"
                prepaid_ok = str(pc.get("pre_paid", "N")).upper() == "Y"
                serviceable = cod_ok or prepaid_ok
                city = pc.get("city") or pc.get("district") or None
                state_code = pc.get("state_code") or None
                eta_days = "3–5 business days" if clean_pin[0] in ("5", "6") else "5–7 business days"
                eta_offset = 5 if clean_pin[0] in ("5", "6") else 7
                eta_date = (datetime.now(timezone.utc) + timedelta(days=eta_offset)).strftime("%d %b %Y")
                return {
                    "pincode": clean_pin,
                    "serviceable": serviceable,
                    "cod_available": cod_ok,
                    "prepaid_available": prepaid_ok,
                    "city": city,
                    "state_code": state_code,
                    "estimated_days": eta_days if serviceable else None,
                    "estimated_delivery_date": eta_date if serviceable else None,
                    "message": (
                        f"Deliverable to {city or clean_pin} in {eta_days}."
                        if serviceable
                        else f"Sorry, delivery is currently unavailable to pincode {clean_pin}."
                    ),
                    "mode": "live",
                }
        except Exception as exc:
            logger.warning("Delhivery check_serviceability failed: %s", exc)
            return {
                "pincode": clean_pin,
                "serviceable": False,
                "cod_available": False,
                "prepaid_available": False,
                "city": None,
                "state_code": None,
                "estimated_days": None,
                "estimated_delivery_date": None,
                "message": "Could not verify delivery availability right now. Please try again.",
                "mode": "error",
            }

    async def create_shipment(
        self, sub_order: SubOrder, parent_order: ParentOrder
    ) -> dict[str, Any]:
        addr = parent_order.shipping_address_snapshot or {}
        payment_mode = "COD" if parent_order.payment_mode == "COD" else "Prepaid"
        cod_amount = float(sub_order.net_payable) if payment_mode == "COD" else 0.0
        item_titles = [
            it.product.title if getattr(it, "product", None) else "Handwoven Saree"
            for it in (sub_order.items or [])
        ]
        products_desc = ", ".join(item_titles)[:200] or "Handloom Saree"

        shipment_payload = {
            "shipments": [
                {
                    "name": addr.get("full_name", "Customer"),
                    "add": " ".join(
                        p for p in [addr.get("line1", ""), addr.get("line2", "")] if p
                    ),
                    "pin": str(addr.get("pincode", "")),
                    "city": addr.get("city", ""),
                    "state": addr.get("state_code", ""),
                    "country": "India",
                    "phone": str(addr.get("phone", "")),
                    "order": sub_order.sub_order_number,
                    "payment_mode": payment_mode,
                    "products_desc": products_desc,
                    "cod_amount": cod_amount,
                    "total_amount": float(sub_order.net_payable),
                    "seller_name": self.seller_name,
                    "seller_add": self.seller_address,
                    "seller_pin": self.seller_pincode,
                    "seller_gst_tin": self.seller_gstin,
                    "quantity": str(
                        sum(it.quantity for it in (sub_order.items or [])) or 1
                    ),
                    "shipping_mode": "Surface",
                }
            ],
            "pickup_location": {"name": self.pickup_location},
        }

        if not self.is_live:
            waybill = sub_order.awb_tracking_number or _dev_waybill(
                sub_order.sub_order_number
            )
            return {
                "success": True,
                "mode": "sandbox",
                "waybill": waybill,
                "upload_wbn": f"UPL-{sub_order.sub_order_number}",
                "sort_code": f"{addr.get('state_code', 'KA')}/{addr.get('pincode', '560001')}",
                "current_status": "Manifested",
                "pickup_location": self.pickup_location,
                "origin": f"Bengaluru ({self.seller_pincode})",
                "destination": f"{addr.get('city', '')} ({addr.get('pincode', '')})".strip(),
                "expected_delivery_date": (
                    datetime.now(timezone.utc) + timedelta(days=5)
                ).strftime("%Y-%m-%d"),
                "remarks": "Delhivery order manifested (dev mode)",
            }

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{self.base_url}/api/cmu/create.json",
                    headers={
                        **self._headers(),
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                    data={
                        "format": "json",
                        "data": json.dumps(shipment_payload),
                    },
                )
                body = resp.json()
                packages = body.get("packages") or []
                pkg = packages[0] if packages else {}
                waybill = pkg.get("waybill") or sub_order.awb_tracking_number
                return {
                    "success": bool(body.get("success", resp.status_code == 200)),
                    "mode": "live",
                    "waybill": waybill,
                    "upload_wbn": body.get("upload_wbn"),
                    "sort_code": pkg.get("sort_code"),
                    "current_status": pkg.get("status") or "Manifested",
                    "pickup_location": self.pickup_location,
                    "origin": f"Bengaluru ({self.seller_pincode})",
                    "destination": f"{addr.get('city', '')} ({addr.get('pincode', '')})".strip(),
                    "remarks": pkg.get("remarks") or body.get("rmk"),
                }
        except Exception as exc:
            logger.warning("Delhivery create_shipment failed: %s", exc)
            waybill = sub_order.awb_tracking_number or _dev_waybill(
                sub_order.sub_order_number
            )
            return {
                "success": False,
                "mode": "fallback",
                "waybill": waybill,
                "current_status": "Manifested (Pending Sync)",
                "pickup_location": self.pickup_location,
                "origin": f"Bengaluru ({self.seller_pincode})",
                "destination": f"{addr.get('city', '')} ({addr.get('pincode', '')})".strip(),
                "remarks": str(exc),
            }

    async def schedule_pickup(
        self,
        sub_order: SubOrder,
        pickup_date: Optional[str] = None,
        pickup_time: str = "14:00:00",
        expected_package_count: int = 1,
    ) -> dict[str, Any]:
        target_date = pickup_date or (
            datetime.now(timezone.utc) + timedelta(days=1)
        ).strftime("%Y-%m-%d")

        if not self.is_live:
            digest = hashlib.sha1(
                f"{sub_order.sub_order_number}:{target_date}".encode("utf-8")
            ).hexdigest()[:8].upper()
            return {
                "success": True,
                "mode": "sandbox",
                "pickup_id": f"PKP-{digest}",
                "pickup_date": target_date,
                "pickup_time": pickup_time,
                "pickup_location": self.pickup_location,
                "expected_package_count": expected_package_count,
                "status": "Pickup Scheduled",
            }

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{self.base_url}/fm/request/new/",
                    headers={
                        **self._headers(),
                        "Content-Type": "application/json",
                    },
                    json={
                        "pickup_time": pickup_time,
                        "pickup_date": target_date,
                        "pickup_location": self.pickup_location,
                        "expected_package_count": expected_package_count,
                    },
                )
                data = resp.json()
                return {
                    "success": resp.status_code in (200, 201),
                    "mode": "live",
                    "pickup_id": str(data.get("pickup_id") or data.get("id") or ""),
                    "pickup_date": data.get("pickup_date") or target_date,
                    "pickup_time": data.get("pickup_time") or pickup_time,
                    "pickup_location": self.pickup_location,
                    "expected_package_count": expected_package_count,
                    "status": "Pickup Scheduled",
                    "raw": data,
                }
        except Exception as exc:
            logger.warning("Delhivery schedule_pickup failed: %s", exc)
            return {
                "success": False,
                "mode": "fallback",
                "pickup_id": f"PKP-LOCAL-{sub_order.sub_order_number}",
                "pickup_date": target_date,
                "pickup_time": pickup_time,
                "pickup_location": self.pickup_location,
                "expected_package_count": expected_package_count,
                "status": "Pickup Requested (Offline)",
                "remarks": str(exc),
            }

    async def track_shipment(self, waybill: str) -> dict[str, Any]:
        if not self.is_live:
            return {
                "success": True,
                "mode": "sandbox",
                "waybill": waybill,
                "synced_at": _now_iso(),
            }

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(
                    f"{self.base_url}/api/v1/packages/json/",
                    headers=self._headers(),
                    params={"waybill": waybill},
                )
                data = resp.json()
                shipment_data = (data.get("ShipmentData") or [{}])[0].get("Shipment", {})
                status_obj = shipment_data.get("Status") or {}
                raw_scans = shipment_data.get("Scans") or []
                scans = [
                    {
                        "status": s.get("ScanDetail", {}).get("Scan") or "Update",
                        "location": s.get("ScanDetail", {}).get("ScannedLocation") or "",
                        "instructions": s.get("ScanDetail", {}).get("Instructions") or "",
                        "timestamp": s.get("ScanDetail", {}).get("ScanDateTime") or _now_iso(),
                    }
                    for s in raw_scans
                ]
                return {
                    "success": resp.status_code == 200,
                    "mode": "live",
                    "waybill": waybill,
                    "current_status": status_obj.get("Status"),
                    "status_location": status_obj.get("StatusLocation"),
                    "status_updated_at": status_obj.get("StatusDateTime"),
                    "origin": shipment_data.get("Origin"),
                    "destination": shipment_data.get("Destination"),
                    "expected_delivery_date": shipment_data.get("ExpectedDeliveryDate"),
                    "scans": scans,
                    "synced_at": _now_iso(),
                }
        except Exception as exc:
            logger.warning("Delhivery track_shipment failed: %s", exc)
            return {
                "success": False,
                "mode": "fallback",
                "waybill": waybill,
                "remarks": str(exc),
                "synced_at": _now_iso(),
            }


def _append_scan(
    details: dict[str, Any],
    status_label: str,
    location: str,
    instructions: str,
    timestamp: Optional[str] = None,
) -> None:
    scans = list(details.get("scans") or [])
    ts = timestamp or _now_iso()
    if scans and scans[0].get("status") == status_label and scans[0].get("location") == location:
        return
    scans.insert(
        0,
        {
            "status": status_label,
            "location": location,
            "instructions": instructions,
            "timestamp": ts,
        },
    )
    details["scans"] = scans


async def ensure_delhivery_shipment_mapped(
    sub_order: SubOrder, parent_order: ParentOrder
) -> dict[str, Any]:
    """Create a Delhivery shipment for the sub-order if not already mapped."""
    svc = DelhiveryService()
    if sub_order.awb_tracking_number and sub_order.tracking_details:
        return sub_order.tracking_details

    res = await svc.create_shipment(sub_order, parent_order)
    waybill = res.get("waybill") or sub_order.awb_tracking_number
    sub_order.courier_name = "DELHIVERY"
    if waybill:
        sub_order.awb_tracking_number = waybill

    details = dict(sub_order.tracking_details or {})
    details.update(
        {
            "provider": "DELHIVERY",
            "mode": res.get("mode", "sandbox"),
            "waybill": waybill,
            "upload_wbn": res.get("upload_wbn"),
            "sort_code": res.get("sort_code"),
            "current_status": res.get("current_status") or "Manifested",
            "pickup_location": res.get("pickup_location") or svc.pickup_location,
            "origin": res.get("origin"),
            "destination": res.get("destination"),
            "expected_delivery_date": res.get("expected_delivery_date"),
            "last_synced_at": _now_iso(),
        }
    )
    _append_scan(
        details,
        status_label="Manifested",
        location=details.get("pickup_location") or "Kalyani Heritage Hub",
        instructions="Delhivery shipment created and AWB assigned",
    )
    sub_order.tracking_details = details
    return details


async def schedule_delhivery_pickup_for_sub_order(
    sub_order: SubOrder, parent_order: ParentOrder
) -> dict[str, Any]:
    """Ensure shipment is mapped and schedule Delhivery pickup when marked READY_FOR_PICKUP."""
    details = await ensure_delhivery_shipment_mapped(sub_order, parent_order)
    svc = DelhiveryService()
    pkg_count = sum(it.quantity for it in (sub_order.items or [])) or 1
    pickup_res = await svc.schedule_pickup(sub_order, expected_package_count=pkg_count)

    pickup_id = pickup_res.get("pickup_id") or sub_order.delhivery_pickup_id
    sub_order.delhivery_pickup_id = pickup_id
    sub_order.pickup_scheduled_at = datetime.now(timezone.utc)

    details = dict(details)
    details.update(
        {
            "current_status": pickup_res.get("status") or "Pickup Scheduled",
            "pickup_id": pickup_id,
            "pickup_date": pickup_res.get("pickup_date"),
            "pickup_time": pickup_res.get("pickup_time"),
            "pickup_location": pickup_res.get("pickup_location") or svc.pickup_location,
            "last_synced_at": _now_iso(),
        }
    )
    _append_scan(
        details,
        status_label="Ready for Pickup",
        location=details.get("pickup_location") or "Kalyani Heritage Hub",
        instructions=f"Pickup scheduled ({pickup_id}) for {pickup_res.get('pickup_date')} {pickup_res.get('pickup_time')}",
    )
    sub_order.tracking_details = details
    return details


def apply_delhivery_status_update(
    sub_order: SubOrder,
    status_label: str,
    location: str = "",
    instructions: str = "",
    timestamp: Optional[str] = None,
    expected_delivery_date: Optional[str] = None,
    scans: Optional[list[dict[str, Any]]] = None,
) -> Optional[SubOrderStatus]:
    """Map an external Delhivery status/webhook payload onto SubOrder & tracking_details."""
    details = dict(sub_order.tracking_details or {})
    details["provider"] = "DELHIVERY"
    details["waybill"] = sub_order.awb_tracking_number
    details["current_status"] = status_label
    if location:
        details["status_location"] = location
    if expected_delivery_date:
        details["expected_delivery_date"] = expected_delivery_date
    details["last_synced_at"] = _now_iso()

    if scans:
        details["scans"] = scans
    else:
        _append_scan(
            details,
            status_label=status_label,
            location=location or details.get("pickup_location") or "Delhivery Hub",
            instructions=instructions or f"Status updated to {status_label}",
            timestamp=timestamp,
        )

    sub_order.tracking_details = details

    normalized = status_label.strip().lower()
    if "delivered" in normalized:
        return SubOrderStatus.DELIVERED
    if any(k in normalized for k in ("transit", "dispatched", "picked", "out for delivery")):
        return SubOrderStatus.SHIPPED
    return None
