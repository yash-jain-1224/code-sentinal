"""
Unit tests for app/utils/helpers.py
"""
import pytest
from app.utils.helpers import (
    format_file_size,
    compute_file_hash,
    sanitize_filename,
    truncate_string,
)


# ---------------------------------------------------------------------------
# format_file_size
# ---------------------------------------------------------------------------

class TestFormatFileSize:
    def test_zero_bytes(self):
        assert format_file_size(0) == "0 B"

    def test_bytes(self):
        assert format_file_size(512) == "512.0 B"

    def test_kilobytes(self):
        assert format_file_size(1024) == "1.0 KB"

    def test_megabytes(self):
        assert format_file_size(1024 * 1024) == "1.0 MB"

    def test_gigabytes(self):
        assert format_file_size(1024 ** 3) == "1.0 GB"

    def test_terabytes(self):
        assert format_file_size(1024 ** 4) == "1.0 TB"

    def test_fractional_kb(self):
        result = format_file_size(1536)  # 1.5 KB
        assert result == "1.5 KB"

    def test_large_value_stays_in_tb(self):
        # Even very large values should not exceed the last unit
        result = format_file_size(1024 ** 4 * 10)
        assert "TB" in result


# ---------------------------------------------------------------------------
# compute_file_hash
# ---------------------------------------------------------------------------

class TestComputeFileHash:
    def test_returns_hex_string(self):
        h = compute_file_hash(b"hello world")
        assert isinstance(h, str)
        # SHA-256 is 64 hex chars
        assert len(h) == 64

    def test_deterministic(self):
        data = b"some bytes"
        assert compute_file_hash(data) == compute_file_hash(data)

    def test_different_inputs_differ(self):
        assert compute_file_hash(b"aaa") != compute_file_hash(b"bbb")

    def test_empty_bytes(self):
        h = compute_file_hash(b"")
        assert len(h) == 64

    def test_known_hash(self):
        import hashlib
        data = b"test"
        expected = hashlib.sha256(data).hexdigest()
        assert compute_file_hash(data) == expected


# ---------------------------------------------------------------------------
# sanitize_filename
# ---------------------------------------------------------------------------

class TestSanitizeFilename:
    def test_simple_filename(self):
        assert sanitize_filename("report.pdf") == "report.pdf"

    def test_path_traversal_stripped(self):
        result = sanitize_filename("../../etc/passwd")
        # os.path.basename should leave only "passwd"
        assert "/" not in result
        assert result == "passwd"

    def test_double_dot_removed(self):
        result = sanitize_filename("..secret.txt")
        assert ".." not in result

    def test_whitespace_stripped(self):
        result = sanitize_filename("  myfile.zip  ")
        assert result == "myfile.zip"

    def test_nested_path(self):
        result = sanitize_filename("/home/user/docs/file.py")
        assert result == "file.py"


# ---------------------------------------------------------------------------
# truncate_string
# ---------------------------------------------------------------------------

class TestTruncateString:
    def test_short_string_unchanged(self):
        s = "hello"
        assert truncate_string(s, max_length=100) == s

    def test_exactly_max_length_unchanged(self):
        s = "a" * 100
        assert truncate_string(s, max_length=100) == s

    def test_long_string_truncated(self):
        s = "a" * 200
        result = truncate_string(s, max_length=100)
        assert len(result) == 100
        assert result.endswith("...")

    def test_custom_suffix(self):
        s = "a" * 50
        result = truncate_string(s, max_length=10, suffix="--")
        assert result.endswith("--")
        assert len(result) == 10

    def test_empty_string(self):
        assert truncate_string("", max_length=10) == ""
