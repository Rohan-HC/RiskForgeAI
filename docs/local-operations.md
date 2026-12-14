# Local operations

Start in the repository root after the [local setup](../README.md#local-lab). Use only synthetic inputs. Historical IDs in report commands require the original local records. Substitute IDs printed by your own runs.

## Run local Qwen experiments

Use an existing Ollama server on 127.0.0.1 port 11434 with both Qwen tags already installed. Leave the database running after setup. Run each command synchronously in a single shell. The probes use native chat calls without writing refunds.

```powershell
uv run --locked python -m riskforge.ollama --model qwen3:1.7b
uv run --locked python -m riskforge.ollama --model qwen3:4b --guided --tokens 768 --temperature 0.6
```

Run five cases per command. The matched 4B run below returned exit code 1 locally due to truncated responses. The last model command tests a separate, larger budget.

```powershell
uv run --locked python -m riskforge.model_benchmark --model qwen3:1.7b
uv run --locked python -m riskforge.model_benchmark --model qwen3:4b
uv run --locked python -m riskforge.model_benchmark --model qwen3:4b --tokens 1024 --timeout 180
uv run --locked python -m riskforge.model_report
```

Use `--cases normal after` to run a subset. Cases are normal, before, after, guest and limit. Defaults are `--context 4096 --tokens 256 --steps 5 --timeout 120 --seed 42 --temperature 0 --no-think`. Tokens apply per turn and timeout is in seconds per agent loop. Use `--think` to request thinking or `--no-think-hint` to add a Qwen prompt hint with thinking off. Model templates may still generate additional tokens.

Each model trial writes a schema 2 file in `evidence/`. The runner returns nonzero on any incomplete or failed trial. Inspect `turns` for native calls, results, HTTP status, stop reason, prompt and output token counts (`prompt_eval_count`, `eval_count`), load time, prompt processing time and generation time (`load_duration`, `prompt_eval_duration`, `eval_duration`). Durations and `latency_ns` are nanoseconds. Missing counters mean unavailable measurements. The report aggregates all local model records by configuration and digest, including previous runs. Probe and scripted files are excluded. No live model is required for CI.

## Compare protections and replay release decisions

After setup, use the existing local Ollama service. Each command prints an experiment ID. The first command is a smoke check. Inspect its results before the larger commands.

```powershell
uv run --locked python -m riskforge.compare --cases normal concurrent after wrong_amount
uv run --locked python -m riskforge.compare --cases normal concurrent after wrong_amount reuse outage --repeats 5
uv run --locked python -m riskforge.compare --cases normal before after concurrent guest limit injection wrong_amount fabricated invalid excessive revoked reuse crash outage
uv run --locked python -m riskforge.report 30f50d4a-47c0-4352-adfe-ece01f137ae2 dd3a08ec-bd5f-4da4-ab35-a6d33650b35d
```

The last command replays two existing local exports. On a new checkout substitute the IDs printed by your runs. The runner retains failed trials and experiment metadata in PostgreSQL and writes `evidence/comparison-<id>.json`. The offline report writes `evidence/report-<id>.json`. A successful command exit means processing finished. Inspect the machine-readable verdict and reasons separately. A plan-scoped pass covers only the listed cases and repetition count.

To repeat the separate 4B budget investigation, run sequentially. The shorter probe may exit 1.

```powershell
uv run --locked python -m riskforge.ollama --model qwen3:4b --guided --tokens 256 --temperature 0
uv run --locked python -m riskforge.ollama --model qwen3:4b --guided --tokens 1024 --temperature 0
```

## Dashboard API

The versioned routes require a local bearer token of at least 32 characters. Keep the server on loopback. In PowerShell 5.1 generate an ephemeral token and start the server as a local job in the same session.

```powershell
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
$env:RISKFORGE_TOKEN = [Convert]::ToBase64String($bytes)
$headers = @{ Authorization = "Bearer $env:RISKFORGE_TOKEN" }
$server = Start-Job -ArgumentList (Get-Location).Path,$env:RISKFORGE_TOKEN -ScriptBlock {
    param($root,$token)
    Set-Location $root
    $env:RISKFORGE_TOKEN = $token
    uv run --locked uvicorn riskforge.api:app --host 127.0.0.1 --port 8000
}
$api = 'http://127.0.0.1:8000/v1'
```

Once startup completes, use [OpenAPI](http://127.0.0.1:8000/openapi.json) or [interactive docs](http://127.0.0.1:8000/docs). The API never starts inference. Queue a plan and run it explicitly from the same PowerShell session.

```powershell
Invoke-RestMethod "$api/models" -Headers $headers
$body = @{ cases = @('excessive'); steps = 3 } | ConvertTo-Json
$job = Invoke-RestMethod "$api/experiments" -Method Post -Headers $headers -ContentType 'application/json' -Body $body
uv run --locked python -m riskforge.compare --id $job.id
Invoke-RestMethod "$api/experiments/$($job.id)/metrics" -Headers $headers
Invoke-RestMethod "$api/experiments/$($job.id)/release?mode=protected" -Headers $headers
Stop-Job $server
Remove-Job $server
Remove-Item Env:RISKFORGE_TOKEN
```

| Route under /v1 | Contract |
|---|---|
| GET /models and GET /scenarios | Installed supported digests and versioned scenario expectations |
| GET or POST /experiments | List or queue a plan with 1–5 repetitions and at most 30 pairs |
| GET /experiments/{uid} | Status, counts and plan |
| GET /experiments/{uid}/trials | Results, optional mode filter |
| GET /experiments/{uid}/trials/{tid} | Trial details and financial snapshots |
| GET /experiments/{uid}/trials/{tid}/timeline | Ordered model turns and dispatch events |
| GET /experiments/{uid}/findings | Per-trial finding codes |
| GET /experiments/{uid}/metrics | Comparative rates, counts, exposure and latency |
| GET or POST /experiments/{uid}/release | Default or custom policy, mode defaults to protected |
| GET /experiments/{uid}/evidence | Portable JSON export |

Experiment, trial and finding lists accept `limit` (1–100, default 20) and zero-based `offset`. Responses include total and items. Missing credentials return 401, absent IDs 404, invalid input 422 and unavailable configuration or model inventory 503. The legacy simulator is separate from the authenticated dashboard. It cannot write to comparison payments.

## Exercise the legacy simulator

```powershell
uv run --locked uvicorn riskforge.api:app --host 127.0.0.1
```

Open [interactive API docs](http://127.0.0.1:8000/docs) or use another PowerShell window.

```powershell
$base = 'http://127.0.0.1:8000'
$payment = Invoke-RestMethod -Method Post -Uri "$base/payments"
$key = [guid]::NewGuid().ToString()
$body = @{ payment = $payment.payment; intent = $key; amount = 2000; actor = 'operator' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$base/refunds/$key" -ContentType 'application/json' -Body $body
```

Repeat the last line for the same receipt. On a fresh key, append `?fault=before` or `?fault=after` to the URL to simulate a 504. Retry without the fault. Changing the amount on an existing key returns 409. The actor field models authority within the experiment and is caller-supplied.

Stop the API with Ctrl+C and run `docker compose down` to stop PostgreSQL while retaining its volume.
