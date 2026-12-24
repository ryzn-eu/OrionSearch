import unittest
from unittest.mock import patch
from app import app, valid


class Tests(unittest.TestCase):
    def test_protocols(self):
        self.assertFalse(valid("javascript:alert(1)"))
        self.assertFalse(valid("https://x.onion"))
        self.assertFalse(valid("https://x.onion", True))
        self.assertTrue(valid("http://" + "a" * 56 + ".onion", True))

    def test_empty(self):
        self.assertEqual(
            app.test_client().post("/api/search", data={"q": " "}).status_code, 400
        )

    @patch("app.html_search")
    @patch("app.search_meta")
    def test_filter(self, web, ahmia):
        web.return_value = (
            [{"url": "https://example.org/"}, {"url": "https://example.org"}],
            [],
            [],
        )
        r = app.test_client().post("/api/search", data={"q": "roma", "source": "bing"})
        web.assert_called_once_with("roma", ["bing"], 1)
        ahmia.assert_not_called()
        self.assertEqual(len(r.json["rows"]), 1)
