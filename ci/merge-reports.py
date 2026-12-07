#!/usr/bin/env python3
"""Builds the two reports the comparison reads (reports/parity/new.xml and reports/parity/legacy.xml).

new: this run's new-target reports (e2e-full shards, or the pull request's e2e-smoke tier).
legacy: this run's legacy shards (the whole legacy suite runs on every event that compares).
Standard library only. Exits 1 when a report is missing, so a shard that did not report cannot count as passed.
"""
import glob
import os
import sys
import xml.etree.ElementTree as ET


def suites(path):
    root = ET.parse(path).getroot()
    return root.findall("testsuite") if root.tag == "testsuites" else [root]


def write(path, testsuites):
    out = ET.Element("testsuites")
    out.extend(testsuites)
    ET.ElementTree(out).write(path, encoding="utf-8", xml_declaration=True)


def main():
    os.makedirs("reports/parity", exist_ok=True)

    new_files = sorted(glob.glob("reports/e2e-full/new-*.xml")) or sorted(glob.glob("reports/e2e-smoke/new.xml"))
    if not new_files:
        sys.exit("no new-target report in this run")
    write("reports/parity/new.xml", [s for f in new_files for s in suites(f)])

    legacy_files = sorted(glob.glob("reports/parity/legacy-*.xml"))
    if not legacy_files:
        sys.exit("no legacy report in this run")
    write("reports/parity/legacy.xml", [s for f in legacy_files for s in suites(f)])
    print(f"new: {len(new_files)} report(s); legacy: this run's whole-suite report ({len(legacy_files)} shard(s))")


if __name__ == "__main__":
    main()
