from unittest import TestCase

from redash.handlers.download_filename import content_disposition_filenames
from tests import BaseTestCase


class TestContentDispositionFilenames(TestCase):
    def test_ascii_name_is_passed_as_text_not_bytes(self):
        self.assertEqual({"filename": "report_2026_01_02.csv"}, content_disposition_filenames("report_2026_01_02.csv"))

    def test_bytes_name_is_decoded_to_text(self):
        self.assertEqual({"filename": "report.csv"}, content_disposition_filenames(b"report.csv"))

    def test_non_ascii_name_gets_an_ascii_fallback_and_an_encoded_utf8_name(self):
        self.assertEqual(
            {"filename": "cafe.csv", "filename*": "UTF-8''cafe%CC%81.csv"},
            content_disposition_filenames("café.csv"),
        )


class TestDownloadContentDispositionHeader(BaseTestCase):
    def download_header(self, query_name, filetype):
        query_result = self.factory.create_query_result()
        query = self.factory.create_query(name=query_name, latest_query_data=query_result)
        rv = self.make_request("get", "/api/queries/{}/results.{}".format(query.id, filetype))
        self.assertEqual(200, rv.status_code)
        return rv.headers["Content-Disposition"], query_result.retrieved_at.strftime("%Y_%m_%d")

    def test_csv_download_names_the_file_after_the_query(self):
        header, day = self.download_header("Weekly Report", "csv")

        self.assertEqual("attachment; filename=Weekly_Report_{}.csv".format(day), header)

    def test_non_ascii_query_name_keeps_a_readable_ascii_filename(self):
        header, day = self.download_header("Café", "json")

        self.assertEqual(
            "attachment; filename=Cafe_{0}.json; filename*=UTF-8''Caf%C3%A9_{0}.json".format(day),
            header,
        )
