# Changes to the vendored process tools

`VERSION` names the process version these tools were copied from, with `.local-<n>` for each change made here.

- **local-1** (`skills/parity-e2e/scripts/parity.py`): `compare` fails on a `pending` result (a test under `pending/`
  that only the baseline ran) unless `--pending-allowed` (default `e2e/pending-allowed.yaml`) names the test by its
  full title with a reason and the reviewer's approving review; a missing file allows nothing. Before, every such
  result passed, so a spec moved into `e2e/pending/` dropped out of the comparison unnoticed (finding #187; the
  owner's answer on #197, item 9). A pending test is matched by the allow-list only, never by an exception.
