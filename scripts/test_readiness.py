"""Failure-path checks for the scheduled anonymous probe."""

import io
import unittest
import urllib.error

from check_readiness import check


URL = "https://demo.example.test/ready"


class Response(io.BytesIO):
    def __init__(self, body=b'{"status":"ready"}', url=URL, cache="no-store, private"):
        super().__init__(body)
        self.status = 200
        self.url = url
        self.headers = {"Cache-Control": cache}

    def geturl(self):
        return self.url


class ReadinessCheckTest(unittest.TestCase):
    def test_retries_cold_start_then_reports_success_without_extra_requests(self):
        results = [urllib.error.HTTPError(URL, 503, "sleeping", {}, None),
                   urllib.error.HTTPError(URL, 502, "starting", {}, None), Response()]
        requested = []
        waits = []

        def open_url(request, timeout):
            requested.append((request.full_url, timeout))
            result = results.pop(0)
            if isinstance(result, Exception):
                raise result
            return result

        self.assertEqual(check("https://demo.example.test", open_url, waits.append), {"ready": True, "attempts": 3})
        self.assertEqual(requested, [(URL, 45)] * 3)
        self.assertEqual(waits, [20, 20])

    def test_persistent_failure_stops_after_bounded_retries(self):
        calls = []

        def unavailable(request, timeout):
            calls.append(request.full_url)
            raise urllib.error.HTTPError(URL, 503, "unavailable", {}, None)

        with self.assertRaisesRegex(RuntimeError, "after 3 attempts"):
            check("https://demo.example.test", unavailable, lambda _: None)
        self.assertEqual(calls, [URL] * 3)

    def test_redirect_and_wrong_body_fail_without_reporting_ready(self):
        for response in [Response(url="https://other.example.test/ready"), Response(body=b'{"status":"ready","extra":"unexpected"}')]:
            with self.subTest(response=response):
                with self.assertRaises(RuntimeError):
                    check("https://demo.example.test", lambda request, timeout: response, lambda _: None)

    def test_rejects_unencrypted_nonlocal_origin(self):
        with self.assertRaisesRegex(ValueError, "HTTPS"):
            check("http://demo.example.test")


if __name__ == "__main__":
    unittest.main()
