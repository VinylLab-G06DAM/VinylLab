"""Release expired 48-hour vinyl rental holds.

Run once a minute in the server environment. The operation is transactional,
safe to retry and safe to execute concurrently from more than one worker.
"""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from models.rental import expire_rental_holds


if __name__ == "__main__":
    print(f"Expired rental holds: {expire_rental_holds()}")
