import asyncio
import time

import pysnmp.hlapi.v3arch.asyncio as hlapi

from redash.query_runner.ntcip_dms_decode import OIDS, RESOURCE_FIELDS
from redash.query_runner.ntcip_dms_rows import blank_row, healthy_row

RETRIES = 0

MAX_QUERY_TIMEOUT_SECONDS = 30

SNMP_MP_MODEL = {"1": 0, "2c": 1}


async def _get_cmd_async(host, port, oids, community, mp_model, timeout):
    async def _transaction():
        snmp_engine = hlapi.SnmpEngine()
        try:
            object_types = [hlapi.ObjectType(hlapi.ObjectIdentity(oid)) for oid in oids]
            return await hlapi.get_cmd(
                snmp_engine,
                hlapi.CommunityData(community, mpModel=mp_model),
                await hlapi.UdpTransportTarget.create((host, port), timeout=timeout, retries=RETRIES),
                hlapi.ContextData(),
                *object_types,
            )
        finally:
            snmp_engine.close_dispatcher()

    return await asyncio.wait_for(_transaction(), timeout=timeout)


def _sync_get(host, port, oids, community, mp_model, timeout):
    return asyncio.run(_get_cmd_async(host, port, oids, community, mp_model, timeout))


def _poll_device(device, resource, community, mp_model, timeout):
    fields = RESOURCE_FIELDS[resource]
    oids = [OIDS[field] for field in fields]

    try:
        error_indication, error_status, error_index, var_binds = _sync_get(
            device["host"], device["port"], oids, community, mp_model, timeout
        )
    except Exception as e:
        return None, f"SNMP transport failure: {e}"

    if error_indication is not None:
        return None, str(error_indication)

    if int(error_status) != 0:
        return None, f"SNMP error status {int(error_status)} at varbind index {int(error_index)}"

    values = {field: value for field, (_name, value) in zip(fields, var_binds)}
    return values, None


def select_devices(devices, requested_names, max_devices):
    if requested_names is None:
        selected = list(devices)
    else:
        if not isinstance(requested_names, list):
            return None, "params.devices: must be a list of device names"
        by_name = {device["name"]: device for device in devices}
        selected = []
        for name in requested_names:
            device = by_name.get(name)
            if device is None:
                return None, f"params.devices: {name!r} does not match a configured device"
            selected.append(device)

    return selected[:max_devices], None


def poll_devices(devices, resource, community, snmp_version, per_device_timeout, request_timeout):
    mp_model = SNMP_MP_MODEL[snmp_version]
    deadline = time.monotonic() + min(request_timeout, MAX_QUERY_TIMEOUT_SECONDS)

    rows = []
    for device in devices:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            rows.append(blank_row(resource, device, "skipped", None))
            continue

        transaction_timeout = min(per_device_timeout, remaining)
        values, error = _poll_device(device, resource, community, mp_model, transaction_timeout)
        if error is not None:
            rows.append(blank_row(resource, device, "error", error))
        else:
            rows.append(healthy_row(resource, device, values))

    return rows


def aggregated_error(resource, rows):
    error_count = sum(1 for row in rows if row["poll_status"] == "error")
    skipped_count = sum(1 for row in rows if row["poll_status"] == "skipped")
    return (
        f"No device produced a healthy '{resource}' response "
        f"({error_count} error, {skipped_count} skipped, {len(rows)} polled)."
    )
