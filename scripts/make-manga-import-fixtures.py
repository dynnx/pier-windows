#!/usr/bin/env python3
"""Writes the sample backups in tests/fixtures/manga-import. Made-up reading, real file layouts."""
import datetime, gzip, io, json, pathlib, plistlib, sqlite3, struct, sys, tempfile, zipfile

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "tests/fixtures/manga-import")
out.mkdir(parents=True, exist_ok=True)
ADDED, READ = 1_700_000_000, 1_750_000_000  # seconds


def varint(n):
    n &= (1 << 64) - 1
    b = b""
    while True:
        b += bytes([n & 127 | (128 if n > 127 else 0)])
        n >>= 7
        if not n:
            return b


def f(no, v):
    if isinstance(v, float):
        return varint(no << 3 | 5) + struct.pack("<f", v)
    if isinstance(v, int):
        return varint(no << 3) + varint(v)
    v = v.encode() if isinstance(v, str) else v
    return varint(no << 3 | 2) + varint(len(v)) + v


def chapter(number, read, text=None):
    return f(16, f(1, f"/c/{number}") + f(2, f"Chapter {number}") + f(4, int(read)) + f(9, float(number)) + (f(15, text) if text else b""))


def manga(title, *parts):
    return f(1, f(1, -6247824327199706550) + f(2, "/m") + f(3, title) + b"".join(parts))


mihon = (
    manga("One Piece", f(9, "https://example.org/op.jpg"), f(13, ADDED * 1000), chapter(1, True), chapter(10.1, True), chapter(11, False),
          f(17, 0), f(17, 2), f(18, f(1, 2) + f(3, 30013) + f(6, 8.0)), f(18, f(1, 1) + f(100, 13) + f(6, 9.0)),
          f(104, f(1, "/c/1") + f(2, READ * 1000)), f(114, "ワンピース"))
    + manga("Packed and tracked further", f(17, varint(0) + varint(2)), f(18, f(1, 2) + f(100, 105398) + f(6, 42.0)), chapter(3, True, "3"))
    + manga("Only read", f(100, 0), chapter(-1, True), chapter(2.5, True))
    + manga("Never opened")
    + f(2, f(1, "Reading") + f(3, 7))
    + f(2, f(1, "Best") + f(2, 2) + f(3, 8))
    + f(101, f(1, "MangaDex") + f(2, 5))
)
(out / "mihon.tachibk").write_bytes(gzip.compress(mihon, mtime=0))
(out / "mihon-plain.tachibk").write_bytes(mihon)


def day(s):
    return datetime.datetime.fromtimestamp(s, datetime.timezone.utc).replace(tzinfo=None)


def aidoku(date):
    return {
        "library": [{"mangaId": "a", "sourceId": "s", "dateAdded": date(ADDED), "lastRead": date(READ), "categories": ["Reading"]},
                    {"mangaId": "a", "sourceId": "other", "dateAdded": date(ADDED), "categories": []}],
        "manga": [{"id": "a", "sourceId": "s", "title": "One Piece", "cover": "https://example.org/op.jpg"},
                  {"id": "a", "sourceId": "other", "title": "Same id, other source — naïve"},
                  {"id": "gone", "sourceId": "s", "title": "Looked at once"}],
        "chapters": [{"id": "c1", "mangaId": "a", "sourceId": "s", "chapter": 10.1, "sourceOrder": 1},
                     {"id": "c2", "mangaId": "a", "sourceId": "s", "chapter": 12.0, "sourceOrder": 0}],
        "history": [{"mangaId": "a", "sourceId": "s", "chapterId": "c1", "dateRead": date(READ), "completed": True, "progress": -1},
                    {"mangaId": "a", "sourceId": "s", "chapterId": "c2", "dateRead": date(READ - 60), "completed": False, "progress": 4}],
        "trackItems": [{"id": "30013", "trackerId": "anilist", "mangaId": "a", "sourceId": "s", "title": "One Piece"},
                       {"id": "13", "trackerId": "myanimelist", "mangaId": "a", "sourceId": "s"}],
        "categories": ["Reading"], "version": "0.7", "filler": ["x" * 20] * 20,
    }


(out / "aidoku.aib").write_bytes(plistlib.dumps(aidoku(day), fmt=plistlib.FMT_BINARY))
(out / "aidoku-old.json").write_text(json.dumps(aidoku(float)))


def zipped(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), data if isinstance(data, bytes) else json.dumps(data), zipfile.ZIP_DEFLATED)
    return b.getvalue()


op = {"id": 1, "title": "One Piece", "alt_title": "ワンピース", "url": "/op", "cover_url": "https://example.org/op.jpg", "source": "X"}
(out / "kotatsu.bk.zip").write_bytes(zipped({
    "index": [{"app_id": "org.koitharu.kotatsu"}],
    "categories": [{"category_id": 1, "title": "Reading", "sort_key": 0}, {"category_id": 2, "title": "Best", "sort_key": 1}],
    "favourites": [{"manga_id": 1, "category_id": 1, "created_at": ADDED * 1000, "manga": op},
                   {"manga_id": 1, "category_id": 2, "created_at": ADDED * 1000 + 5000, "manga": op}],
    "history": [{"manga_id": 1, "updated_at": READ * 1000, "chapter_id": 9, "page": 2, "percent": 0.105, "chapters": 100, "manga": op},
                {"manga_id": 2, "updated_at": READ * 1000, "chapter_id": 1, "page": 0, "percent": -1.0, "chapters": 4, "manga": {"id": 2, "title": "Only read"}}],
    "scrobbling": [{"scrobbler": 2, "manga_id": 1, "target_id": 30013, "chapter": 12}, {"scrobbler": 3, "manga_id": 1, "target_id": 13, "chapter": 0}],
}))

APPLE = 978_307_200
(out / "paperback.pas4").write_bytes(zipped({
    "__LIBRARY_MANGA_V4": {"i1": {"id": "i1", "libraryTabs": [{"id": "t", "name": "Reading"}], "dateBookmarked": ADDED - APPLE, "lastRead": READ - APPLE}},
    "__MANGA_INFO_V4": {"i1": {"id": "i1", "titles": ["One Piece", "ワンピース"], "image": "https://example.org/op.jpg"}, "i2": {"id": "i2", "titles": ["Looked up only"]}},
    "__SOURCE_MANGA_V4": {"s1": {"id": "s1", "sourceId": "X", "mangaId": "op", "mangaInfo": {"id": "i1", "type": "mangaInfo"}}},
    "__CHAPTER_V4": {"c1": {"id": "c1", "chapterId": "1", "sourceManga": {"id": "s1"}, "chapNum": 10.1}},
    "__CHAPTER_V4-2": {"c2": {"id": "c2", "chapterId": "2", "sourceManga": {"id": "s1"}, "chapNum": 11}},
    "__CHAPTER_PROGRESS_MARKER_V4-1": {"c1": {"chapter": {"id": "c1"}, "completed": True, "lastPage": 9, "time": READ - APPLE},
                                       "c2": {"chapter": {"id": "c2"}, "completed": False, "lastPage": 2, "time": READ - APPLE - 5}},
}))

(out / "mangayomi.backup").write_bytes(zipped({"mangayomi.backup.db": {
    "version": "2",
    "manga": [{"id": 1, "name": "One Piece", "imageUrl": "https://example.org/op.jpg", "favorite": True, "itemType": 0, "dateAdded": ADDED * 1000, "categories": [1]},
              {"id": 2, "name": "An anime", "favorite": True, "itemType": 1}],
    "chapters": [{"id": 1, "mangaId": 1, "name": "Vol.2 Chapter 10.1: Two 99", "isRead": True}, {"id": 2, "mangaId": 1, "name": "Chapter 11", "isRead": False}],
    "history": [{"id": 1, "mangaId": 1, "chapterId": 1, "date": str(READ * 1000)}],
    "categories": [{"id": 1, "name": "Reading", "forItemType": 0}],
    "tracks": [{"mangaId": 1, "syncId": 2, "mediaId": 30013}],
}}))
(out / "mangayomi-locked.backup").write_bytes(zipped({"mangayomi.backup.db": b"\x8f\x01 not readable"}))

with tempfile.TemporaryDirectory() as tmp:
    path = pathlib.Path(tmp) / "t.db"
    db = sqlite3.connect(path)
    db.executescript("""PRAGMA page_size=1024;
      CREATE TABLE "Manga" (id INTEGER PRIMARY KEY AUTOINCREMENT, title VARCHAR(512) NOT NULL, description VARCHAR(65536) DEFAULT 'a, (b' NULL,
        thumbnail_url VARCHAR(2048) NULL, in_library BOOLEAN DEFAULT 0 NOT NULL, in_library_at BIGINT DEFAULT 0 NOT NULL);
      CREATE TABLE Chapter (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(512), chapter_number FLOAT DEFAULT -1.0 NOT NULL, "read" BOOLEAN DEFAULT 0 NOT NULL,
        last_read_at BIGINT DEFAULT 0 NOT NULL, manga INT NOT NULL, CONSTRAINT fk FOREIGN KEY (manga) REFERENCES Manga(id));
      CREATE TABLE Category (id INTEGER PRIMARY KEY, name VARCHAR(64) NOT NULL);
      CREATE TABLE CategoryManga (id INTEGER PRIMARY KEY, category INT NOT NULL, manga INT NOT NULL);
      CREATE TABLE TrackRecord (id INTEGER PRIMARY KEY, manga_id INT NOT NULL, sync_id INT NOT NULL, remote_id BIGINT NOT NULL);""")
    db.execute("INSERT INTO Manga VALUES (1,'One Piece',?, 'https://example.org/op.jpg',1,?)", ("long " * 1500, ADDED))
    db.executemany("INSERT INTO Manga VALUES (?,?,NULL,NULL,0,0)", [(i, f"Seen {i}") for i in range(2, 300)])
    db.executemany("INSERT INTO Chapter (name,chapter_number,read,last_read_at,manga) VALUES (?,?,?,?,1)", [("c", 10.1, 1, READ), ("d", 11, 0, 0)])
    db.execute("INSERT INTO Category VALUES (3,'Reading')")
    db.execute("INSERT INTO CategoryManga VALUES (1,3,1)")
    db.execute("INSERT INTO TrackRecord VALUES (1,1,2,30013)")
    db.commit()
    db.close()
    (out / "tachimanga.tmb").write_bytes(zipped({"meta.json": {}, "contents.zip": zipped({"tachimanga.db": path.read_bytes()})}))


def title(name, **more):
    return {"title": name, "altTitles": [], "chapter": None, "readAt": 0, "addedAt": 0, "categories": [], "saved": True, **more}


one = dict(cover="https://example.org/op.jpg", al=30013, mal=13, chapter=10.1, readAt=READ * 1000, addedAt=ADDED * 1000, categories=["Reading"])
no_mal = {k: v for k, v in one.items() if k != "mal"}
no_ids = {k: v for k, v in no_mal.items() if k != "al"}
alt = ["ワンピース"]
m = {"app": "Mihon", "titles": [title("One Piece", **{**one, "altTitles": alt, "categories": ["Reading", "Best"]}),
     title("Packed and tracked further", al=105398, chapter=42, categories=["Reading", "Best"]),
     title("Only read", chapter=2.5, saved=False), title("Never opened")]}
a = {"app": "Aidoku", "titles": [title("One Piece", **one), title("Same id, other source — naïve", addedAt=ADDED * 1000)]}
expected = {
    "mihon.tachibk": m, "mihon-plain.tachibk": m, "aidoku.aib": a, "aidoku-old.json": a,
    "kotatsu.bk.zip": {"app": "Kotatsu", "titles": [title("One Piece", **{**one, "altTitles": alt, "chapter": 12, "categories": ["Reading", "Best"]}),
                                                   title("Only read", readAt=READ * 1000, saved=False)]},
    "paperback.pas4": {"app": "Paperback", "titles": [title("One Piece", **no_ids, altTitles=alt)]},
    "mangayomi.backup": {"app": "Mangayomi", "titles": [title("One Piece", **no_mal)]},
    "mangayomi-locked.backup": {"problem": "locked"},
    "tachimanga.tmb": {"app": "Tachimanga", "titles": [title("One Piece", **no_mal)]},
}
(out / "expected.json").write_text(json.dumps(expected, ensure_ascii=False, indent=2) + "\n")
