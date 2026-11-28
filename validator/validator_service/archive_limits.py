from __future__ import annotations

import zipfile
from pathlib import Path
from typing import BinaryIO


class ArchiveTooLarge(Exception):
    pass


def write_capped(source: BinaryIO, destination: Path, *, max_bytes: int, chunk_size: int = 1 << 20) -> int:
    total = 0
    with destination.open("wb") as out:
        while True:
            chunk = source.read(chunk_size)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise ArchiveTooLarge(f"archive exceeded the {max_bytes} byte size limit")
            out.write(chunk)
    return total


def check_uncompressed_size(archive_path: Path, *, max_uncompressed_bytes: int) -> None:
    try:
        with zipfile.ZipFile(archive_path) as archive:
            total = sum(info.file_size for info in archive.infolist())
    except Exception:  # noqa: BLE001
        return
    if total > max_uncompressed_bytes:
        raise ArchiveTooLarge(f"archive declares {total} uncompressed bytes, over the {max_uncompressed_bytes} limit")
