# Weed Scout refresh on this PC (Windows Task Scheduler runs it every 2 hours via run-hidden.vbs).
# Works in its own clone (~\weed-scout-runner) so it never touches work in progress elsewhere:
# pull, scrape every store, commit data.json + history.json, push. GitHub then sends Telegram alerts (alerts.yml)
# and keeps its own scheduled refresh only as a backup for when this PC is off.
$ErrorActionPreference = 'Continue'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$log = Join-Path $repo 'local\refresh.log'
$lock = Join-Path $repo 'local\refresh.lock'
$utf8 = New-Object System.Text.UTF8Encoding $false
# each line is appended on its own, so the file is never held open (a second run can still note why it skipped)
function Add-Log { process { $t = "$_"; if ($t -eq 'System.Management.Automation.RemoteException') { $t = '' }; try { [IO.File]::AppendAllText($log, "$t`r`n", $utf8) } catch {} } }
function Write-Log($m) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $m" | Add-Log }

# keep the log to the last ~2000 lines
if ((Test-Path $log) -and (Get-Item $log).Length -gt 400KB) { Get-Content $log -Tail 2000 | Set-Content $log -Encoding utf8 }

# one run at a time. The lock holds the running refresh's process id: while that process is alive, skip
# (a sleeping laptop can pause a run for hours); one stuck for 6 hours is stopped and replaced.
if (Test-Path $lock) {
  $old = (Get-Content $lock -ErrorAction SilentlyContinue | Select-Object -First 1) -as [int]
  $alive = $old -and (Get-Process -Id $old -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'powershell' })
  if ($alive -and (Get-Item $lock).LastWriteTime -gt (Get-Date).AddHours(-6)) { Write-Log 'Previous refresh still running; skipped'; exit 0 }
  if ($alive) {
    Get-CimInstance Win32_Process -Filter "ParentProcessId=$old" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Stop-Process -Id $old -Force -ErrorAction SilentlyContinue
    Write-Log 'Stopped a refresh that was stuck for 6 hours'
  }
}
Set-Content -Path $lock -Value $PID
try {
  Write-Log "=== Refresh start on $env:COMPUTERNAME"
  # this clone commits as the refresh bot (a PC without a git name set can't commit or rebase otherwise)
  git config user.name 'weed-scout-pc'
  git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  if ((Test-Path '.git\rebase-merge') -or (Test-Path '.git\rebase-apply')) { git rebase --abort 2>$null }   # left over from a run that died mid-push
  git fetch -q origin main 2>&1 | Add-Log
  git reset -q --hard origin/main 2>&1 | Add-Log   # this clone only ever holds the latest site
  node scrape.mjs 2>&1 | Add-Log
  if ($LASTEXITCODE -ne 0) { Write-Log "scrape failed (exit $LASTEXITCODE)"; exit 1 }
  git add data.json history.json
  git diff --cached --quiet
  if ($LASTEXITCODE -eq 0) { Write-Log 'No changes'; exit 0 }
  git commit -q -m "Refresh from home PC $(Get-Date -Format 'yyyy-MM-dd HH:mm')" 2>&1 | Add-Log
  if ($LASTEXITCODE -ne 0) { Write-Log 'commit failed'; exit 1 }
  # something else may have pushed meanwhile (a capture, a watchlist save, GitHub's backup run): replay on top;
  # for the generated files this run's fresh copy wins
  for ($try = 1; $try -le 3; $try++) {
    git pull -q --rebase -X theirs origin main 2>&1 | Add-Log
    if ($LASTEXITCODE -ne 0) { Write-Log "rebase failed (try $try)"; git rebase --abort 2>$null; Start-Sleep -Seconds 15; continue }
    $sha = git rev-parse HEAD
    git push -q origin HEAD:main 2>&1 | Add-Log
    # only call it pushed if GitHub's main now contains this run's commit
    git fetch -q origin main 2>$null
    git merge-base --is-ancestor $sha origin/main
    if ($LASTEXITCODE -eq 0) { Write-Log 'Pushed'; exit 0 }
    Write-Log "push not confirmed (try $try)"
    Start-Sleep -Seconds 15
  }
  Write-Log 'Push failed 3 times'; exit 1
} finally {
  # only remove the lock if it's still this run's (a replacement run may have taken it over)
  if ((Get-Content $lock -ErrorAction SilentlyContinue | Select-Object -First 1) -eq "$PID") { Remove-Item $lock -Force -ErrorAction SilentlyContinue }
}
