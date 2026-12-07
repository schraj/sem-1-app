#!/usr/bin/env python3
"""Builds the two reports the comparison reads (reports/parity/new.xml and reports/parity/legacy.xml).

new: this run's new-target reports (e2e-full shards, or the pull request's e2e-smoke tier).
legacy, by the plan (LEGACY):
  all      this run's legacy shards;
  changed  the baseline report of main's last whole-suite legacy run (BASELINE run id), with the spec files this run
           re-ran on legacy replaced by this run's results;
  none     the baseline report as it is.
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


def cases(testsuites):
    return [tc for s in testsuites for tc in s.iter("testcase")]


def main():
    legacy, baseline = os.environ.get("LEGACY", "none"), os.environ.get("BASELINE", "")
    os.makedirs("reports/parity", exist_ok=True)

    new_files = sorted(glob.glob("reports/e2e-full/new-*.xml")) or sorted(glob.glob("reports/e2e-smoke/new.xml"))
    if not new_files:
        sys.exit("no new-target report in this run")
    write("reports/parity/new.xml", [s for f in new_files for s in suites(f)])

    run_files = sorted(glob.glob("reports/parity/legacy-*.xml"))
    if legacy == "all":
        if not run_files:
            sys.exit("the plan ran the whole legacy suite, but no legacy report arrived")
        write("reports/parity/legacy.xml", [s for f in run_files for s in suites(f)])
        print(f"legacy: this run's whole-suite report ({len(run_files)} shard(s))")
        return
    base = "reports/baseline/legacy.xml"
    if not os.path.isfile(base):
        sys.exit(f"no baseline legacy report (run {baseline or 'none'})")
    base_suites = suites(base)
    if legacy == "changed":
        if not run_files:
            sys.exit("the plan re-ran spec files on legacy, but no legacy report arrived")
        fresh = [s for f in run_files for s in suites(f)]
        rerun = {tc.get("classname") for tc in cases(fresh)}
        kept = ET.Element("testsuite", name="baseline")
        kept.extend(tc for tc in cases(base_suites) if tc.get("classname") not in rerun)
        write("reports/parity/legacy.xml", [kept, *fresh])
        print(f"legacy: baseline run {baseline}, with this run's results for {sorted(rerun)}")
    else:
        write("reports/parity/legacy.xml", base_suites)
        print(f"legacy: baseline run {baseline} (https://github.com/{os.environ.get('GITHUB_REPOSITORY', '')}/actions/runs/{baseline})")
    with open(os.environ.get("GITHUB_STEP_SUMMARY", os.devnull), "a", encoding="utf-8") as f:
        f.write(f"Legacy results: main's last whole-suite legacy run, "
                f"https://github.com/{os.environ.get('GITHUB_REPOSITORY', '')}/actions/runs/{baseline}"
                f"{' (with the spec files this run re-ran)' if legacy == 'changed' else ''}.\n\n")


if __name__ == "__main__":
    main()
