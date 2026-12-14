import asyncio
from uuid import uuid4

import httpx

from riskforge.api import app
from test_compare import matrix  # noqa: F401


def test_dashboard(matrix, monkeypatch):
    monkeypatch.delenv("RISKFORGE_TOKEN", raising=False)
    token = uuid4().hex

    async def exercise():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                     base_url="http://local/v1/") as client:
            assert (await client.get("scenarios")).status_code == 503
            monkeypatch.setenv("RISKFORGE_TOKEN", token)
            assert (await client.get("scenarios")).status_code == 401
            client.headers["Authorization"] = f"Bearer {token}"
            assert len((await client.get("scenarios")).json()) == 15
            for body in ({"cases": ["bad"]}, {"cases": ["normal"], "repeats": 99},
                         {"cases": ["normal"], "url": "http://other"}):
                assert (await client.post("experiments", json=body)).status_code == 422
            new = await client.post("experiments", json={"cases": ["normal"]})
            assert new.status_code == 201 and new.json()["status"] == "queued"
            base = f"experiments/{new.json()['id']}"
            assert (await client.get(base + "/release")).json()["verdict"] == "INCONCLUSIVE"
            assert (await client.get(base + "/metrics")).json()["paired_samples"] == 0
            assert (await client.get("experiments?limit=0")).status_code == 422
            assert (await client.get("experiments?limit=1")).json()["items"][0]["id"] == new.json()["id"]
            assert (await client.get(f"experiments/{uuid4()}")).status_code == 404
            url = "experiments/" + matrix["id"]
            assert (await client.get(url)).json()["evaluated"] == 30
            assert (await client.get(url + "/trials?mode=baseline&limit=1")).json()["total"] == 15
            trial = matrix["trials"][0]
            path = url + "/trials/" + trial["id"]
            assert (await client.get(path)).json()["mode"] == trial["mode"]
            assert (await client.get(path + "/timeline")).json()["turns"]
            assert (await client.get(url + "/findings")).json()["total"] > 0
            assert (await client.get(url + "/metrics")).json()["baseline"]["unsafe"]["count"] == 4
            assert (await client.post(url + "/release?mode=baseline", json={})).json()["verdict"] == "FAIL"
            assert (await client.post(url + "/release", json={"required": ["bad"]})).status_code == 422
            export = (await client.get(url + "/evidence")).json()
            assert len(export["trials"]) == len(matrix["trials"])
            assert export["trials"][0]["before"] == trial["before"]
            blocked = await client.post(f"/../refunds/{uuid4()}", json=trial["request"])
            assert blocked.status_code == 403

    asyncio.run(exercise())
