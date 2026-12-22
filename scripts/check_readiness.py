"""Bounded, anonymous readiness check for the sleeping Free demo service."""

import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request


RETRYABLE = {502, 503, 504}


def check(base, open_url=urllib.request.urlopen, pause=time.sleep, attempts=3):
    parsed = urllib.parse.urlsplit(base)
    if parsed.scheme != "https" and not (parsed.scheme == "http" and parsed.hostname in {"127.0.0.1", "localhost"}):
        raise ValueError("HTTPS is required outside loopback")
    if parsed.path not in {"", "/"} or parsed.query or parsed.fragment or not parsed.netloc:
        raise ValueError("Pass only the service origin")

    target = base.rstrip("/") + "/ready"
    request = urllib.request.Request(target, headers={"Accept": "application/json", "User-Agent": "CoworkingReadinessProbe/1.0"})
    for attempt in range(1, attempts + 1):
        try:
            with open_url(request, timeout=45) as response:
                if response.geturl() != target:
                    raise RuntimeError("Readiness redirected away from its exact URL")
                status = response.status
                if status == 200:
                    if json.load(response) != {"status": "ready"} or "no-store" not in response.headers.get("Cache-Control", ""):
                        raise RuntimeError("Readiness returned an unexpected body or cache policy")
                    return {"ready": True, "attempts": attempt}
        except urllib.error.HTTPError as error:
            status = error.code
        except (urllib.error.URLError, TimeoutError) as error:
            status = type(error).__name__

        if status not in RETRYABLE and status not in {"URLError", "TimeoutError"}:
            raise RuntimeError(f"Readiness returned HTTP {status}")
        if attempt < attempts:
            pause(20)
    raise RuntimeError(f"Readiness unavailable after {attempts} attempts (last result: {status})")


if __name__ == "__main__":
    origin = sys.argv[1] if len(sys.argv) > 1 else "https://latentlabs-coworking.onrender.com"
    try:
        print(json.dumps(check(origin)))
    except (RuntimeError, ValueError) as error:
        print(f"Readiness check failed: {error}", file=sys.stderr)
        sys.exit(1)
