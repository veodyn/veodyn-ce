ALLOWLISTED_LITERALS = (
    ("redash/query_runner/google_spreadsheets.py", "1S0mld7LMbUad8LYlo13Os9f7eNjw57MqVC0YiCd1Jis"),
    ("tests/query_runner/test_mongodb.py", "6569ee53d53db7930aaa0cc0"),
    ("tests/query_runner/test_query_results.py", "1c5f1acad40f99b968836273d74baa89"),
    (
        "tests/query_runner/transit_naming_baseline.json",
        "67fefc4b644ffa2bf59374a77bb88cc07726d46ac05aca0d10d725153d0b7623",
    ),
    ("README.md", "8e820cd02c73a8ddf4f946a9d293c54fd3fb08b9"),
    ("redash/templates/emails/layout.html", "1a595be287f73c0d02f548f513bfc831"),
)


def _is_allowlisted(rel_path, literal):
    return any(rel_path.endswith(suffix) and literal == value for suffix, value in ALLOWLISTED_LITERALS)
