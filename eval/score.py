"""Score the parcel damage check against the reviewed test set.

Usage: python eval/score.py
Reads eval/results.csv. "damaged" should be rejected, "undamaged" accepted.
Rows marked "excluded" (files the Workflow could not read) are counted separately.
"""
import csv
from pathlib import Path

rows = list(csv.DictReader(open(Path(__file__).parent / "results.csv")))
scored = [r for r in rows if r["reviewed_label"] != "excluded"]

caught = sum(r["reviewed_label"] == "damaged" and r["decision"] == "reject" for r in scored)
missed = sum(r["reviewed_label"] == "damaged" and r["decision"] == "accept" for r in scored)
wrong_reject = sum(r["reviewed_label"] == "undamaged" and r["decision"] == "reject" for r in scored)
accepted = sum(r["reviewed_label"] == "undamaged" and r["decision"] == "accept" for r in scored)

print(f"Photos in test set:        {len(rows)}")
print(f"Excluded (unreadable):     {len(rows) - len(scored)}")
print(f"Scored:                    {len(scored)}")
print(f"Damaged caught:            {caught} of {caught + missed}")
print(f"Damaged missed:            {missed}")
print(f"Intact accepted:           {accepted} of {accepted + wrong_reject}")
print(f"Intact wrongly rejected:   {wrong_reject}")
print(f"Correct overall:           {caught + accepted} of {len(scored)}")
for r in scored:
    if (r["reviewed_label"] == "damaged") != (r["decision"] == "reject"):
        print(f"  wrong: {r['filename']} ({r['reviewed_label']}) -> {r['decision']}: {r['reason']}")
