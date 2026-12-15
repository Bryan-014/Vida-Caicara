"""Bounded retry handling for temporary Overpass HTTP/service failures."""
from __future__ import annotations

import logging
import re
import time
from collections.abc import Callable
from typing import TypeVar

import requests

T = TypeVar("T")
TRANSIENT_STATUS_CODES = {429, 502, 503, 504}
MAX_ATTEMPTS = 4
BASE_BACKOFF_SECONDS = 5
LOG = logging.getLogger("geo-pipeline.overpass")
OVERPASS_ENDPOINTS = (
    "https://ovp.dresel.systems/api-sa",
    "https://overpass-api.de/api",
    "https://overpass.private.coffee/api",
)
OVERPASS_SNAPSHOTS: set[tuple[str, str]] = set()


class OverpassUnavailableError(RuntimeError):
    """Raised only when data acquisition fails after bounded retry attempts."""


def reject_transient_response(response: requests.Response, *args: object, **kwargs: object) -> requests.Response:
    """Raise before OSMnx's own unbounded recursive handling of 429/504."""
    if response.status_code in TRANSIENT_STATUS_CODES:
        response.raise_for_status()
    if response.ok:
        try:
            osm3s = response.json().get("osm3s", {})
            timestamp = osm3s.get("timestamp_osm_base")
            if timestamp:
                OVERPASS_SNAPSHOTS.add((str(timestamp), str(response.json().get("generator", "Overpass API"))))
        except (AttributeError, TypeError, ValueError):
            pass
    return response


def with_overpass_retries(
    operation: Callable[[], T],
    label: str,
    *,
    sleep: Callable[[float], None] = time.sleep,
    max_attempts: int = MAX_ATTEMPTS,
    base_backoff_seconds: int = BASE_BACKOFF_SECONDS,
) -> T:
    """Retry only transient HTTP statuses and connection/timeout failures."""
    for attempt in range(1, max_attempts + 1):
        try:
            return operation()
        except requests.HTTPError as error:
            last_error = error
            status = error.response.status_code if error.response is not None else None
            if status not in TRANSIENT_STATUS_CODES:
                raise
            reason = f"HTTP {status}"
        except (requests.ConnectionError, requests.Timeout) as error:
            last_error = error
            reason = f"network error ({error})"
        except Exception as error:
            # OSMnx wraps gateway HTML in ResponseStatusCodeError and may wrap
            # a 200 HTML service-capacity page in InsufficientResponseError.
            # Neither exception carries a requests.Response consistently.
            error_name = type(error).__name__
            if error_name == "InsufficientResponseError" and "OSM3S Response" in str(error):
                last_error = error
                reason = "invalid HTML Overpass response"
            elif error_name == "ResponseStatusCodeError":
                match = re.search(r"(?:responded:\s*|\bHTTP\s+)(429|502|503|504)\b", str(error), re.IGNORECASE)
                if match is None:
                    raise
                last_error = error
                reason = f"HTTP {match.group(1)}"
            else:
                raise

        if attempt == max_attempts:
            raise OverpassUnavailableError(
                f"Overpass {label} failed after {max_attempts} attempts: {reason}"
            ) from last_error
        wait_seconds = base_backoff_seconds * 2 ** (attempt - 1)
        LOG.warning("Overpass %s: tentativa %d/%d falhou (%s); nova tentativa em %ds",
                    label, attempt, max_attempts, reason, wait_seconds)
        sleep(wait_seconds)
    raise AssertionError("unreachable")


def with_overpass_endpoints(
    operation: Callable[[], T],
    label: str,
    configure_endpoint: Callable[[str], None],
    *,
    endpoints: tuple[str, ...] = OVERPASS_ENDPOINTS,
    sleep: Callable[[float], None] = time.sleep,
    max_attempts_per_endpoint: int = 2,
) -> T:
    """Try cached OSMnx requests first, then fail over after bounded retries."""
    failures: list[str] = []
    for endpoint in endpoints:
        configure_endpoint(endpoint)
        try:
            return with_overpass_retries(operation, f"{label} @ {endpoint}", sleep=sleep,
                                         max_attempts=max_attempts_per_endpoint)
        except OverpassUnavailableError as error:
            failures.append(str(error))
            LOG.warning("Overpass %s: endpoint %s indisponível; tentando próximo", label, endpoint)
    raise OverpassUnavailableError(
        f"Overpass {label} failed on all {len(endpoints)} endpoints: {'; '.join(failures)}"
    )
